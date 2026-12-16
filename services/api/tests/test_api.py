"""API contract, parity with the ml/ pipeline, upload safety, problem+json and rate limit."""

import base64
import json
from pathlib import Path

import cv2
import numpy as np
import pandas as pd
import pytest
from conftest import png, synthetic_cell

from plasmolens import features, pipeline
from plasmolens.analysis import pipeline_hash
from plasmolens_api.main import create_app
from plasmolens_api.service import STEP_KEYS

ROOT = Path(__file__).resolve().parents[3]
MODELS = ROOT / "ml/outputs/models"
FEATURES_CSV = ROOT / "ml/outputs/features/features.csv"
RAW = ROOT / "ml/data/raw/cell_images"
PROBLEM = "application/problem+json"


def post(client, data: bytes, name: str = "cell.png", **params):
    return client.post("/api/v1/analyses", params=params,
                       files={"file": (name, data, "application/octet-stream")})


# ── meta endpoints ───────────────────────────────────────────────────────────────────
def test_health_reports_frozen_model(client):
    card = json.loads((MODELS / "model_card.json").read_text())
    h = client.get("/api/v1/health").json()
    assert h["status"] == "ok"
    assert h["model_sha256"] == card["sha256"]
    assert h["pipeline_hash"] == pipeline_hash()


def test_model_info_has_test_metrics_and_feature_table(client):
    m = client.get("/api/v1/model").json()
    assert m["test"]["accuracy"] == pytest.approx(0.9662, abs=1e-3)
    assert len(m["features"]) == 88 and all(f["meaning"] and f["why"] for f in m["features"])
    assert m["model"]["model"] == "Random Forest"


def test_openapi_file_is_up_to_date(client):
    committed = json.loads((ROOT / "services/api/openapi.json").read_text())
    assert committed == json.loads(json.dumps(client.app.openapi())), \
        "run: uv run python -m plasmolens_api.export_openapi"


# ── analysis ─────────────────────────────────────────────────────────────────────────
def test_synthetic_cell_full_response_matches_ml_pipeline(client):
    img = synthetic_cell(True)
    r = post(client, png(img))
    assert r.status_code == 200, r.text
    j = r.json()
    expected = features.extract(pipeline.run(img))
    assert j["features"].keys() == expected.keys()
    for k, v in expected.items():
        assert j["features"][k] == pytest.approx(v, rel=1e-9, abs=1e-12), k
    assert [s["key"] for s in j["steps"]] == STEP_KEYS  # every step image (RULES §5)
    for s in j["steps"] + [{"png_base64": j["overlay_png_base64"]}]:
        im = cv2.imdecode(np.frombuffer(base64.b64decode(s["png_base64"]), np.uint8),
                          cv2.IMREAD_UNCHANGED)
        assert im is not None and im.shape[:2] == img.shape[:2]
    assert j["decision"] in ("Parasitized", "Uninfected")
    assert j["decision"] == ("Parasitized" if j["probability_parasitized"] >= j["threshold"]
                             else "Uninfected")
    assert j["explanation"]["reason"]["code"]
    assert len(j["positions"]) == 6


def test_include_images_false_omits_images(client):
    j = post(client, png(synthetic_cell(False)), include_images="false").json()
    assert j["steps"] is None and j["overlay_png_base64"] is None


@pytest.mark.skipif(not RAW.exists(), reason="dataset not downloaded")
def test_parity_with_features_csv_on_training_cells(client):
    """Same bytes → same 88 features as features.csv and same probability as the model."""
    import joblib

    df = pd.read_csv(FEATURES_CSV)
    train = df[df["split"] == "train"]
    rows = pd.concat([train[train.label == c].sample(5, random_state=0) for c in (0, 1)])
    bundle = joblib.load(MODELS / "model.joblib")
    cols = bundle["features"]
    for _, row in rows.iterrows():
        j = post(client, (RAW / row["path"]).read_bytes()).json()
        for c in cols:
            assert j["features"][c] == pytest.approx(row[c], rel=1e-6, abs=1e-9), c
        p = bundle["model"].predict_proba(row[cols].to_numpy(float)[None])[0, 1]
        assert j["probability_parasitized"] == pytest.approx(p, abs=1e-12)


def test_jpeg_and_webp_are_accepted(client):
    img = synthetic_cell(True)
    for ext in (".jpg", ".webp"):
        data = cv2.imencode(ext, img)[1].tobytes()
        assert post(client, data, "c" + ext).status_code == 200, ext


def test_noise_photo_gets_quality_warnings(client):
    rng = np.random.default_rng(1)
    noise = rng.integers(0, 255, (400, 300, 3), dtype=np.uint8)
    j = post(client, png(noise)).json()
    codes = {m["code"] for m in j["quality"]}
    assert "no_black_background" in codes and not j["reliable"]


# ── upload safety + problem details (RFC 9457) ───────────────────────────────────────
def _problem(r, status, code):
    assert r.status_code == status, r.text
    assert r.headers["content-type"].startswith(PROBLEM)
    body = r.json()
    assert body["status"] == status and body["code"] == code
    assert {"type", "title", "detail", "instance"} <= body.keys()


@pytest.mark.parametrize(("data", "status", "code"), [
    (b"", 400, "empty-file"),
    (b"hello world, not an image", 415, "unsupported-media-type"),
    (b"<svg xmlns='http://www.w3.org/2000/svg'/>", 415, "unsupported-media-type"),
    (b"\xff\xd8\xff" + b"\xff" * 20, 422, "undecodable-image"),  # JPEG of fill bytes only
    (b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00", 415, "heic-not-supported"),
    # valid PNG signature + IHDR saying 64×64, then garbage
    (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00@\x00\x00\x00@" + b"\x00" * 64,
     422, "undecodable-image"),
])
def test_bad_uploads_are_rejected(client, data, status, code):
    _problem(post(client, data), status, code)


def test_missing_file_is_validation_problem(client):
    _problem(client.post("/api/v1/analyses"), 422, "validation-error")


def test_unknown_route_is_problem(client):
    _problem(client.get("/api/v1/nope"), 404, "not-found")


def test_oversized_file_is_413_problem(make_client):
    limit = 50_000
    c = make_client(max_upload_bytes=limit)
    just_above = b"\x89PNG\r\n\x1a\n" + b"\x00" * (limit + 1_000)
    assert limit < len(just_above) < limit + 64 * 1024
    _problem(post(c, just_above), 413, "file-too-large")  # read cap in the route
    way_above = b"\x89PNG\r\n\x1a\n" + b"\x00" * (limit + 200_000)
    r = post(c, way_above)  # body cap (Content-Length) before parsing
    _problem(r, 413, "file-too-large")
    assert r.headers["x-content-type-options"] == "nosniff"


def test_streamed_body_without_length_is_capped(make_client):
    c = make_client(max_upload_bytes=10_000)
    boundary = "xyz"
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.png\"\r\n"
            f"Content-Type: image/png\r\n\r\n").encode() + b"\x00" * 200_000 + \
        f"\r\n--{boundary}--\r\n".encode()

    def chunks():
        for i in range(0, len(body), 8192):
            yield body[i:i + 8192]

    r = c.post("/api/v1/analyses", content=chunks(),
               headers={"content-type": f"multipart/form-data; boundary={boundary}"})
    _problem(r, 413, "file-too-large")


def test_decoder_bomb_webp_is_413_not_500(client):
    big = np.zeros((2500, 2500, 3), np.uint8)
    for params in ([cv2.IMWRITE_WEBP_QUALITY, 101], [cv2.IMWRITE_WEBP_QUALITY, 50]):
        data = cv2.imencode(".webp", big, params)[1].tobytes()
        _problem(post(client, data, "bomb.webp"), 413, "image-too-large")


def test_padded_jpeg_bomb_is_413(client):
    data = cv2.imencode(".jpg", np.zeros((2500, 2500, 3), np.uint8))[1].tobytes()
    padded = data[:2] + b"\xff" * 5 + data[2:]  # fill bytes before the first marker
    _problem(post(client, padded, "bomb.jpg"), 413, "image-too-large")


def test_openapi_errors_use_problem_schema(client):
    spec = client.app.openapi()
    for path in spec["paths"].values():
        for op in path.values():
            for status, resp in op["responses"].items():
                if status[0] in "45":
                    assert resp["content"] == {"application/problem+json": {
                        "schema": {"$ref": "#/components/schemas/Problem"}}}, status
    model = spec["paths"]["/api/v1/model"]["get"]["responses"]["200"]
    assert model["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/ModelInfo"}


def test_huge_dimensions_rejected_from_header(make_client):
    c = make_client(max_side=256)
    tall = np.zeros((300, 20, 3), np.uint8)
    _problem(post(c, png(tall)), 413, "image-too-large")


def test_rate_limit_returns_429_with_retry_after(make_client):
    c = make_client(rate_limit_per_minute=2, batch_max_files=2)
    data = png(synthetic_cell(False))
    assert post(c, data, include_images="false").status_code == 200
    assert post(c, data, include_images="false").status_code == 200
    r = post(c, data, include_images="false")
    _problem(r, 429, "rate-limited")
    assert int(r.headers["retry-after"]) >= 1


def test_security_headers(client):
    r = client.get("/api/v1/health")
    assert r.headers["x-content-type-options"] == "nosniff"


def test_pool_mode_gives_same_result(make_client, client):
    data = png(synthetic_cell(True))
    a = post(client, data, include_images="false").json()
    b = post(make_client(inference_mode="pool", workers=1), data, include_images="false").json()
    assert a == b


def test_bad_inference_mode_fails_fast():
    from fastapi.testclient import TestClient

    from plasmolens_api.settings import Settings
    with pytest.raises(ValueError), TestClient(create_app(Settings(inference_mode="gpu"))):
        pass


SIMILAR = MODELS / "similar.npz"


@pytest.mark.skipif(not SIMILAR.exists(), reason="similar.npz not built")
def test_similar_training_cells_in_response(client):
    assert client.get("/api/v1/health").json()["similar_cells"] is True
    j = post(client, png(synthetic_cell(True))).json()
    sim = j["similar"]
    assert sim["k"] == len(sim["items"]) == 8 and sim["pool_size"] == 8000
    assert not sim["in_training_pool"]
    for it in sim["items"]:
        im = cv2.imdecode(np.frombuffer(base64.b64decode(it["thumbnail_jpeg_base64"]), np.uint8),
                          cv2.IMREAD_COLOR)
        assert im is not None and max(im.shape[:2]) <= 96
    lite = post(client, png(synthetic_cell(True)), include_images="false").json()["similar"]
    assert all(it["thumbnail_jpeg_base64"] is None for it in lite["items"])
    assert [i["filename"] for i in lite["items"]] == [i["filename"] for i in sim["items"]]


@pytest.mark.skipif(not (SIMILAR.exists() and RAW.exists()), reason="needs dataset + index")
def test_training_image_is_recognised_as_itself(client):
    from plasmolens.similar import SimilarIndex

    idx = SimilarIndex.load(SIMILAR)
    name = str(idx.filenames[0])
    label = "Parasitized" if idx.labels[0] == 1 else "Uninfected"
    sim = post(client, (RAW / label / name).read_bytes()).json()["similar"]
    assert sim["in_training_pool"]
    first = sim["items"][0]
    assert first["same_image"] and first["filename"] == name and first["proximity"] == 1.0


def test_analysis_report_has_similar_page(client):
    one = [("file", ("cell.png", png(synthetic_cell(True)), "image/png"))]
    pdf = client.post("/api/v1/analyses/report", files=one).content
    pages = pdf.count(b"/Type /Page\n") + pdf.count(b"/Type /Page ") + pdf.count(b"/Type /Page>")
    assert pages >= (3 if SIMILAR.exists() else 2)
