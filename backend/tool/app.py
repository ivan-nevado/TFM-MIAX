"""API of the analyst tool: one Lambda behind API Gateway, which only lets signed-in users through
(Cognito JWT authorizer). Reads the export of ``relval.serving`` from a private bucket.

Licensed data never leaves in bulk: aggregates, one page of 25 firms or one firm at a time.

Local development, without sign-in and only on this machine:
    TOOL_DATA=../reports/app_export python -m tool.app
"""

from __future__ import annotations

import base64
import gzip
import io
import json
import os
import re
import time
import traceback
from functools import lru_cache

import numpy as np

from tool import backtest, edgar, market, portfolios
from tool.backtest import BadRequest, lst

DATA = os.environ.get("TOOL_DATA", "")  # s3://bucket/prefix or a local folder
CACHE = os.environ.get(
    "TOOL_CACHE", "s3://relval-dev-artifacts-364694604800/app/v1"
)  # months and models when DATA is local
TABLE = os.environ.get("TOOL_TABLE", "")
# Who may use the portfolio simulator, which shows licensed data by firm: "off" (nobody, until the LSEG
# terms are confirmed: docs/replication/BLOCKERS.md, section 8), "group" (members of the Cognito group
# below) or "on" (every signed-in user). Local development turns it on.
PORTFOLIOS = os.environ.get("TOOL_PORTFOLIOS", "off")
GROUP = "portfolios"
MAX_ITEM = 60_000


class NotFound(LookupError):
    pass


class Forbidden(PermissionError):
    pass


@lru_cache(maxsize=1)
def _s3():
    import boto3

    return boto3.client("s3")


def read(name: str) -> bytes:
    root = DATA if DATA.startswith("s3://") or os.path.exists(os.path.join(DATA, name)) else CACHE
    if not root.startswith("s3://"):
        with open(os.path.join(root, name), "rb") as f:
            return f.read()
    bucket, _, prefix = root[5:].partition("/")
    try:
        return _s3().get_object(Bucket=bucket, Key=f"{prefix}/{name}")["Body"].read()
    except _s3().exceptions.NoSuchKey:
        raise NotFound("No hay datos de ese mes") from None


@lru_cache(maxsize=1)
def meta() -> dict:
    return json.loads(read("meta.json"))


@lru_cache(maxsize=1)
def data() -> dict:
    z = np.load(io.BytesIO(read("universe.npz")))
    d = {k: z[k] for k in z.files}
    d["filters"] = {k[2:]: d.pop(k) for k in list(d) if k.startswith("f_")}
    d["sectorNames"] = meta()["sectors"]
    d["nyse"] = meta()["exchanges"].index("NYSE") if "NYSE" in meta()["exchanges"] else -1
    return d


@lru_cache(maxsize=4)
def month(m: int) -> dict:
    if m not in meta()["months"]:
        raise NotFound("Mes fuera del periodo disponible")
    z = np.load(io.BytesIO(read(f"months/{m}.npz")))
    return {k: z[k] for k in z.files}


def firm_index(fid: str) -> int:
    hit = np.flatnonzero(data()["ids"] == fid)
    if not len(hit):
        raise NotFound("Empresa no encontrada")
    return int(hit[0])


# ---- routes -----------------------------------------------------------------------------------
def r_meta(q, b, u):
    d = data()
    return {**meta(), "firmsNow": int((~np.isnan(d["M"][-1])).sum())}


def r_search(q, b, u):
    d, text = data(), str(q.get("q", "")).strip().lower()
    if not text:
        return []
    seen = ~np.isnan(d["M"])
    hits = []
    for i, (n, t) in enumerate(zip(d["names"], d["tickers"], strict=True)):
        name, tick = n.lower(), t.lower()
        if text in name or tick.startswith(text):
            hits.append(
                (
                    (
                        tick != text,
                        not name.startswith(text),
                        -float(np.nanmax(np.where(seen[:, i], d["M"][:, i], 0))),
                    ),
                    i,
                )
            )
    hits.sort()
    out = []
    for _, i in hits[:10]:
        m = np.flatnonzero(seen[:, i])
        out.append({"id": str(d["ids"][i]), "name": str(d["names"][i]), "ticker": str(d["tickers"][i]), "sector": int(d["sector"][i]),
                    "from": int(d["months"][m[0]]), "to": int(d["months"][m[-1]])})  # fmt: skip
    return out


def r_firm(q, b, u, fid):
    d, i = data(), firm_index(fid)
    m = np.flatnonzero(~np.isnan(d["M"][:, i]))
    return {"id": fid, "name": str(d["names"][i]), "ticker": str(d["tickers"][i]), "sector": int(d["sector"][i]), "industry": int(d["industry"][i]),
            "exchange": int(d["exchange"][i]), "financial": bool(d["financial"][i]), "months": [int(d["months"][k]) for k in m],
            "actual": [lst(np.exp(d["y"][j, m, i]), 3) for j in range(3)], "model": [lst(np.exp(d["yhat"][j, m, i]), 3) for j in range(3)],
            "eps": [lst(d["eps"][j, m, i], 4) for j in range(3)], "cap": lst(d["M"][m, i], 1)}  # fmt: skip


def r_firm_month(q, b, u, fid, m):
    z = month(int(m))
    hit = np.flatnonzero(z["id"] == fid)
    if not len(hit):
        raise NotFound("La empresa no está en la muestra ese mes")
    k = int(hit[0])
    return {"block": int(z["block"][k]), "x": lst(z["X"][k], 7), "acc": lst(z["acc"][k], 4), "lag": lst(z["lag"][k], 4), "y": lst(z["y"][k], 6),
            "yhat": lst(z["yhat"][k], 6), "datadate": str(z["datadate"][k]),
            **{c: lst([z[c][k]], 4)[0] for c in ("M", "B", "A", "S", "D")}}  # fmt: skip


@lru_cache(maxsize=64)
def _reference(m: int, sector: int) -> dict:
    """Distribution of every input in the month (and in the sector): slider ranges and percentiles."""
    z, d = month(m), data()
    grid = [1, 5, 10, 25, 50, 75, 90, 95, 99]
    sec = d["sector"][np.searchsorted(d["ids"], z["id"])]
    X = z["X"].astype(float)
    pick = X[sec == sector] if (sec == sector).sum() >= 15 else X
    import warnings

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        a, s = np.nanpercentile(X, grid, axis=0), np.nanpercentile(pick, grid, axis=0)
        mult = np.exp(
            np.nanpercentile(z["y"][sec == sector] if (sec == sector).sum() else z["y"], [25, 50, 75], axis=0)
        )
    return {"grid": grid, "all": [lst(c, 7) for c in a.T], "sector": [lst(c, 7) for c in s.T], "n": int(len(X)), "nSector": int(len(pick)),
            "multiples": [lst(c, 3) for c in mult.T]}  # fmt: skip


ACC = [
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
    "sale",
]  # first columns of acc


@lru_cache(maxsize=64)
def _peer_stats(m: int, industry: int) -> dict:
    """What the plausible range of a decision needs (relval.explain.levers.lever_ranges): quantiles of
    the FF49 industry in the month, or of the whole month when it has fewer than 15 firms."""
    z, F = month(m), meta()["features"]
    same = z["X"][:, F.index("industry")] == industry
    pick = same if same.sum() >= 15 else np.ones(len(same), bool)
    X, a = z["X"][pick].astype(float), z["acc"][pick].astype(float)

    def quant(v, *qs):
        v = v[np.isfinite(v)]
        return lst(np.quantile(v, qs), 7) if len(v) else [None] * len(qs)

    with np.errstate(divide="ignore", invalid="ignore"):
        col = {k: a[:, ACC.index(k)] for k in ("che", "at", "rect", "invt", "sale")}
        return {
            "margin": quant(X[:, F.index("opmad_wr")], 0.1, 0.9), "growth": quant(X[:, F.index("salesgrowth_an")], 0.1, 0.9),
            "cash": quant(col["che"] / col["at"], 0.25)[0], "debt": quant(X[:, F.index("debt_at_wr")], 0.9)[0],
            "receivables": quant(col["rect"] / col["sale"], 0.25, 0.75), "inventory": quant(col["invt"] / col["sale"], 0.25, 0.75),
            "n": int(pick.sum()), "industry": bool(same.sum() >= 15),
        }  # fmt: skip


def r_reference(q, b, u, m):
    return {
        **_reference(int(m), int(q.get("sector", -1))),
        "peers": _peer_stats(int(m), int(q.get("industry", 0))),
    }


@lru_cache(maxsize=24)
def _market(by: str, target: int) -> dict:
    return market.run(data(), {"by": by, "target": target})


def r_market(q, b, u):
    return _market(str(q.get("by", "todo")), int(q.get("target", 0)))


def r_effects(q, b, u, fid):
    """Effect of every category on the firm's three multiples, month by month (log points)."""
    d, i = data(), firm_index(fid)
    m = np.flatnonzero(~np.isnan(d["M"][:, i]))
    return [[lst(row, 3) for row in d["cat"][j, m, i]] for j in range(3)]


def r_model(q, b, u, m, k):
    return gzip.decompress(read(f"models/{int(m)}_{int(k)}.json.gz")).decode()


def r_peers(q, b, u):
    """Firms the model values for similar reasons: the closest profiles of SHAP values."""
    z, d = month(int(b["month"])), data()
    j = int(b.get("target", 0))
    phi = np.asarray(b["phi"], float)
    if phi.shape != (97,) or not 0 <= j <= 2 or not np.isfinite(phi).all():
        raise BadRequest("Perfil de explicación no válido")
    S = z["shap"][j].astype(float)
    dist = np.sqrt(((S - phi) ** 2).sum(axis=1))
    dist[z["id"] == str(b.get("exclude"))] = np.inf
    near = np.argsort(dist)[:8]
    ref = float(np.median(dist[np.isfinite(dist)]))
    pos = np.searchsorted(d["ids"], z["id"])
    return [{"id": str(z["id"][i]), "name": str(d["names"][pos[i]]), "sector": int(d["sector"][pos[i]]), "similarity": round(float(np.exp(-dist[i] / ref)), 3),
             "actual": lst([np.exp(z["y"][i, j])], 3)[0], "model": lst([np.exp(z["yhat"][i, j])], 3)[0], "cap": lst([z["M"][i]], 1)[0]} for i in near]  # fmt: skip


def r_backtest(q, b, u):
    return backtest.run(data(), b)


def r_screen(q, b, u):
    return backtest.screen(data(), b)


def r_sec_search(q, b, u):
    return edgar.search(str(q.get("q", "")))


def r_sec(q, b, u, cik):
    out = edgar.accounts(int(cik))
    sic = int(out["sic"] or 0)
    table = meta()["sic"]
    out["industry"] = int(table[sic]) if 0 < sic < len(table) else 0
    out["financial"] = 6000 <= sic <= 6999
    return out


@lru_cache(maxsize=1)
def store() -> portfolios.Store:
    return portfolios.Store(lambda name: read(f"portfolios/{name}"))


def r_portfolios(q, b, u):
    return portfolios.meta(store())


def simulator(answer):
    return lambda q, b, u: answer(store(), b)


LOCAL_ITEMS: dict[str, dict] = {}


def _table():
    import boto3

    return boto3.resource("dynamodb").Table(TABLE)


def r_items(q, b, u):
    if not TABLE:
        return sorted(LOCAL_ITEMS.values(), key=lambda x: -x["saved"])
    from boto3.dynamodb.conditions import Key

    rows = _table().query(KeyConditionExpression=Key("user").eq(u))["Items"]
    return sorted((json.loads(r["body"]) for r in rows), key=lambda x: -x["saved"])


def r_item_put(q, b, u, key):
    item = {
        "key": key,
        "kind": str(b.get("kind", ""))[:20],
        "name": str(b.get("name", ""))[:80],
        "data": b.get("data"),
        "saved": int(time.time()),
    }
    body = json.dumps(item)
    if len(body) > MAX_ITEM:
        raise BadRequest("Demasiado grande para guardarlo")
    if TABLE:
        _table().put_item(Item={"user": u, "key": key, "body": body})
    else:
        LOCAL_ITEMS[key] = item
    return item


def r_item_delete(q, b, u, key):
    if TABLE:
        _table().delete_item(Key={"user": u, "key": key})
    else:
        LOCAL_ITEMS.pop(key, None)
    return {}


ROUTES = [(m, re.compile(p + "$"), f) for m, p, f in [
    ("GET", "/api/meta", r_meta), ("GET", "/api/firms", r_search), ("GET", r"/api/firms/([\w.\-^]+)", r_firm),
    ("GET", r"/api/firms/([\w.\-^]+)/effects", r_effects), ("GET", "/api/market", r_market),
    ("GET", r"/api/firms/([\w.\-^]+)/(\d{6})", r_firm_month), ("GET", r"/api/reference/(\d{6})", r_reference),
    ("GET", r"/api/models/(\d{6})/([0-4])", r_model), ("POST", "/api/peers", r_peers), ("POST", "/api/backtest", r_backtest),
    ("POST", "/api/screen", r_screen), ("GET", "/api/sec", r_sec_search), ("GET", r"/api/sec/(\d{1,10})", r_sec),
    ("GET", "/api/portfolios", r_portfolios), ("POST", "/api/portfolios/run", simulator(portfolios.summary)),
    ("POST", "/api/portfolios/compare", simulator(portfolios.compare)), ("POST", "/api/portfolios/positions", simulator(portfolios.positions)),
    ("POST", "/api/portfolios/holdings", simulator(portfolios.holdings)), ("POST", "/api/portfolios/trades", simulator(portfolios.trades)),
    ("POST", "/api/portfolios/investments", simulator(portfolios.investments)), ("POST", "/api/portfolios/explain", simulator(portfolios.explain)),
    ("POST", "/api/portfolios/firm", simulator(portfolios.firm)),
    ("GET", "/api/items", r_items), ("PUT", r"/api/items/([\w\-]{1,64})", r_item_put), ("DELETE", r"/api/items/([\w\-]{1,64})", r_item_delete),
]]  # fmt: skip


def authorize(path: str, groups: str) -> None:
    allowed = PORTFOLIOS == "on" or (PORTFOLIOS == "group" and GROUP in re.findall(r"[\w\-]+", groups))
    if path.startswith("/api/portfolios") and not allowed:
        raise Forbidden(
            "Las carteras empresa a empresa son solo para el equipo del proyecto. Si te acaban de dar acceso, sal y vuelve a entrar"
            if PORTFOLIOS == "group"
            else "El simulador de carteras está cerrado hasta confirmar la licencia de los datos"
        )


def dispatch(
    method: str, path: str, query: dict, body: bytes | None, user: str, groups: str = ""
) -> tuple[int, str]:
    for m, rx, fn in ROUTES:
        hit = rx.match(path)
        if not hit or m != method:
            continue
        try:
            authorize(path, groups)
            out = fn(query, json.loads(body) if body else {}, user, *hit.groups())
            return 200, out if isinstance(out, str) else json.dumps(
                out, separators=(",", ":"), allow_nan=False
            )
        except (BadRequest, KeyError, TypeError, ValueError) as exc:
            if not isinstance(exc, BadRequest):
                traceback.print_exc()
            return 400, json.dumps(
                {"error": str(exc) if isinstance(exc, BadRequest) else "Petición no válida"}
            )
        except Forbidden as exc:
            return 403, json.dumps({"error": str(exc)})
        except (NotFound, edgar.NotFound) as exc:
            return 404, json.dumps({"error": str(exc)})
        except Exception:  # the log has the detail, the user a plain message
            traceback.print_exc()
            return 500, json.dumps({"error": "Algo ha fallado en el servidor. Inténtalo de nuevo."})
    return 404, json.dumps({"error": "Ruta desconocida"})


def handler(event, context):
    if event.get("warm"):  # scheduled or deploy-time call: load the data before a user waits for it
        data()
        return {"ok": True}
    http = event["requestContext"]["http"]
    claims = event["requestContext"].get("authorizer", {}).get("jwt", {}).get("claims", {})
    user = claims.get("sub")
    if not user:
        return {"statusCode": 401, "body": "{}"}
    raw = event.get("body")
    body = base64.b64decode(raw) if raw and event.get("isBase64Encoded") else (raw or "").encode()
    code, text = dispatch(
        http["method"], event["rawPath"], event.get("queryStringParameters") or {}, body, user,
        str(claims.get("cognito:groups", "")),
    )  # fmt: skip
    return {"statusCode": code, "isBase64Encoded": True, "body": base64.b64encode(gzip.compress(text.encode(), 5)).decode(),
            "headers": {"content-type": "application/json", "content-encoding": "gzip", "cache-control": "no-store"}}  # fmt: skip


def serve(port: int = 8787) -> None:
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    from urllib.parse import parse_qsl, urlsplit

    global PORTFOLIOS
    PORTFOLIOS = os.environ.get("TOOL_PORTFOLIOS", "on")  # only this machine can reach it

    class H(BaseHTTPRequestHandler):
        def _do(self):
            u = urlsplit(self.path)
            n = int(self.headers.get("content-length") or 0)
            t0 = time.time()
            code, text = dispatch(
                self.command, u.path, dict(parse_qsl(u.query)), self.rfile.read(n) if n else None, "local"
            )
            out = gzip.compress(text.encode(), 3)
            self.send_response(code)
            for k, v in (
                ("content-type", "application/json"),
                ("content-encoding", "gzip"),
                ("content-length", str(len(out))),
            ):
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(out)
            print(
                code,
                self.command,
                self.path[:80],
                f"{(time.time() - t0) * 1000:.0f} ms",
                len(out) // 1024,
                "KB",
                flush=True,
            )

        do_GET = do_POST = do_PUT = do_DELETE = _do

        def log_message(self, *a):
            pass

    data()
    print(f"http://127.0.0.1:{port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()


if __name__ == "__main__":
    serve()
