"""Explanations aggregated over groups of valuations (industry, year, size, style...).

Every firm-month valuation already has an exact explanation of its predicted log multiple:

    yhat_i = base_i + sum_c phi_{i,c}

(``base_i`` the average prediction of the month's model, ``phi_{i,c}`` the TreeSHAP contribution of
category or input ``c``). Averaging over the valuations of a group keeps the identity:

    mean(yhat) = mean(base) + sum_c mean(phi_c)

so the geometric-mean predicted multiple of the group splits exactly into a base and one factor per
category: ``exp(mean yhat) = exp(mean base) * prod_c exp(mean phi_c)``. The same three readings as
for one firm (``relval.explain.firm``):

* log points: ``mean(phi_c)``;
* percent effect: ``exp(mean phi_c) - 1``, what category ``c`` does to the typical multiple;
* turns of multiple: Shapley split of ``exp(mean base + ...)``, adding up exactly to
  ``exp(mean yhat) - exp(mean base)``.

Means are taken in logs (geometric means of the multiples) so that a few firms with huge
multiples do not drive the group. The level of the group is also described by:

* the median actual and predicted multiple;
* the **aggregate multiple** ``sum(numerator) / sum(scale)``: e.g. total market value over total
  book equity for P/VC, total EV (market value + debt) over total assets or sales for the EV
  multiples. It is the value-weighted level of the group ("the P/B of the S&P 500"), descriptive
  only: nothing is valued with it.

Comparing two groups A and B uses the same identity on the differences of the means:
``exp(mean yhat_B) - exp(mean yhat_A)`` is split exactly between the shift in the base (the general
level of the market in the months of each group) and the difference of every category, with the
Shapley value of ``v(S) = exp(mean yhat_A + sum_{k in S} delta_k)``.

Nothing is trained or predicted here: inputs are the stored predictions and SHAP values of the
headline seed, and the panel.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from pathlib import Path

import numpy as np
import pandas as pd

from relval.explain.firm import CATEGORY_ES, CONCEPT_OF, MULTIPLE_LABEL, exp_shapley
from relval.explain.store import ExplainStore
from relval.features.registry import CATEGORY_OF, DESCRIPTIONS, FEATURES

TARGETS = ("lnm2b", "lnv2a", "lnv2s")
SCALE = {"lnm2b": "B", "lnv2a": "A", "lnv2s": "S"}
CATEGORIES = list(dict.fromkeys(CATEGORY_OF[f] for f in FEATURES))
CAT_COL = {c: "cat_" + c.lower().replace(" ", "_") for c in CATEGORIES}
PHI_COL = {f: "phi_" + f for f in FEATURES}
BASE_LABEL = "Nivel general del mercado (base)"

FF12_ES = {
    "NoDur": "Consumo no duradero", "Durbl": "Consumo duradero", "Manuf": "Manufacturas",
    "Enrgy": "Energía", "Chems": "Química", "BusEq": "Tecnología y equipos", "Telcm": "Telecomunicaciones",
    "Utils": "Utilities", "Shops": "Comercio", "Hlth": "Salud", "Money": "Finanzas", "Other": "Otros",
}  # fmt: skip
SECTOR_ES = {
    "Healthcare": "Salud", "Financials": "Finanzas", "Technology": "Tecnología", "Industrials": "Industria",
    "Consumer Cyclicals": "Consumo cíclico", "Real Estate": "Inmobiliario", "Basic Materials": "Materiales básicos",
    "Energy": "Energía", "Consumer Non-Cyclicals": "Consumo no cíclico", "Utilities": "Utilities",
    "Academic & Educational Services": "Educación",
}  # fmt: skip
FF49_ES = {
    "Agric": "Agricultura", "Food": "Alimentación", "Soda": "Refrescos", "Beer": "Cerveza y licores",
    "Smoke": "Tabaco", "Toys": "Ocio y juguetes", "Fun": "Entretenimiento", "Books": "Edición e imprenta",
    "Hshld": "Productos del hogar", "Clths": "Ropa", "Hlth": "Servicios sanitarios", "MedEq": "Equipos médicos",
    "Drugs": "Farmacéuticas", "Chems": "Química", "Rubbr": "Caucho y plásticos", "Txtls": "Textil",
    "BldMt": "Materiales de construcción", "Cnstr": "Construcción", "Steel": "Acero", "FabPr": "Productos metálicos",
    "Mach": "Maquinaria", "ElcEq": "Equipos eléctricos", "Autos": "Automóvil y componentes", "Aero": "Aeronáutica",
    "Ships": "Naval y ferroviario", "Guns": "Defensa", "Gold": "Metales preciosos", "Mines": "Minería",
    "Coal": "Carbón", "Oil": "Petróleo y gas", "Util": "Utilities", "Telcm": "Telecomunicaciones",
    "PerSv": "Servicios personales", "BusSv": "Servicios empresariales", "Hardw": "Hardware", "Softw": "Software",
    "Chips": "Semiconductores y electrónica", "LabEq": "Instrumentos de medida", "Paper": "Papel",
    "Boxes": "Envases y embalajes", "Trans": "Transporte", "Whlsl": "Mayoristas", "Rtail": "Minoristas",
    "Meals": "Restauración y hoteles", "Banks": "Bancos", "Insur": "Seguros", "RlEst": "Inmobiliario",
    "Fin": "Servicios financieros", "Other": "Otros",
}  # fmt: skip
UNCLASSIFIED = "Sin clasificar"
NO_DATA = "Sin dato"

# Market phases, from the peaks and troughs of the S&P 500 (month of the valuation, inclusive).
PHASES = [
    ("1990-01", "1994-12", "1990–94 Principios de los 90"),
    ("1995-01", "1997-12", "1995–97 Expansión"),
    ("1998-01", "2000-03", "1998–00 Burbuja puntocom"),
    ("2000-04", "2002-09", "2000–02 Estallido puntocom"),
    ("2002-10", "2007-10", "2002–07 Expansión"),
    ("2007-11", "2009-02", "2007–09 Crisis financiera"),
    ("2009-03", "2019-12", "2009–19 Recuperación y expansión"),
]
# NBER recessions (peak month to trough month).
NBER_RECESSIONS = [("1990-07", "1991-03"), ("2001-03", "2001-11"), ("2007-12", "2009-06")]

# Grouping columns: name -> description shown to readers.
GROUPINGS: dict[str, str] = {
    "año": "Año de la valoración",
    "década": "Década",
    "etapa": "Etapa del mercado (picos y valles del S&P 500)",
    "recesión": "Mes en recesión según el NBER",
    "sector_ff12": "Industria Fama-French 12",
    "industria_ff49": "Industria Fama-French 49",
    "sector_lseg": "Sector LSEG (TRBC)",
    "bolsa": "Bolsa",
    "tamaño": "Quintil de capitalización (cortes NYSE del mes)",
    "estilo": "Quintil de B/M (cortes NYSE del mes): growth a value",
    "rentabilidad": "Quintil de ROE del mes",
    "apalancamiento": "Quintil de deuda / activos del mes",
    "beta": "Quintil de beta CAPM del mes",
    "i+d": "Intensidad en I+D (I+D / ventas), terciles del mes",
    "resultado": "Beneficio neto positivo o pérdidas",
    "dividendo": "Paga dividendo",
    "estado": "Sigue cotizando al final de la muestra o fue excluida",
    "error_modelo": "Quintil del error del modelo en el mes (ε = valor predicho / valor de mercado − 1)",
}
ORDINAL = {"año", "década", "etapa", "tamaño", "estilo", "rentabilidad", "apalancamiento", "beta", "i+d"}


# ---- grouping columns ----------------------------------------------------------------------------
def _in_ranges(date: pd.Series, ranges: Iterable[tuple[str, str]]) -> pd.Series:
    month = date.dt.to_period("M")
    out = pd.Series(False, index=date.index)
    for a, b in ranges:
        out |= (month >= pd.Period(a, "M")) & (month <= pd.Period(b, "M"))
    return out


def phase_of(date: pd.Series) -> pd.Series:
    month = date.dt.to_period("M")
    out = pd.Series(None, index=date.index, dtype=object)
    for a, b, label in PHASES:
        out[(month >= pd.Period(a, "M")) & (month <= pd.Period(b, "M"))] = label
    return out


def monthly_quantile(
    df: pd.DataFrame, col: str, q: int = 5, breakpoints_from: pd.Series | None = None
) -> pd.Series:
    """Quantile (1..q) of ``col`` within each month; NaN where ``col`` is missing.

    With ``breakpoints_from`` (a boolean mask, e.g. NYSE firms) the cut-offs come from that subset
    only, as in Fama-French size and B/M sorts; otherwise from every firm of the month.
    """
    out = pd.Series(np.nan, index=df.index)
    probs = np.arange(1, q) / q
    for _, idx in df.groupby("date").groups.items():
        x = df.loc[idx, col]
        ref = x if breakpoints_from is None else x[breakpoints_from.loc[idx]]
        ref = ref.dropna()
        ok = x.notna()
        if len(ref) < q or not ok.any():
            continue
        cuts = np.quantile(ref.to_numpy(), probs)
        out.loc[x.index[ok]] = np.searchsorted(cuts, x[ok].to_numpy(), side="right") + 1
    return out


def _label(qcol: pd.Series, labels: Sequence[str], missing: str = NO_DATA) -> pd.Series:
    out = qcol.map(lambda v: labels[int(v) - 1] if pd.notna(v) else missing)
    return out.astype(object)


def add_groupings(df: pd.DataFrame, firms: pd.DataFrame) -> pd.DataFrame:
    """Add every column of ``GROUPINGS`` to a frame of valuations (one row per firm-month)."""
    d = df.copy()
    d["año"] = d["date"].dt.year.astype(int)
    d["década"] = (d["año"] // 10 * 10).astype(str) + "s"
    d["etapa"] = phase_of(d["date"])
    d["recesión"] = np.where(_in_ranges(d["date"], NBER_RECESSIONS), "Recesión", "Expansión")

    info = firms.drop_duplicates("id").set_index("id")
    ff12 = d["id"].map(info["ff12_name"])
    d["sector_ff12"] = ff12.map(FF12_ES).fillna(UNCLASSIFIED)
    d["industria_ff49"] = d["id"].map(info["ff49_name"]).map(lambda s: FF49_ES.get(s, s)).fillna(UNCLASSIFIED)
    d["sector_lseg"] = d["id"].map(info["sector"]).map(lambda s: SECTOR_ES.get(s, s)).fillna(UNCLASSIFIED)
    d["bolsa"] = d["exchange"].fillna(NO_DATA)

    nyse = d["exchange"].eq("NYSE")
    d["tamaño"] = _label(
        monthly_quantile(d, "M", breakpoints_from=nyse),
        ["Q1 Pequeñas", "Q2", "Q3", "Q4", "Q5 Grandes"],
    )
    d["_bm"] = (d["B"] / d["M"]).where(d["B"] > 0)
    d["estilo"] = _label(
        monthly_quantile(d, "_bm", breakpoints_from=nyse),
        ["Q1 Growth (B/M bajo)", "Q2", "Q3", "Q4", "Q5 Value (B/M alto)"],
        missing="VC negativo",
    )
    d["rentabilidad"] = _label(
        monthly_quantile(d, "roe_wr"), ["Q1 ROE bajo", "Q2", "Q3", "Q4", "Q5 ROE alto"]
    )
    d["apalancamiento"] = _label(
        monthly_quantile(d, "debt_at_wr"), ["Q1 Poca deuda", "Q2", "Q3", "Q4", "Q5 Mucha deuda"]
    )
    d["beta"] = _label(monthly_quantile(d, "CAPMbeta"), ["Q1 Beta baja", "Q2", "Q3", "Q4", "Q5 Beta alta"])

    rd = (d["acc_xrd"] / d["acc_sale"]).where((d["acc_xrd"] > 0) & (d["acc_sale"] > 0))
    d["_rd"] = rd
    d["i+d"] = _label(
        monthly_quantile(d, "_rd", q=3), ["I+D bajo", "I+D medio", "I+D alto"], missing="Sin I+D"
    )
    d["resultado"] = np.select(
        [d["acc_ib"] < 0, d["acc_ib"] >= 0], ["Pérdidas", "Beneficios"], default=NO_DATA
    ).astype(object)
    d["dividendo"] = np.select(
        [d["acc_dv"] > 0, d["acc_dv"].notna()], ["Paga dividendo", "No paga"], default=NO_DATA
    ).astype(object)
    d["estado"] = (
        d["origen"].map({"final": "Cotiza al final", "desl": "Excluida (deslistada)"}).fillna(NO_DATA)
    )
    d["error_modelo"] = _label(
        monthly_quantile(d, "eps"),
        [
            "Q1 Mercado muy por encima del modelo",
            "Q2",
            "Q3",
            "Q4",
            "Q5 Mercado muy por debajo del modelo",
        ],
    )
    return d.drop(columns=["_bm", "_rd"])


# ---- the table of valuations --------------------------------------------------------------------
PANEL_COLS = [
    "id", "date", "name", "exchange", "origen", "M", "B", "A", "S", "D",
    "roe_wr", "debt_at_wr", "CAPMbeta", "acc_xrd", "acc_sale", "acc_ib", "acc_dv",
]  # fmt: skip


def build_valuations(store: ExplainStore, target: str, firms: pd.DataFrame) -> pd.DataFrame:
    """One row per firm-month for ``target``: actual and predicted multiple, error, base, the SHAP
    value of every input (``phi_<input>``) and of every category (``cat_<category>``), the inputs
    used to group, and every column of ``GROUPINGS``."""
    if target not in TARGETS:
        raise ValueError(f"unknown target {target!r}")
    years = sorted(store.sample["date"].dt.year.unique())
    pred = pd.concat([store._read("pred", target, int(y)) for y in years], ignore_index=True)
    shap = pd.concat([store._read("shap", target, int(y)) for y in years], ignore_index=True)
    pred = pred[["id", "date", "y", "yhat", "Mhat", "eps"]]
    shap = shap[["id", "date", "base_value", *FEATURES]].rename(columns={"base_value": "base", **PHI_COL})
    df = pred.merge(shap, on=["id", "date"], how="inner", validate="one_to_one")
    if len(df) != len(pred):
        raise ValueError(f"{target}: {len(pred) - len(df)} predictions without SHAP values")
    panel = store.sample[PANEL_COLS]
    df = df.merge(panel, on=["id", "date"], how="left", validate="one_to_one")
    for cat in CATEGORIES:
        cols = [PHI_COL[f] for f in FEATURES if CATEGORY_OF[f] == cat]
        df[CAT_COL[cat]] = df[cols].astype(float).sum(axis=1)
    phi = [PHI_COL[f] for f in FEATURES]
    df[phi] = df[phi].astype(np.float32)
    return add_groupings(df, firms)


def cache_path(root: Path, target: str) -> Path:
    return Path(root) / f"valuations_{target}.parquet"


def load_valuations(
    target: str, root: Path | str = "data/derived/explain_groups", store: ExplainStore | None = None,
    firms_path: Path | str = "data/processed/firms_lseg.parquet", rebuild: bool = False,
) -> pd.DataFrame:  # fmt: skip
    """The table of valuations of ``target``, built once and cached under ``root`` (git-ignored)."""
    path = cache_path(Path(root), target)
    if path.exists() and not rebuild:
        return pd.read_parquet(path)
    store = store or ExplainStore()
    df = build_valuations(store, target, pd.read_parquet(firms_path))
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(path, index=False)
    return df


# ---- selections -----------------------------------------------------------------------------------
def select(df: pd.DataFrame, **filters) -> pd.DataFrame:
    """Rows matching every filter: ``select(df, sector_ff12="Salud", año=range(2000, 2010))``.
    A value can be a scalar or a list/range of accepted values."""
    mask = pd.Series(True, index=df.index)
    for col, val in filters.items():
        if col not in df.columns:
            raise KeyError(f"unknown column {col!r}; groupings: {list(GROUPINGS)}")
        if isinstance(val, (list, tuple, set, range, pd.Index, np.ndarray)):
            mask &= df[col].isin(list(val))
        else:
            mask &= df[col].eq(val)
    return df[mask]


# ---- group summaries ------------------------------------------------------------------------------
def _key(by: str | Sequence[str] | None) -> list[str]:
    if by is None:
        return []
    return [by] if isinstance(by, str) else list(by)


def _aggregate_multiple(g: pd.DataFrame, target: str, value: str) -> float:
    """sum(numerator) / sum(scale); numerator = market value (P/VC) or market value + debt (EV)."""
    num = g[value] if target == "lnm2b" else g[value] + g["D"]
    den = g[SCALE[target]]
    ok = num.notna() & den.notna()
    return float(num[ok].sum() / den[ok].sum()) if ok.any() else np.nan


def summarize(df: pd.DataFrame, target: str, by: str | Sequence[str] | None = None) -> pd.DataFrame:
    """One row per group: size, level of the multiple (median, geometric mean, aggregate), model
    error and the contribution of every category (log points, % and turns of multiple).

    Columns ``<category>`` hold turns of multiple and add up exactly, with ``base_geo``, to
    ``pred_geo``; ``pct_<category>`` the percent effect on the typical multiple.
    """
    keys = _key(by)
    cat_cols = [CAT_COL[c] for c in CATEGORIES]
    g = df.groupby(keys, observed=True, sort=True) if keys else [((), df)]
    rows = []
    for key, part in g:
        key = key if isinstance(key, tuple) else (key,)
        means = part[["y", "yhat", "base", *cat_cols]].mean()
        units = exp_shapley(means[cat_cols].to_numpy(), float(means["base"]))
        row = dict(zip(keys, key, strict=True))
        row.update(
            n=len(part),
            n_firms=part["id"].nunique(),
            real_median=float(np.exp(part["y"].median())),
            pred_median=float(np.exp(part["yhat"].median())),
            real_geo=float(np.exp(means["y"])),
            pred_geo=float(np.exp(means["yhat"])),
            base_geo=float(np.exp(means["base"])),
            real_aggregate=_aggregate_multiple(part, target, "M"),
            pred_aggregate=_aggregate_multiple(part, target, "Mhat"),
            eps_median=float(part["eps"].median()),
            abs_eps_median=float(part["eps"].abs().median()),
        )
        for c, col, u in zip(CATEGORIES, cat_cols, units, strict=True):
            row[CATEGORY_ES.get(c, c)] = float(u)
            row["pct_" + CATEGORY_ES.get(c, c)] = float(np.expm1(means[col]))
            row["log_" + CATEGORY_ES.get(c, c)] = float(means[col])
        rows.append(row)
    out = pd.DataFrame(rows)
    out.attrs["target"] = target
    return out


def drivers(df: pd.DataFrame, target: str, level: str = "category", top: int | None = 10) -> pd.DataFrame:
    """Contribution of every category (``level="category"``), input (``"feature"``) or economic
    concept (``"concept"``, exact duplicates merged) to the typical multiple of ``df``, largest
    first: log points, % effect and turns of multiple (these add up to ``pred_geo - base_geo``)."""
    if level == "category":
        cols = {CATEGORY_ES.get(c, c): CAT_COL[c] for c in CATEGORIES}
        means = pd.Series({k: df[v].mean() for k, v in cols.items()})
    elif level in ("feature", "concept"):
        means = df[[PHI_COL[f] for f in FEATURES]].astype(float).mean()
        means.index = FEATURES
        if level == "concept":
            means = means.groupby(means.index.map(CONCEPT_OF)).sum()
    else:
        raise ValueError("level must be 'category', 'feature' or 'concept'")
    base = float(df["base"].mean())
    units = exp_shapley(means.to_numpy(), base)
    out = pd.DataFrame({"driver": means.index, "log": means.to_numpy(), "pct": np.expm1(means.to_numpy()),
                        "multiple": units})  # fmt: skip
    if level != "category":
        first = out["driver"].str.split(" = ").str[0]
        out["category"] = first.map(lambda f: CATEGORY_ES.get(CATEGORY_OF[f], CATEGORY_OF[f]))
        out["description"] = first.map(DESCRIPTIONS)
    out = out.reindex(out["multiple"].abs().sort_values(ascending=False).index).reset_index(drop=True)
    out.attrs.update(target=target, base_geo=float(np.exp(base)), pred_geo=float(np.exp(df["yhat"].mean())))
    return out.head(top) if top else out


def compare(a: pd.DataFrame, b: pd.DataFrame, target: str) -> pd.DataFrame:
    """Why the typical predicted multiple of group ``b`` differs from that of group ``a``.

    Rows: the shift of the base (general level of the market in the months of each group) and one
    row per category, with the difference of the mean log contributions and its share of
    ``exp(mean yhat_b) - exp(mean yhat_a)`` in turns of multiple (exact Shapley split).
    """
    cat_cols = [CAT_COL[c] for c in CATEGORIES]
    ma = a[["yhat", "base", *cat_cols]].mean()
    mb = b[["yhat", "base", *cat_cols]].mean()
    labels = [BASE_LABEL, *[CATEGORY_ES.get(c, c) for c in CATEGORIES]]
    delta = (mb - ma)[["base", *cat_cols]].to_numpy()
    units = exp_shapley(delta, float(ma["yhat"]))
    out = pd.DataFrame({"driver": labels, "log_diff": delta, "pct": np.expm1(delta), "multiple": units})
    out = out.reindex(out["multiple"].abs().sort_values(ascending=False).index).reset_index(drop=True)
    out.attrs.update(
        target=target,
        pred_geo_a=float(np.exp(ma["yhat"])),
        pred_geo_b=float(np.exp(mb["yhat"])),
        real_geo_a=float(np.exp(a["y"].mean())),
        real_geo_b=float(np.exp(b["y"].mean())),
        n_a=len(a),
        n_b=len(b),
    )
    return out


def check_summary(s: pd.DataFrame) -> float:
    """Largest gap between ``pred_geo`` and ``base_geo`` + the category turns (should be ~0)."""
    cats = [CATEGORY_ES.get(c, c) for c in CATEGORIES]
    return float((s["base_geo"] + s[cats].sum(axis=1) - s["pred_geo"]).abs().max())


# ---- data of the local dashboard ------------------------------------------------------------------
def _fast_groups(df: pd.DataFrame, target: str, keys: list[str], min_n: int) -> pd.DataFrame:
    """Vectorised ``summarize`` without the Shapley split (the dashboard does it): sizes, medians,
    aggregate multiples and mean log contributions per group."""
    cat_cols = [CAT_COL[c] for c in CATEGORIES]
    scale = df[SCALE[target]]
    debt = 0.0 if target == "lnm2b" else df["D"]
    num_r, num_p = df["M"] + debt, df["Mhat"] + debt
    ok = num_r.notna() & num_p.notna() & scale.notna()
    work = df[keys + ["id", "y", "yhat", "eps", "base", *cat_cols]].copy()
    work["abs_eps"] = work["eps"].abs()
    work["_nr"], work["_np"], work["_den"] = num_r.where(ok), num_p.where(ok), scale.where(ok)
    g = work.groupby(keys, observed=True, sort=True)
    out = g[["y", "yhat", "base", *cat_cols]].mean()
    out.columns = ["my", "myh", "mb", *[f"c{i}" for i in range(len(cat_cols))]]
    med = g[["y", "yhat", "eps", "abs_eps"]].median()
    sums = g[["_nr", "_np", "_den"]].sum()
    out["n"] = g.size()
    out["nf"] = g["id"].nunique()
    out["rmed"] = np.exp(med["y"])
    out["pmed"] = np.exp(med["yhat"])
    out["emed"] = med["eps"]
    out["aemed"] = med["abs_eps"]
    out["ragg"] = sums["_nr"] / sums["_den"]
    out["pagg"] = sums["_np"] / sums["_den"]
    out = out[out["n"] >= min_n].reset_index()
    return out


def _round(x: float, digits: int = 5):
    if x is None or not np.isfinite(x):
        return None
    return float(f"{x:.{digits}g}")


def dashboard_data(tables: dict[str, pd.DataFrame], min_n: int = 10, top_features: int = 12) -> dict:
    """Everything the local dashboard shows, aggregated (no firm-level rows): for every target the
    groups of every grouping and of every pair of groupings, and the main inputs of every group
    of one grouping. Groups with fewer than ``min_n`` valuations are left out."""
    dims = list(GROUPINGS)
    data: dict = {
        "dims": [{"key": d, "label": GROUPINGS[d], "ordinal": d in ORDINAL} for d in dims],
        "categories": [CATEGORY_ES.get(c, c) for c in CATEGORIES],
        "targets": [{"key": t, "label": MULTIPLE_LABEL[t]} for t in tables],
        "base_label": BASE_LABEL,
        "min_n": min_n,
        "by_target": {},
    }
    num_cols = ["n", "nf", "rmed", "pmed", "ragg", "pagg", "emed", "aemed", "my", "myh", "mb",
                *[f"c{i}" for i in range(len(CATEGORIES))]]  # fmt: skip
    for target, df in tables.items():
        entry: dict = {"groups": {}, "features": {}}
        df = df.assign(_all="Total")
        combos = (
            [["_all"]] + [[d] for d in dims] + [[a, b] for i, a in enumerate(dims) for b in dims[i + 1 :]]
        )
        for keys in combos:
            t = _fast_groups(df, target, keys, min_n)
            name = "|".join(k for k in keys if k != "_all") or "_all"
            entry["groups"][name] = {
                "keys": [[str(v) for v in t[k]] for k in keys if k != "_all"],
                "values": {
                    c: [int(v) for v in t[c]] if c in ("n", "nf") else [_round(v, 6) for v in t[c]]
                    for c in num_cols
                },
            }
        for keys in [["_all"]] + [[d] for d in dims]:
            feats = {}
            for key, part in df.groupby(keys[0], observed=True, sort=True):
                if len(part) < min_n:
                    continue
                top = drivers(part, target, level="concept", top=top_features)
                feats[str(key)] = [
                    [r.driver, r.category, r.description, _round(r.log), _round(r.multiple)]
                    for r in top.itertuples()
                ]
            entry["features"][keys[0] if keys[0] != "_all" else "_all"] = feats
        data["by_target"][target] = entry
    return data


__all__ = [
    "GROUPINGS", "MULTIPLE_LABEL", "TARGETS", "build_valuations", "check_summary", "compare", "drivers",
    "load_valuations", "select", "summarize",
]  # fmt: skip
