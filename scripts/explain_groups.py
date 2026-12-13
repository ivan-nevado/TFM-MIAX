"""Build the table of explained valuations and the local dashboard of explanations by group.

    python scripts/explain_groups.py            # reuse the cached tables if present
    python scripts/explain_groups.py --rebuild  # rebuild them from predictions + SHAP

Writes ``data/derived/explain_groups/valuations_<target>.parquet`` (one row per firm-month, for the
notebook) and ``reports/explain/grupos.html`` (aggregated groups only, opens in a browser, no
server). Both locations are git-ignored: they derive from licensed data.
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

from relval.explain import groups as G
from relval.explain.store import ExplainStore

TEMPLATE = Path(G.__file__).with_name("groups_dashboard.html")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--rebuild", action="store_true", help="rebuild the cached tables of valuations")
    ap.add_argument("--cache", default="data/derived/explain_groups")
    ap.add_argument("--out", default="reports/explain/grupos.html")
    ap.add_argument("--min-n", type=int, default=10, help="smallest group shown (valuations)")
    ap.add_argument(
        "--html-only", action="store_true", help="reuse the cached dashboard data, rewrite the page"
    )
    args = ap.parse_args()
    cached = Path(args.cache) / "dashboard.json"
    if args.html_only and cached.exists():
        write_page(cached.read_text(encoding="utf-8"), Path(args.out))
        return

    t0 = time.time()
    store = ExplainStore()
    tables = {t: G.load_valuations(t, root=args.cache, store=store, rebuild=args.rebuild) for t in G.TARGETS}
    print(f"tables: {', '.join(f'{t} {len(df):,}' for t, df in tables.items())}  ({time.time() - t0:.0f}s)")

    for t, df in tables.items():  # the split must add up for every group
        gap = max(G.check_summary(G.summarize(df, t, d)) for d in ("año", "sector_ff12", "tamaño"))
        print(f"check {t}: max |base + categories - predicted| = {gap:.2e}")
        if gap > 1e-6:
            raise SystemExit(f"{t}: group split does not add up ({gap})")

    data = G.dashboard_data(tables, min_n=args.min_n)
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    cached.write_text(payload, encoding="utf-8")
    write_page(payload, Path(args.out))
    print(f"done in {time.time() - t0:.0f}s")


def write_page(payload: str, out: Path) -> None:
    html = TEMPLATE.read_text(encoding="utf-8").replace("/*__DATA__*/", payload.replace("</", "<\\/"))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    print(f"wrote {out} ({out.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
