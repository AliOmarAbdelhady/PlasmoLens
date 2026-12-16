"""Exercise comparison assets when installed, plus missing-asset and file handling."""

import json
from pathlib import Path

import pytest
from conftest import png, synthetic_cell

from plasmolens.similar import fingerprint
from plasmolens_api.compare import closest, opinion
from plasmolens_api.problems import Problem
from plasmolens_api.settings import Settings

assets = pytest.mark.skipif(
    not (Settings().models_dir / "teaching.json").is_file(),
    reason="Build optional teaching assets with services/api/scripts/build_teaching.py",
)


@assets
def test_teaching(client):
    manifest = Path(__file__).resolve().parents[3] / "apps/web/public/demo/manifest.json"
    cases = client.get("/api/v1/teaching").json()["items"]
    assert len(cases) == 20
    if manifest.exists():
        demo = json.loads(manifest.read_text())
        assert demo["split"] == "train"
        assert [(i["file"], i["label"]) for i in cases] == [
            (i["file"], i["label"]) for i in demo["items"]
        ]
    for case in cases:
        assert 1 <= case["fold"] <= 5
        assert (case["probability_parasitized"] >= 0.5) == (case["decision"] == "Parasitized")
        assert case["n_spots"] >= 0 and 0 <= case["spot_area_ratio"] <= 1


@assets
@pytest.mark.parametrize("spots", [True, False])
def test_comparisons(client, spots):
    an = client.app.state.service.analyzer
    img = synthetic_cell(spots)
    analysis = an.analyse(img)
    files = {"file": ("cell.png", png(img), "image/png")}
    second = client.post("/api/v1/comparison?tool=opinion", files=files).json()
    assert second["decision"] == analysis.decision
    assert second["probability_parasitized"] == pytest.approx(analysis.probability)
    assert 0 <= second["svm_probability"] <= 1 and second["match"] is None
    result = client.post("/api/v1/comparison?tool=compare", files=files).json()
    match = result["match"]
    assert match["label"] != analysis.decision and result["svm_probability"] is None
    x = an.vector(analysis.features)
    pool = an.similar
    mask = (pool.labels == int(match["label"] == "Parasitized")) & (
        pool.hashes != fingerprint(x[0])
    )
    assert match["proximity"] == (pool.leaves[mask] == an.model.apply(x)[0]).mean(axis=1).max()
    for key, delta in match["differences"].items():
        assert match["measurements"][key] - analysis.features[key] == pytest.approx(delta)


def test_unavailable(client, tmp_path):
    an = client.app.state.service.analyzer
    analysis = an.analyse(synthetic_cell())
    for fn in (opinion, closest):
        with pytest.raises(Problem) as exc:
            fn(tmp_path, an, analysis)
        assert exc.value.status == 503
    res = client.post("/api/v1/comparison?tool=compare", files={"file": ("x", b"invalid")})
    assert res.status_code == 415


@assets
def test_pool_comparison(make_client):
    client = make_client(inference_mode="pool", workers=1)
    files = {"file": ("cell.png", png(synthetic_cell()), "image/png")}
    response = client.post("/api/v1/comparison?tool=opinion", files=files)
    assert response.status_code == 200
    assert 0 <= response.json()["svm_probability"] <= 1
