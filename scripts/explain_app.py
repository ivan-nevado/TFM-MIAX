"""Local app of the explainability work (firm-month explanations + aggregated groups).

    python scripts/explain_app.py            # http://127.0.0.1:8765
    python scripts/explain_app.py --port 9000

Needs the stored predictions and SHAP values of M6a (``data/predictions`` and ``data/artifacts``) and,
for the "Grupos" tab and the history heat map, ``python scripts/explain_groups.py`` run once. It listens
on 127.0.0.1 only: the data are licensed.
"""

from __future__ import annotations

import argparse
import webbrowser

import uvicorn

from relval.explain.app import create_app


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-browser", action="store_true")
    args = ap.parse_args()
    if not args.no_browser:
        webbrowser.open(f"http://127.0.0.1:{args.port}/")
    uvicorn.run(create_app(), host="127.0.0.1", port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
