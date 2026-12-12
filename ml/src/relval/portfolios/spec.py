"""Portfolio specifications and the YAML catalogs that list them.

A catalog (``ml/configs/portfolios/*.yaml``) names the models whose stored predictions give the
signals, the seeds, the return treatments, the weightings and a list of portfolio constructions.
``load_catalog`` expands it into ``Spec`` objects, one per construction, signal, weighting and
treatment. ``spec_id`` hashes everything that changes the returns (not the display name), so the same
portfolio keeps its id when it is renamed or moved to another catalog.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, field, replace
from pathlib import Path

import pandas as pd
import yaml

from relval.config import find_root


def catalog_dir() -> Path:
    return find_root() / "ml" / "configs" / "portfolios"


def frozen_file() -> Path:
    return catalog_dir() / "FROZEN.yaml"


# Formation months (the signal of month t, held in t+1). Holding months run one month later.
PERIODS = {
    "design": (pd.Timestamp("1990-01-31"), pd.Timestamp("2019-11-30")),
    "test": (pd.Timestamp("2020-01-31"), pd.Timestamp("2025-11-30")),
}
TREATMENTS = {
    "mvfill": "missing return of t+1 replaced by mv(t+1)/mv(t) - 1 (no dividends)",
    "exclude": "firms without a return of t+1 dropped from the month (portfolios_20261212)",
}


@dataclass(frozen=True)
class Construction:
    """How one signal becomes long and short weights, and how they are held."""

    sort: str = "quantile"  # quantile | top_k | votes
    n: int = 5  # quantiles (long = top, short = bottom)
    k: int | None = None  # top_k: firms per leg
    breakpoints: str = "nyse"  # nyse | all
    legs: str = "long_short"  # long_short | long | short (long-only top or bottom portfolio)
    weighting: str = "vw"  # vw (equity value at t) | ew
    ew_floor: float = 0.20  # ew: drop firms below this NYSE size percentile at t
    neutral: str | None = None  # trbc | ff12: sort within sectors, sector weights equal in both legs
    sector_scheme: str | None = None  # trbc | ff12: with ``sector``, only firms of that sector
    sector: str | None = None
    size_group: int | None = None  # 1..size_groups: NYSE size groups at t, then the eps sort
    size_groups: int = 3
    long_filter: str | None = None  # quality: long leg only firms with ROE > 0 and debt below median
    hold: int = 1  # months each formation is held (buy and hold, weights drift)
    every: int = 1  # form every ``every`` months (1 with hold > 1: overlapping, Jegadeesh-Titman)
    cost_bp: float = 0.0  # one-way cost in basis points per unit of turnover

    def __post_init__(self):
        checks = [
            (self.sort in ("quantile", "top_k", "votes"), f"sort {self.sort}"),
            (self.sort != "top_k" or (self.k or 0) > 0, "top_k needs k"),
            (self.breakpoints in ("nyse", "all"), f"breakpoints {self.breakpoints}"),
            (self.legs in ("long_short", "long", "short"), f"legs {self.legs}"),
            (self.weighting in ("vw", "ew"), f"weighting {self.weighting}"),
            (self.neutral in (None, "trbc", "ff12"), f"neutral {self.neutral}"),
            (self.sector_scheme in (None, "trbc", "ff12"), f"sector_scheme {self.sector_scheme}"),
            ((self.sector is None) == (self.sector_scheme is None), "sector needs sector_scheme"),
            (self.long_filter in (None, "quality"), f"long_filter {self.long_filter}"),
            (self.hold >= 1 and self.every >= 1 and self.every <= self.hold, "hold/every"),
            (self.size_group is None or 1 <= self.size_group <= self.size_groups, "size_group"),
            (self.n >= 2, "n >= 2"),
        ]
        for ok, what in checks:
            if not ok:
                raise ValueError(f"invalid construction: {what}")


@dataclass(frozen=True)
class Signal:
    """Where the sort variable comes from.

    kind "model": eps of ``run`` for ``target``. "combined": mean cross-sectional percentile rank of
    eps over the three targets of ``run`` (firms with at least two). "consensus_rank": mean rank over
    the models in ``runs`` for ``target``. "consensus_votes": long if the firm is in the top quintile
    for at least ``min_votes`` of those models, short if in the bottom quintile."""

    kind: str
    target: str
    run: str | None = None
    runs: tuple[str, ...] = ()
    min_votes: int = 5


@dataclass(frozen=True)
class Spec:
    name: str
    catalog: str
    construction: Construction
    signal: Signal
    treatment: str
    seeds: tuple[int, ...]
    role: str = "test"  # test (enters a multiple-testing family) | reference (reported only)
    extra: dict = field(default_factory=dict, compare=False, hash=False)

    def content(self) -> dict:
        return {
            "construction": asdict(self.construction),
            "signal": asdict(self.signal),
            "treatment": self.treatment,
            "seeds": list(self.seeds),
        }

    @property
    def spec_id(self) -> str:
        text = json.dumps(self.content(), sort_keys=True, default=str)
        return hashlib.sha256(text.encode()).hexdigest()[:12]

    def row(self) -> dict:
        """Flat description for the specs table."""
        out = {"spec_id": self.spec_id, "name": self.name, "catalog": self.catalog, "role": self.role}
        out.update(
            {
                f"signal_{k}": (",".join(v) if isinstance(v, tuple) else v)
                for k, v in asdict(self.signal).items()
            }
        )
        out.update(asdict(self.construction))
        out.update({"treatment": self.treatment, "seeds": ",".join(map(str, self.seeds))})
        return out


def catalog_path(name: str) -> Path:
    p = Path(name)
    return p if p.suffix == ".yaml" and p.exists() else catalog_dir() / f"{name}.yaml"


def catalog_digest(names: list[str]) -> dict[str, str]:
    return {n: hashlib.sha256(catalog_path(n).read_bytes()).hexdigest() for n in names}


def load_catalog(name: str) -> tuple[dict, list[Spec]]:
    """Read a catalog and expand it into specs. Returns (raw catalog, specs)."""
    raw = yaml.safe_load(catalog_path(name).read_text(encoding="utf-8"))
    cat = raw["catalog"]
    seeds = tuple(int(s) for s in raw["seeds"])
    runs = [m["label"] for m in raw["models"]]
    signal_runs = raw.get("signal_models", runs)
    consensus_runs = tuple(raw.get("consensus_models", runs))
    targets = list(raw["targets"])
    specs: list[Spec] = []

    def signals_for(kinds: list[str]) -> list[Signal]:
        out = []
        for kind in kinds:
            if kind == "model":
                out += [Signal("model", t, run=r) for r in signal_runs for t in targets]
            elif kind == "combined":
                out += [Signal("combined", "combined", run=r) for r in signal_runs]
            elif kind == "consensus_rank":
                out += [Signal("consensus_rank", t, runs=consensus_runs) for t in targets]
            elif kind == "consensus_votes":
                out += [Signal("consensus_votes", t, runs=consensus_runs) for t in targets]
            else:
                raise ValueError(f"unknown signal kind {kind}")
        return out

    for p in raw["portfolios"]:
        base = Construction(**p.get("construction", {}))
        variants = [(p["name"], base)]
        for key, values in (p.get("expand") or {}).items():
            variants = [(f"{n} {key}={v}", replace(c, **{key: v})) for n, c in variants for v in values]
        for name, c in variants:
            for sig in signals_for(p.get("signals", ["model"])):
                if sig.kind == "consensus_votes" and c.sort != "votes":
                    c_sig = replace(c, sort="votes")
                else:
                    c_sig = c
                for w in p.get("weightings", raw["weightings"]):
                    for tr in p.get("treatments", raw["treatments"]):
                        specs.append(
                            Spec(
                                name, cat, replace(c_sig, weighting=w), sig, tr, seeds, p.get("role", "test")
                            )
                        )
    for ref in raw.get("references", []) or []:
        for m in ref["models"]:
            for w in raw["weightings"]:
                for tr in raw["treatments"]:
                    specs.append(
                        Spec(
                            ref["name"], cat, Construction(weighting=w), Signal("model", m, run=ref["label"]),
                            tr, tuple(int(s) for s in ref["seeds"]), "reference",
                        )
                    )  # fmt: skip
    ids = [s.spec_id for s in specs]
    if len(ids) != len(set(ids)):
        dup = pd.Series(ids).value_counts()
        raise ValueError(f"duplicate specs in {name}: {dup[dup > 1].index.tolist()[:5]}")
    return raw, specs


def check_frozen(period: str, catalogs: list[str]) -> None:
    """The test period runs only with frozen catalogs whose bytes have not changed since freezing."""
    if period == "design":
        return
    if not frozen_file().exists():
        raise SystemExit(f"period {period!r} needs {frozen_file()} (freeze the catalogs first)")
    frozen = yaml.safe_load(frozen_file().read_text(encoding="utf-8"))["catalogs"]
    now = catalog_digest(catalogs)
    changed = [c for c in catalogs if frozen.get(c) != now[c]]
    if changed:
        raise SystemExit(f"catalogs changed after freezing: {changed}")
