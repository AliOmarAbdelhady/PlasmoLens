"""Synthetic-only checks against the frozen pipeline."""

import base64

import cv2
import numpy as np
import pytest
from conftest import png, synthetic_cell


def inspect_cell(client, tool, img):
    response = client.post(
        "/api/v1/inspections",
        params={"tool": tool},
        files={"file": ("cell.png", png(img), "image/png")},
    )
    assert response.status_code == 200
    return response.json()


def test_tree_paths(client):
    img = synthetic_cell()
    an = client.app.state.service.analyzer
    a = an.analyse(img)
    result = inspect_cell(client, "trees", img)
    assert result["probability"] == pytest.approx(a.probability)
    trees = result["trees"]
    assert len(trees) == 300
    assert np.mean([tree["probability"] for tree in trees]) == pytest.approx(a.probability)
    for tree, estimator in zip(trees, an.model.estimators_, strict=True):
        node = 0
        for step in tree["path"]:
            assert step["value"] == np.float32(a.features[step["feature"]])
            assert step["left"] == (step["value"] <= step["threshold"])
            t = estimator.tree_
            node = int((t.children_left if step["left"] else t.children_right)[node])
        assert node == estimator.apply(an.vector(a.features))[0]


def test_spots(client):
    result = inspect_cell(client, "evidence", synthetic_cell())
    (spot,) = result["spots"]
    assert spot["x"] <= 70 < spot["x"] + spot["width"]
    assert spot["y"] <= 50 < spot["y"] + spot["height"]
    assert 0 < spot["fraction"] < 1
    assert not inspect_cell(client, "evidence", synthetic_cell(False))["spots"]


def test_stress(client):
    img = synthetic_cell()
    an = client.app.state.service.analyzer
    stress = inspect_cell(client, "stress", img)
    assert len(stress["simulations"]) == 4
    for run in stress["simulations"]:
        data = np.frombuffer(base64.b64decode(run["preview"]), np.uint8)
        changed = cv2.imdecode(data, cv2.IMREAD_COLOR)
        assert not np.array_equal(changed, img)
        assert run["probability"] == pytest.approx(an.analyse(changed).probability)


def test_audit(client):
    result = inspect_cell(client, "audit", np.zeros_like(synthetic_cell()))
    assert result["audit"]["review"]
    assert result["audit"]["limit"] > 0
    assert len(result["simulations"]) == 4


def test_strength_and_limits(client):
    file = {"file": ("cell.png", png(synthetic_cell()), "image/png")}
    url = "/api/v1/inspections?tool=stress&level="
    light = client.post(url + "1", files=file).json()["simulations"]
    strong = client.post(url + "3", files=file).json()["simulations"]
    assert all(a["preview"] != b["preview"] for a, b in zip(light, strong, strict=True))
    assert client.post(url + "4", files=file).status_code == 422


def test_inspection_pool(make_client):
    client = make_client(inference_mode="pool", workers=1)
    result = inspect_cell(client, "evidence", synthetic_cell())
    assert result["spots"][0]["contrast"] < 0
    assert 0 < result["spots"][0]["circularity"] <= 1
