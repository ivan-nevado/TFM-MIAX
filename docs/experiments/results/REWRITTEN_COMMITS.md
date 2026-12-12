# Rewritten commit hashes (2026-12-12)

Before the first push, the 14 commits after `0feabf4` were rewritten so that the author and the messages are consistent. Only the author or committer and the message changed. Each new commit has exactly the same file tree as the old one, which was checked commit by commit, so code and results are unchanged.

Snapshots, manifests and `ml/configs/portfolios/FROZEN.yaml` were written before the rewrite and still cite the old hashes. They are historical records and are kept as they were. Use this table to find the commit that corresponds to each old hash. For example, the freeze commit `2bd716f` is `b5bd544`, and the `git-e545b83` training image was built from the code of `b0f7d37`.

| Old | New | Message |
|---|---|---|
| `3910076` | `5d4ef56` | Auditoría de E1-E6: intervalos por bloques, E5 cruzado y colas |
| `e545b83` | `b0f7d37` | Añade CatBoost y GBM + LASSO con 5 semillas |
| `d94b8f0` | `27458a4` | Resultados de CatBoost y GBM + LASSO con 5 semillas |
| `d92f8e0` | `30cea37` | Carteras long-short como en el paper, 359 meses |
| `4ac278d` | `040ea32` | Analiza las rentabilidades ausentes y añade la tabla IA.7 |
| `88232fd` | `3e23a61` | Añade el motor y los catálogos de carteras |
| `a45ca02` | `f33b5ab` | Carteras 1990-2019 antes de congelar |
| `25991ed` | `e492c33` | Documenta REITs y financieras frente al paper |
| `2bd716f` | `b5bd544` | Trata las rentabilidades ausentes según el motivo |
| `46538b3` | `29981b4` | Congela las carteras 1990-2019 |
| `ab9fb87` | `e9f5286` | Prepara el periodo 2020-2025 |
| `5bf4077` | `901e1f2` | Explica cómo repetir todo con otro panel |
| `9046d38` | `8fdd9c1` | Random forest del protocolo C con árboles en paralelo |
| `b97a260` | `a23b79b` | Actualiza la documentación de progreso |
