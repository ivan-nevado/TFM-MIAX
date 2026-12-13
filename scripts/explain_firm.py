"""Explain the valuation of one firm in one month with the tuned GBM (M6a) and say what it would have
to change for the model to value it at its market price.

    python scripts/explain_firm.py AAPL.OQ 2019-12
    python scripts/explain_firm.py "apple" 2019-12 --targets lnm2b --no-counterfactual

Writes ``reports/explain/<id>_<yyyymm>.md`` and the waterfall figures next to it. Reads only stored
outputs and the panel; the month's models are refitted locally (deterministic, checked against the
stored predictions). The report contains licensed data: do not commit it.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from relval.explain.accounts import AccountStore
from relval.explain.counterfactual import search
from relval.explain.report import firm_report
from relval.explain.store import DEFAULT_RUN, ExplainStore, month_end


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("firm", help="id (e.g. AAPL.OQ) or part of the name")
    ap.add_argument("date", help="YYYY-MM")
    ap.add_argument("--targets", default="lnm2b,lnv2a,lnv2s")
    ap.add_argument("--config", default=DEFAULT_RUN)
    ap.add_argument("--no-counterfactual", action="store_true")
    ap.add_argument("--out", default="reports/explain")
    args = ap.parse_args()

    store = ExplainStore(args.config)
    d = month_end(args.date)
    month = store.month(d)
    if args.firm in set(month["id"]):
        firm_id = args.firm
    else:
        hits = store.find(args.firm, d)
        if len(hits) != 1:
            raise SystemExit(
                f"{len(hits)} firms match {args.firm!r} in {d:%Y-%m}:\n{hits.head(20).to_string()}"
            )
        firm_id = hits["id"].iloc[0]
    name = month.set_index("id").loc[firm_id, "name"]
    accounts = None if args.no_counterfactual else AccountStore(store.cfg)
    exps, cfs = [], []
    for t in args.targets.split(","):
        e = store.explain(firm_id, d, t)
        e.check()
        exps.append(e)
        cfs.append(None if accounts is None else search(store, accounts, firm_id, d, t))
    out = Path(args.out)
    md = firm_report(str(name), exps, cfs, fig_dir=out)
    path = out / f"{firm_id}_{d:%Y%m}.md"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(md, encoding="utf-8")
    print(md)
    print(f"\n[written] {path}")


if __name__ == "__main__":
    main()
