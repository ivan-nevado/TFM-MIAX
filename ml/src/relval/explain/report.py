"""Readable report of one valuation: the explanation (which inputs raise or lower the multiple) and
what the firm would have to change for the model to value it at its market price. In Spanish, for
the thesis and the team."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from relval.explain.counterfactual import Counterfactual
from relval.explain.firm import CATEGORY_ES, MULTIPLE_LABEL, FirmExplanation


def es(text: str) -> str:
    """Spanish number format: thousands with '.', decimals with ','."""
    return text.replace(",", "\x00").replace(".", ",").replace("\x00", ".")


def _x(v: float) -> str:
    return es(f"{v:,.2f}x")


def _pct(v: float, signed: bool = True) -> str:
    return es(f"{v:+.1%}" if signed else f"{v:.1%}")


def _usd(v: float) -> str:
    return es(f"{v:+,.0f}")


def _num(v: float, fmt: str = "+.2f") -> str:
    return es(format(v, fmt))


def _value(v, unit: str) -> str:
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return "-"
    if unit.startswith("USD"):
        return es(f"{v:,.0f}")
    return es(f"{v:.1%}")


SHORT = {"margin": "margen EBIT", "sales": "crecimiento de ventas", "deleverage": "deuda amortizada (M USD)",
         "working_capital": "circulante liberado"}  # fmt: skip


def explanation_md(e: FirmExplanation, top: int = 10) -> str:
    """Summary, then contributions by category (stable across seeds), then by variable (the ranking
    of single ratios inside a category is indicative: correlated ratios swap places between seeds)."""
    eps_txt = (
        "el modelo la valora por debajo del mercado"
        if e.eps < 0
        else "el modelo la valora por encima del mercado"
    )
    lines = [
        f"### {MULTIPLE_LABEL[e.target]}",
        "",
        f"- Múltiplo base del mes (empresa media para el modelo): **{_x(e.base_multiple)}**",
        f"- Múltiplo predicho: **{_x(e.predicted_multiple)}**; múltiplo real: **{_x(e.actual_multiple)}** "
        f"(diferencia {_num(e.actual_multiple - e.predicted_multiple)})",
        f"- Valor del capital predicho {_usd(e.Mhat)[1:]} M USD frente a {_usd(e.M)[1:]} M USD de mercado: "
        f"error de valoración ε = **{_pct(e.eps)}** ({eps_txt})",
        "",
        f"Qué mueve el múltiplo de {_x(e.base_multiple)} a {_x(e.predicted_multiple)}, por categoría:",
        "",
        "| Categoría | Efecto (%) | Veces de múltiplo | M USD de valor |",
        "|---|---|---|---|",
    ]
    for cat, r in e.by_group("category").iterrows():
        lines.append(
            f"| {CATEGORY_ES.get(cat, cat)} | {_pct(r['pct_effect'])} | {_num(r['contrib_multiple'])} | "
            f"{_usd(r['contrib_value_usd_m'])} |"
        )
    lines += [
        "",
        f"Las {top} variables que más pesan (el orden dentro de una categoría es orientativo):",
        "",
        "| Variable | Categoría | Valor | Percentil del mes | Efecto (%) | Veces de múltiplo | M USD de valor |",
        "|---|---|---|---|---|---|---|",
    ]
    for _, r in e.top(top).iterrows():
        val = r["value"]
        val_s = (
            f"{val:.0f}" if r["variable"] == "industry" else (es(f"{val:.3g}") if pd.notna(val) else "falta")
        )
        pct = r.get("month_percentile", np.nan)
        lines.append(
            f"| {r['variable']} ({r['description']}) | {CATEGORY_ES[r['category']]} | {val_s} | "
            f"{'' if pd.isna(pct) else f'P{100 * pct:.0f}'} | {_pct(r['pct_effect'])} | {_num(r['contrib_multiple'])} | "
            f"{_usd(r['contrib_value_usd_m'])} |"
        )
    rest = e.table["contrib_multiple"].sum() - e.top(top)["contrib_multiple"].sum()
    lines += [f"| resto ({len(e.table) - top} variables) | | | | | {_num(rest)} | |", ""]
    return "\n".join(lines)


def counterfactual_md(cf: Counterfactual) -> str:
    goal = (
        "El mercado paga **más** que el modelo. ¿Qué mejora de las cuentas, dentro de lo plausible, "
        "justificaría el precio de mercado?"
        if cf.direction > 0
        else "El mercado paga **menos** que el modelo. ¿Qué deterioro de las cuentas está descontando el mercado?"
    )
    lines = [
        f"#### Qué debería cambiar para llegar al múltiplo real ({MULTIPLE_LABEL[cf.target]})",
        "",
        goal,
        f"Rangos plausibles fijados con {cf.peers} en el mismo mes. Cada palanca cambia las partidas "
        "contables de forma coherente, se recalculan los ratios y se vuelve a valorar con el mismo modelo.",
        "",
        "| Palanca | Actual | Rango plausible | ¿Llega sola? | Valor necesario | Parte de la brecha que cierra |",
        "|---|---|---|---|---|---|",
    ]
    for _, r in cf.single.iterrows():
        unit = r["unit"]
        rng = f"{_value(r['range_low'], unit)} a {_value(r['range_high'], unit)}"
        if not r.get("usable", True):
            lines.append(
                f"| {r['label']} | {_value(r['current'], unit)} | {rng} | no se puede mover en esta dirección | - | - |"
            )
            continue
        lines.append(
            f"| {r['label']} | {_value(r['current'], unit)} | {rng} | {'sí' if r['closes_gap'] else 'no'} | "
            f"{_value(r.get('value_needed'), unit) if r['closes_gap'] else '-'} | {_pct(r['share_of_gap_closed'], False)} |"
        )
    if len(cf.best):
        lines += ["", "Combinaciones (menor esfuerzo; esfuerzo = parte del rango plausible usada):", ""]
        for _, b in cf.best.iterrows():
            parts = []
            for lv in b["levers"].split(" + "):
                s = b.get(f"s_{lv}", 0.0)
                if abs(s) < 1e-12:
                    continue
                unit = cf.ranges[lv].unit
                parts.append(
                    f"{SHORT[lv]}: {_value(cf.ranges[lv].current, unit)} → {_value(b[f'value_{lv}'], unit)} ({_pct(abs(s), False)[:-3]}% del rango)"
                )
            verdict = (
                "cierra la brecha"
                if b["closes_gap"]
                else f"cierra el {_pct(b['share_of_gap_closed'], False)} de la brecha"
            )
            lines.append(
                f"- Hasta {int(b['n_levers'])} palancas: {'; '.join(parts) or 'ninguna ayuda'} → ε = {_pct(b['eps_after'])}, {verdict}"
            )
    lines += [
        "",
        "Rangos: " + "; ".join(f"{cf.ranges[lv].unit}: {es(cf.ranges[lv].note)}" for lv in cf.ranges),
        "",
    ]
    return "\n".join(lines)


def waterfall_figure(e: FirmExplanation, path: Path, n: int = 8, group: str | None = None) -> Path:
    from matplotlib.figure import Figure  # no pyplot: does not touch the caller's backend

    wf = e.waterfall(n=n, group=group)
    if group == "category":
        wf["label"] = [CATEGORY_ES.get(lb, lb) for lb in wf["label"]]
    fig = Figure(figsize=(8, 0.42 * len(wf) + 1.2))
    ax = fig.subplots()
    level = 0.0
    for i, r in enumerate(wf.itertuples()):
        if r.kind in ("base", "total", "actual"):
            color = {"base": "#8a8f98", "total": "#1f4e79", "actual": "#c0504d"}[r.kind]
            ax.barh(i, r.value, color=color)
            ax.text(r.value, i, f" {r.value:.2f}x", va="center", fontsize=8)
            if r.kind == "base":
                level = r.value
            continue
        left = level if r.value >= 0 else level + r.value
        ax.barh(i, abs(r.value), left=left, color="#2e8b57" if r.value >= 0 else "#d9534f")
        ax.text(max(level, level + r.value), i, f" {r.value:+.2f}", va="center", fontsize=8)
        level += r.value
    ax.set_yticks(range(len(wf)))
    ax.set_yticklabels(wf["label"], fontsize=8)
    ax.invert_yaxis()
    ax.set_xlabel("veces de múltiplo")
    ax.set_title(f"{e.id} {e.date:%Y-%m}: {MULTIPLE_LABEL[e.target]}", fontsize=10)
    fig.tight_layout()
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=130)
    return path


def firm_report(
    name: str,
    explanations: list[FirmExplanation],
    cfs: list[Counterfactual | None],
    fig_dir: Path | None = None,
) -> str:
    e0 = explanations[0]
    lines = [f"## {name} ({e0.id}), {e0.date:%Y-%m}", ""]
    for e, cf in zip(explanations, cfs, strict=True):
        lines.append(explanation_md(e))
        if fig_dir is not None:
            p = waterfall_figure(e, fig_dir / f"{e.id}_{e.date:%Y%m}_{e.target}.png")
            lines += [f"![cascada]({p.name})", ""]
        if cf is not None:
            lines.append(counterfactual_md(cf))
    return "\n".join(lines)
