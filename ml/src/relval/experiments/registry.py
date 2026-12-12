"""Discovery and validation of the experiment configs in ``ml/configs/experiments/``.

An experiment config has an ``experiment`` block:

    experiment:
      id: e1_l1                      # equal to the file stem; run_name must be experiments/<id>
      family: E1 robust loss         # groups experiments in the comparison tables
      title: GBM with L1 loss
      hypothesis: ...                # written before the run, never edited after seeing results
      baseline: replication          # run whose predictions it is compared with
      models: [ML_lnm2b, ML_lnv2a, ML_lnv2s]
      compare_to:                    # optional: baseline models of another name (default: same name)
        RF_lnm2b: [ML_lnm2b, CART_lnm2b]
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from relval.config import Config, find_root, load_config
from relval.models.specs import BASE_MODELS, SPECS

EXPERIMENTS_SUBDIR = "experiments"
RUN_PREFIX = "experiments/"


@dataclass
class Experiment:
    id: str
    family: str
    title: str
    hypothesis: str
    baseline: str
    models: list[str]
    cfg: Config
    compare_to: dict[str, list[str]] | None = None

    def baseline_models(self, model: str) -> list[str]:
        """Baseline models paired with ``model`` (default: the model of the same name)."""
        return list((self.compare_to or {}).get(model) or [model])

    @property
    def config_name(self) -> str:
        return f"{EXPERIMENTS_SUBDIR}/{self.id}.yaml"


def is_experiment(cfg: Config) -> bool:
    return bool(cfg.get("experiment"))


def experiment_models(cfg: Config) -> list[str]:
    """Models an experiment trains (default: the three base GBMs)."""
    return list(cfg.get("experiment.models") or BASE_MODELS)


def validate(cfg: Config) -> Experiment:
    meta = cfg.get("experiment") or {}
    exp_id = str(meta.get("id", ""))
    problems = []
    if not exp_id:
        problems.append("experiment.id is missing")
    if cfg.source_file is not None and Path(cfg.source_file).stem != exp_id:
        problems.append(f"experiment.id {exp_id!r} differs from the file name {Path(cfg.source_file).name!r}")
    # experiments live in ml/configs/experiments (run experiments/<id>); out-of-sample runs of the
    # same models in ml/configs/oos (run oos/<id>)
    prefix = f"{Path(cfg.source_file).parent.name}/" if cfg.source_file is not None else RUN_PREFIX
    if cfg.run_name != prefix + exp_id:
        problems.append(f"run_name must be {prefix + exp_id!r} (is {cfg.run_name!r})")
    models = experiment_models(cfg)
    unknown = [m for m in models if m not in SPECS]
    if unknown:
        problems.append(f"unknown models {unknown}")
    compare_to = {str(k): [str(v) for v in (vs if isinstance(vs, list) else [vs])]
                  for k, vs in (meta.get("compare_to") or {}).items()}  # fmt: skip
    for model, bases in compare_to.items():
        if model not in models:
            problems.append(f"compare_to names {model!r}, which is not in experiment.models")
        bad = [b for b in bases if b not in SPECS]
        if bad:
            problems.append(f"compare_to {model!r}: unknown baseline models {bad}")
    for name in meta.get("extra_baselines") or []:  # other runs to compare with (e.g. the five-seed L1 GBM)
        stem = str(name) if str(name).endswith(".yaml") else f"{name}.yaml"
        if not (cfg.root / "ml" / "configs" / stem).exists():
            problems.append(f"extra_baselines: no config ml/configs/{stem}")
    if problems:
        raise ValueError(f"invalid experiment config {cfg.source_file}: " + "; ".join(problems))
    return Experiment(
        id=exp_id,
        family=str(meta.get("family", "")),
        title=str(meta.get("title", exp_id)),
        hypothesis=" ".join(str(meta.get("hypothesis", "")).split()),
        baseline=str(meta.get("baseline", "replication")),
        models=models,
        cfg=cfg,
        compare_to=compare_to or None,
    )


def discover(root: Path | None = None) -> list[Experiment]:
    """Every experiment config, sorted by id. Files starting with ``_`` are shared bases, not
    experiments. Invalid files raise (a typo must not go unnoticed)."""
    root = (root or find_root()).resolve()
    folder = root / "ml" / "configs" / EXPERIMENTS_SUBDIR
    files = sorted(f for f in folder.glob("*.yaml") if not f.name.startswith("_"))
    return [validate(load_config(f, root=root)) for f in files]


def baseline_config(exp: Experiment) -> Config:
    """Config of the baseline run (the replication unless the experiment names another file)."""
    name = exp.baseline if exp.baseline.endswith(".yaml") else f"{exp.baseline}.yaml"
    return load_config(name, root=exp.cfg.root)
