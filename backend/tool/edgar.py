"""Accounts of a US listed company from SEC EDGAR (public XBRL data), in the model's items.

The last annual report (10-K) and the one before. Each item takes the first XBRL tag of its list
that the company reports; what is not reported stays empty and the model treats it as missing."""

from __future__ import annotations

import gzip
import json
import os
import urllib.error
import urllib.request
from datetime import date
from functools import lru_cache

# The SEC asks automated clients to identify themselves. The company files answer to a generic name; the
# ticker index needs a contact address, which the owner of the deployment sets in SEC_CONTACT.
CONTACT = os.environ.get("SEC_CONTACT", "").strip()
AGENT = f"relval-analyst-tool academic-research {CONTACT}".strip()
TAGS: dict[str, list[str]] = {
    "at": ["Assets"], "act": ["AssetsCurrent"], "lct": ["LiabilitiesCurrent"], "lt": ["Liabilities"],
    "che": ["CashCashEquivalentsAndShortTermInvestments", "CashAndCashEquivalentsAtCarryingValue",
            "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],
    "invt": ["InventoryNet"], "rect": ["AccountsReceivableNetCurrent", "ReceivablesNetCurrent", "AccountsNotesAndLoansReceivableNetCurrent"],
    "ap": ["AccountsPayableCurrent", "AccountsPayableTradeCurrent", "AccountsPayableAndAccruedLiabilitiesCurrent"],
    "ppent": ["PropertyPlantAndEquipmentNet", "PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization"],
    "dltt": ["LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligations", "LongTermDebt"],
    "dlc": ["DebtCurrent", "LongTermDebtCurrent", "LongTermDebtAndCapitalLeaseObligationsCurrent", "ShortTermBorrowings"],
    "pstk": ["PreferredStockValue"], "ceq": ["StockholdersEquity"],
    "txditc": ["DeferredIncomeTaxLiabilitiesNet", "DeferredTaxLiabilitiesNoncurrent"], "mib": ["MinorityInterest"],
    "sale": ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet",
             "RevenueFromContractWithCustomerIncludingAssessedTax", "RevenuesNetOfInterestExpense"],
    "cogs": ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"],
    "xsga": ["SellingGeneralAndAdministrativeExpense"], "xrd": ["ResearchAndDevelopmentExpense"],
    "xint": ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt", "InterestPaidNet"], "ebit": ["OperatingIncomeLoss"],
    "dp": ["DepreciationDepletionAndAmortization", "DepreciationAmortizationAndAccretionNet", "DepreciationAndAmortization", "Depreciation"],
    "pi": ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
           "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments"],
    "txt": ["IncomeTaxExpenseBenefit"], "ib": ["IncomeLossFromContinuingOperations", "NetIncomeLoss", "ProfitLoss"],
    "prefdiv": ["PreferredStockDividendsIncomeStatementImpact"], "ibadj": ["NetIncomeLossAvailableToCommonStockholdersBasic", "NetIncomeLoss"],
    "ocf": ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"],
    "capx": ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"],
    "dv": ["PaymentsOfDividendsCommonStock", "PaymentsOfDividends"], "mii": ["NetIncomeLossAttributableToNoncontrollingInterest"],
    "nopi": ["NonoperatingIncomeExpense", "OtherNonoperatingIncomeExpense"],
}  # fmt: skip
# cash and short-term investments: when the total is not reported, cash plus the first of these
SHORT_INVESTMENTS = [
    "ShortTermInvestments",
    "MarketableSecuritiesCurrent",
    "AvailableForSaleSecuritiesDebtSecuritiesCurrent",
]
POINT = {
    "at",
    "act",
    "lct",
    "lt",
    "che",
    "invt",
    "rect",
    "ap",
    "ppent",
    "dltt",
    "dlc",
    "pstk",
    "ceq",
    "txditc",
    "mib",
}


class NotFound(LookupError):
    pass


def _get(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept-Encoding": "gzip"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read()
            return json.loads(gzip.decompress(raw) if r.headers.get("Content-Encoding") == "gzip" else raw)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise NotFound("La SEC no tiene cuentas de esa empresa en formato XBRL") from exc
        raise


@lru_cache(maxsize=1)
def tickers() -> list[dict]:
    t = _get("https://www.sec.gov/files/company_tickers.json").values()
    return [{"ticker": x["ticker"], "name": x["title"], "cik": x["cik_str"]} for x in t]


def search(text: str, n: int = 8) -> list[dict]:
    q = text.strip().lower()
    if not q:
        return []
    if q.isdigit():
        return [{"ticker": None, "name": f"CIK {int(q)}", "cik": int(q)}]
    if not CONTACT:
        raise NotFound(
            "La búsqueda por ticker en la SEC no está activada: escribe el número CIK de la empresa"
        )
    exact = [t for t in tickers() if t["ticker"].lower() == q]
    start = [t for t in tickers() if t["ticker"].lower().startswith(q) or t["name"].lower().startswith(q)]
    inside = [t for t in tickers() if q in t["name"].lower()]
    seen, out = set(), []
    for t in [*exact, *start, *inside]:
        if t["cik"] not in seen:
            seen.add(t["cik"])
            out.append(t)
    return out[:n]


def _annual(facts: dict, item: str) -> dict[str, float]:
    """Fiscal year end -> value in USD millions, from annual reports; later filings win."""
    return _tags(facts, item, TAGS[item])


def _tags(facts: dict, item: str, names: list[str]) -> dict[str, float]:
    best: dict[str, float] = {}
    for tag in names:
        rows = facts.get(tag, {}).get("units", {}).get("USD", [])
        got: dict[str, tuple[str, float]] = {}
        for r in rows:
            if not r.get("form", "").startswith(("10-K", "20-F", "40-F")):
                continue
            if item not in POINT:
                if (
                    "start" not in r
                    or not 340 <= (date.fromisoformat(r["end"]) - date.fromisoformat(r["start"])).days <= 380
                ):
                    continue
            if r["end"] not in got or r["filed"] >= got[r["end"]][0]:
                got[r["end"]] = (r["filed"], r["val"] / 1e6)
        for end, (_, v) in got.items():
            best.setdefault(end, v)  # the first tag of the list wins, later ones fill gaps
    return best


def accounts(cik: int) -> dict:
    doc = _get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json")
    facts = doc["facts"].get("us-gaap")
    if not facts:
        raise NotFound("La empresa no presenta cuentas en US GAAP: introdúcelas a mano")
    series = {k: _annual(facts, k) for k in TAGS}
    total, extra = _tags(facts, "che", TAGS["che"][:1]), _tags(facts, "che", SHORT_INVESTMENTS)
    series["che"] = {e: v if e in total else v + extra.get(e, 0.0) for e, v in series["che"].items()}
    ends = sorted(series["at"])
    if len(ends) < 2:
        raise NotFound("La SEC no tiene dos ejercicios completos de esa empresa")
    now = ends[-1]
    prev = min(ends[:-1], key=lambda e: abs((date.fromisoformat(now) - date.fromisoformat(e)).days - 365))

    def year(end: str) -> dict:
        v = {k: s[end] for k, s in series.items() if end in s}
        if "lt" not in v and {"at", "ceq"} <= v.keys():  # many companies do not report the total
            v["lt"] = v["at"] - v["ceq"] - v.get("mib", 0.0)
        return {k: round(x, 4) for k, x in v.items()}

    sub = _get(f"https://data.sec.gov/submissions/CIK{cik:010d}.json")
    shares = None
    for tag, space in (
        ("EntityCommonStockSharesOutstanding", "dei"),
        ("CommonStockSharesOutstanding", "us-gaap"),
    ):
        rows = doc["facts"].get(space, {}).get(tag, {}).get("units", {}).get("shares", [])
        if rows:
            last = max(r["end"] for r in rows)
            newest = max(r["filed"] for r in rows if r["end"] == last)
            shares = max(r["val"] for r in rows if r["end"] == last and r["filed"] == newest) / 1e6
            break
    return {"name": sub.get("name") or doc["entityName"], "ticker": (sub.get("tickers") or [None])[0], "sic": sub.get("sic"),
            "sicName": sub.get("sicDescription"), "period": now, "previousPeriod": prev, "now": year(now), "before": year(prev),
            "shares": shares, "source": f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={cik:010d}&type=10-K"}  # fmt: skip
