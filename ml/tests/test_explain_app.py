"""Local explainability app (relval.explain.app): JSON cleaning and page wiring. No licensed data."""

from __future__ import annotations

import json
import math

import numpy as np
import pandas as pd
import pytest

pytest.importorskip("fastapi")  # the app lives in ml but needs the backend's dependencies
from fastapi.testclient import TestClient  # noqa: E402

from relval.explain.app import HERE, clean, create_app  # noqa: E402


def test_clean_makes_everything_json_safe():
    out = clean(
        {
            "a": np.float32(1.5),
            "b": float("nan"),
            "c": [np.int64(3), math.inf],
            "d": pd.Timestamp("2019-12-31"),
        }
    )
    assert out == {"a": 1.5, "b": None, "c": [3, None], "d": "2019-12"}
    json.dumps(out, allow_nan=False)


def test_pages_are_served_without_data():
    client = TestClient(create_app())
    shell = client.get("/")
    assert shell.status_code == 200 and "Empresa y mes" in shell.text and "Grupos" in shell.text
    assert "Explicabilidad por empresa" in client.get("/empresa").text
    assert (
        client.get("/api/explain", params={"id": "X", "date": "2019-12", "target": "nope"}).status_code == 400
    )
    assert (
        client.get("/api/counterfactual", params={"id": "X", "date": "2019-12", "target": "nope"}).status_code
        == 400
    )


def test_templates_exist():
    assert {p.name for p in HERE.glob("*.html")} >= {
        "app_shell.html",
        "firm_app.html",
        "groups_dashboard.html",
    }
