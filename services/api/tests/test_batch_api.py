"""Batch analysis, exports (CSV / JSON / PDF), per-analysis PDF and share card."""

import csv
import io
import json

import cv2
import numpy as np
from conftest import png, synthetic_cell

from plasmolens_api.service import run_batch  # noqa: F401  (import check)

PROBLEM = "application/problem+json"


def _files(n_par: int = 2, n_uninf: int = 3, bad: bool = True):
    f = [("files", (f"p{i}.png", png(synthetic_cell(True)), "image/png")) for i in range(n_par)]
    f += [("files", (f"u{i}.png", png(synthetic_cell(False)), "image/png"))
          for i in range(n_uninf)]
    if bad:
        f.append(("files", ("notes.txt", b"hello", "text/plain")))
    return f


def test_batch_summary_and_per_file_errors(client):
    r = client.post("/api/v1/batches", files=_files())
    assert r.status_code == 200, r.text
    j = r.json()
    assert len(j["items"]) == 6
    bad = j["items"][-1]
    assert not bad["ok"] and bad["error"]["code"] == "unsupported-media-type"
    ok = [it for it in j["items"] if it["ok"]]
    s = j["summary"]
    assert s["n_cells"] == 5
    assert s["n_parasitized"] == sum(it["result"]["decision"] == "Parasitized" for it in ok)
    assert s["parasitemia_pct"] == round(100 * s["n_parasitized"] / 5, 2)
    lo, hi = s["parasitemia_ci95_pct"]
    assert lo <= s["parasitemia_pct"] <= hi
    assert ok[0]["result"]["steps"] is None  # images off by default for batches


def test_batch_file_count_limit(make_client):
    c = make_client(batch_max_files=3)
    r = c.post("/api/v1/batches", files=_files(2, 2, False))
    assert r.status_code == 422 and r.json()["code"] == "too-many-files"
    assert r.headers["content-type"].startswith(PROBLEM)


def test_batch_costs_one_rate_unit_per_file(make_client):
    c = make_client(rate_limit_per_minute=5, batch_max_files=5)
    assert c.post("/api/v1/batches", files=_files(2, 2, False)).status_code == 200
    r = c.post("/api/v1/batches", files=_files(1, 1, False))
    assert r.status_code == 429


def test_csv_export(client):
    r = client.post("/api/v1/exports", params={"format": "csv"}, files=_files())
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/csv")
    assert r.headers["content-disposition"].startswith("attachment; filename=\"plasmolens-")
    rows = list(csv.DictReader(io.StringIO(r.content.decode("utf-8-sig"))))
    assert len(rows) == 6 and rows[-1]["status"] == "error"
    assert "n_spots" in rows[0] and rows[0]["decision"] in ("Parasitized", "Uninfected")


def test_json_export_matches_batch(client):
    files = _files()
    a = client.post("/api/v1/batches", files=files).json()
    r = client.post("/api/v1/exports", params={"format": "json"}, files=files)
    assert r.headers["content-type"].startswith("application/json")
    assert json.loads(r.content) == a


def test_pdf_exports(client):
    r = client.post("/api/v1/exports", params={"format": "pdf"}, files=_files())
    assert r.status_code == 200 and r.content.startswith(b"%PDF")
    one = [("file", ("cell.png", png(synthetic_cell(True)), "image/png"))]
    r = client.post("/api/v1/analyses/report", files=one)
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf"
    assert r.content.startswith(b"%PDF")


def test_share_card(client):
    one = [("file", ("cell.png", png(synthetic_cell(True)), "image/png"))]
    r = client.post("/api/v1/analyses/share-card", files=one)
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    im = cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)
    assert im.shape[:2] == (630, 1200)


def test_bad_single_export_is_problem(client):
    r = client.post("/api/v1/analyses/report", files=[("file", ("x.txt", b"hi", "text/plain"))])
    assert r.status_code == 415 and r.headers["content-type"].startswith(PROBLEM)


def test_batch_body_limit_is_separate(make_client):
    c = make_client(max_upload_bytes=10_000, batch_max_bytes=40_000)
    big = b"\x89PNG\r\n\x1a\n" + b"\x00" * 200_000
    r = c.post("/api/v1/batches", files=[("files", ("a.png", big, "image/png"))])
    assert r.status_code == 413 and r.json()["code"] == "file-too-large"


def test_settings_refuse_batches_larger_than_rate_budget():
    import pytest

    from plasmolens_api.settings import Settings

    with pytest.raises(ValueError):
        Settings(batch_max_files=100, rate_limit_per_minute=60)
    d = Settings()
    assert d.batch_max_files <= d.rate_limit_per_minute


def test_default_settings_accept_a_full_batch(client):
    n = client.app.state.settings.batch_max_files
    files = [("files", (f"u{i}.png", png(synthetic_cell(False)), "image/png")) for i in range(n)]
    r = client.post("/api/v1/batches", files=files)
    assert r.status_code == 200 and r.json()["summary"]["n_cells"] == n
