"""Only synthetic uploads, including a nonsquare frame with partial edge tiles."""

import base64

import cv2
import numpy as np
import pytest
from conftest import png, synthetic_cell


def send(client, image, **params):
    return client.post("/api/v1/optics", params=params, files={"file": ("cell.png", png(image))})


@pytest.mark.parametrize("reference", ["mean", "blur"])
def test_grid(make_client, reference):
    client = make_client()
    image = synthetic_cell()[:117, :111]
    analyzer = client.app.state.service.analyzer
    a = analyzer.analyse(image)
    result = send(client, image, mode="heatmap", reference=reference).json()
    assert result["probability"] == a.probability
    assert result["width"] == 111 and result["height"] == 117
    assert len(result["deltas"]) == 16
    assert result["preview"] is None
    changed = image.copy()
    tile = np.s_[29:58, 55:83]
    changed[tile] = (
        cv2.blur(image, (27, 29))[tile]
        if reference == "blur"
        else np.rint(image[a.result.eroded_mask].mean(axis=0))
    )
    assert result["deltas"][6] == pytest.approx(
        a.probability - analyzer.analyse(changed).probability
    )


def test_microscope(make_client):
    client = make_client()
    image = synthetic_cell()
    result = send(client, image, mode="microscope", layer="red", defocus=2, light=-1).json()
    assert result["deltas"] == []
    assert result["probability"] == client.app.state.service.analyzer.analyse(image).probability
    preview = cv2.imdecode(np.frombuffer(base64.b64decode(result["preview"]), np.uint8), 0)
    expected = cv2.convertScaleAbs(cv2.GaussianBlur(image[..., 2], (0, 0), 1.8), alpha=0.8)
    np.testing.assert_array_equal(preview, expected)


def test_bounds(make_client):
    client = make_client(rate_limit_per_minute=10, batch_max_files=10)
    img = synthetic_cell()
    for params in ({"grid": 6}, {"light": 3}, {"defocus": -1}, {"layer": "other"}):
        assert send(client, img, mode="heatmap", **params).status_code == 422
    assert send(client, img, mode="heatmap", grid=3).status_code == 200
    assert send(client, img, mode="microscope").status_code == 429
