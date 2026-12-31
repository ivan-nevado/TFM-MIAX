"""Deploy the analyst tool (infra/tool.yaml): API, site and configuration.

    python scripts/deploy_tool.py            needs AWS_PROFILE and AWS_DEFAULT_REGION, and `vite build`
    python scripts/deploy_tool.py invite someone@example.com

The Lambda package is the Linux wheels of WHEELS, backend/tool and the modules of the v3 portfolio engine,
joined without unpacking anything. The data are not deployed here: `relval.serving.export`,
`relval.serving.assemble` and `relval.serving.portfolios` write them. PORTFOLIOS (`off`, `group`, `on`: who may use the
portfolio simulator) and SEC_CONTACT keep the value of the last deployment unless they are given."""

from __future__ import annotations

import hashlib
import io
import json
import mimetypes
import os
import sys
import urllib.request
import zipfile
from pathlib import Path

import boto3

ROOT = Path(__file__).resolve().parents[1]
STACK = os.environ.get("TOOL_STACK", "relval-tool")
BUCKET = os.environ.get("ARTIFACTS_BUCKET", "relval-dev-artifacts-364694604800")
WHEELS = {"numpy": "2.1.3", "pandas": "2.2.3", "python-dateutil": "2.9.0.post0", "six": "1.17.0", "pytz": "2024.2", "tzdata": "2024.2"}  # fmt: skip
# the engine of the study runs in the Lambda as it is; these are the modules it imports
ENGINE = ("__init__", "portfolios_v3/__init__", "portfolios_v3/data", "portfolios_v3/engine", "portfolios_v3/interactive",
          "evaluation/__init__", "evaluation/portfolios", "targets/__init__", "targets/multiples")  # fmt: skip

cf, s3 = boto3.client("cloudformation"), boto3.client("s3")


def outputs() -> dict:
    return {
        o["OutputKey"]: o["OutputValue"] for o in cf.describe_stacks(StackName=STACK)["Stacks"][0]["Outputs"]
    }


def kept(name: str, env: str, default: str) -> str:
    """The value asked for now, or the one already deployed: another person's deployment must not undo it."""
    if env in os.environ:
        return os.environ[env]
    try:
        old = cf.describe_stacks(StackName=STACK)["Stacks"][0]["Parameters"]
    except cf.exceptions.ClientError:
        return default
    return next((p["ParameterValue"] for p in old if p["ParameterKey"] == name), default)


def sources() -> dict[str, Path]:
    """Our own files, by their path in the package."""
    src = ROOT / "ml" / "src" / "relval"
    out = {f"tool/{p.name}": p for p in sorted((ROOT / "backend" / "tool").glob("*.py"))}
    return out | {f"relval/{m}.py": src / f"{m}.py" for m in ENGINE}


def wheel(name: str, version: str) -> bytes:
    index = json.load(urllib.request.urlopen(f"https://pypi.org/pypi/{name}/{version}/json"))
    fits = lambda f: f.endswith("none-any.whl") or ("cp312-cp312-manylinux" in f and "x86_64" in f)  # noqa: E731
    found = next(u for u in index["urls"] if fits(u["filename"]))
    raw = urllib.request.urlopen(found["url"]).read()
    if hashlib.sha256(raw).hexdigest() != found["digests"]["sha256"]:
        raise SystemExit(f"the wheel of {name} does not match its published hash")
    return raw


def package() -> str:
    """Upload the Lambda zip if this exact content is not there yet; returns its key."""
    code = sources()
    seal = json.dumps(WHEELS).encode() + b"".join(n.encode() + p.read_bytes() for n, p in code.items())
    key = f"code/tool-{hashlib.sha256(seal).hexdigest()[:16]}.zip"
    if s3.list_objects_v2(Bucket=BUCKET, Prefix=key).get("KeyCount"):
        return key
    out = build(code)
    s3.put_object(Bucket=BUCKET, Key=key, Body=out)
    print("package", key, round(len(out) / 1e6, 1), "MB")
    return key


def build(code: dict[str, Path]) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as dst:
        for name, version in WHEELS.items():
            with zipfile.ZipFile(io.BytesIO(wheel(name, version))) as src:
                for item in src.infolist():
                    if "/tests/" not in item.filename:
                        dst.writestr(item, src.read(item))
        for name, p in code.items():
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.external_attr = 0o644 << 16
            dst.writestr(info, p.read_bytes())
    return out.getvalue()


def stack(params: dict) -> dict:
    args = {"StackName": STACK, "TemplateBody": (ROOT / "infra" / "tool.yaml").read_text(encoding="utf-8"), "Capabilities": ["CAPABILITY_IAM"],
            "Parameters": [{"ParameterKey": k, "ParameterValue": v} for k, v in params.items()], "Tags": [{"Key": "Project", "Value": "relval"}]}  # fmt: skip
    try:
        cf.describe_stacks(StackName=STACK)
    except cf.exceptions.ClientError:
        cf.create_stack(**args)
        cf.get_waiter("stack_create_complete").wait(StackName=STACK)
        return outputs()
    try:
        cf.update_stack(**args)
        cf.get_waiter("stack_update_complete").wait(StackName=STACK)
    except cf.exceptions.ClientError as exc:
        if "No updates" not in str(exc):
            raise
    return outputs()


def site(out: dict) -> None:
    dist = ROOT / "frontend" / "dist"
    files = {p.relative_to(dist).as_posix(): p.read_bytes() for p in dist.rglob("*") if p.is_file()}
    if "index.html" not in files:
        raise SystemExit("frontend/dist is missing: run the build first")
    region = boto3.session.Session().region_name
    files["config.json"] = json.dumps({"region": region, "clientId": out["ClientId"]}).encode()
    for name, body in sorted(
        files.items(), key=lambda f: f[0] == "index.html"
    ):  # the page last, once its files exist
        kind = mimetypes.guess_type(name)[0] or "application/octet-stream"
        kind = {".js": "text/javascript", ".svg": "image/svg+xml", ".css": "text/css"}.get(
            Path(name).suffix, kind
        )
        cache = "public,max-age=31536000,immutable" if name.startswith("assets/") else "no-cache"
        s3.put_object(Bucket=out["SiteBucket"], Key=name, Body=body, ContentType=kind, CacheControl=cache)
    boto3.client("cloudfront").create_invalidation(
        DistributionId=out["DistributionId"], InvalidationBatch={"Paths": {"Quantity": 1, "Items": ["/*"]}, "CallerReference": hashlib.sha256(os.urandom(16)).hexdigest()}
    )  # fmt: skip


def main() -> None:
    if sys.argv[1:2] == ["invite"]:
        boto3.client("cognito-idp").admin_create_user(
            UserPoolId=outputs()["UserPoolId"], Username=sys.argv[2].lower(), DesiredDeliveryMediums=["EMAIL"],
            UserAttributes=[{"Name": "email", "Value": sys.argv[2].lower()}, {"Name": "email_verified", "Value": "true"}])  # fmt: skip
        print("invited", sys.argv[2])
        return
    params = {
        "ArtifactsBucket": BUCKET,
        "CodeKey": package(),
        "SecContact": kept("SecContact", "SEC_CONTACT", ""),
        "Portfolios": kept("Portfolios", "PORTFOLIOS", "off"),
    }
    try:
        params["SiteUrl"] = outputs()["Url"]
        out = stack(params)
    except cf.exceptions.ClientError:  # first time: the address is known only after creating it
        out = stack(params)
        out = stack({**params, "SiteUrl": out["Url"]})
    site(out)
    boto3.client("lambda").invoke(FunctionName=out["Function"], Payload=b'{"warm":true}')
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
