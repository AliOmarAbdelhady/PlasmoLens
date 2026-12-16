"""plasmolens.similar: Random Forest proximity search over a TRAINING-only pool."""

from pathlib import Path

import cv2
import numpy as np
import pandas as pd
import pytest
from sklearn.ensemble import RandomForestClassifier

from plasmolens.similar import SimilarIndex, fingerprint

ROOT = Path(__file__).resolve().parents[2]
INDEX = ROOT / "ml/outputs/models/similar.npz"


def _toy(n: int = 60):
    rng = np.random.default_rng(0)
    X = rng.normal(size=(n, 5))
    y = (X[:, 0] > 0).astype(int)
    model = RandomForestClassifier(n_estimators=20, random_state=0).fit(X, y)
    thumb = cv2.imencode(".jpg", np.full((8, 8, 3), 128, np.uint8))[1].tobytes()
    idx = SimilarIndex.build(model, X, y, [f"f{i}.png" for i in range(n)],
                             [f"P{i % 4}" for i in range(n)], X[:, :2], [thumb] * n, "sha")
    return model, X, idx


def test_query_ranks_by_proximity_and_limits_patients():
    model, X, idx = _toy()
    res = idx.query(model, X[3], k=6, max_per_patient=2)
    items = res["items"]
    assert items[0]["index"] == 3 and items[0]["proximity"] == 1.0 and items[0]["same_image"]
    assert res["in_training_pool"]
    prox = [it["proximity"] for it in items]
    assert prox == sorted(prox, reverse=True)
    pats = [it["patient_id"] for it in items]
    assert max(pats.count(p) for p in set(pats)) <= 2
    assert res["n_parasitized"] == sum(it["label"] == "Parasitized" for it in items)


def test_same_image_wins_ties_and_survives_patient_cap():
    """Several pool cells of one patient can share every leaf with the query (proximity 1.0);
    the uploaded image itself must still come first even when it has the highest index."""
    model, X, idx = _toy()
    n = len(idx)
    q = n - 1
    idx.leaves[:] = idx.leaves[q]  # every pool cell ties at proximity 1.0
    idx.patients[:] = "P0"  # and all belong to one patient
    res = idx.query(model, X[q], k=8, max_per_patient=2)
    assert res["in_training_pool"]
    assert res["items"][0]["index"] == q and res["items"][0]["same_image"]
    assert len(res["items"]) == 2


def test_new_point_is_not_same_image():
    model, X, idx = _toy()
    res = idx.query(model, X[3] + 1e-9, k=3)
    assert not res["in_training_pool"] and not any(it["same_image"] for it in res["items"])


def test_save_load_roundtrip_without_pickle(tmp_path):
    model, X, idx = _toy()
    idx.save(tmp_path / "s.npz")
    back = SimilarIndex.load(tmp_path / "s.npz")
    assert back.model_sha256 == "sha" and len(back) == len(idx)
    assert np.array_equal(back.leaves, idx.leaves) and np.array_equal(back.hashes, idx.hashes)
    assert back.thumbnail(5) == idx.thumbnail(5)
    assert back.thumbnail_rgb(0).shape == (8, 8, 3)
    assert back.query(model, X[7], k=4) == idx.query(model, X[7], k=4)


def test_fingerprint_is_exact():
    x = np.array([1.0, 2.0, 3.0])
    assert fingerprint(x) == fingerprint(x.copy())
    assert fingerprint(x) != fingerprint(x + np.array([0, 0, 1e-12]))


@pytest.mark.skipif(not INDEX.exists(), reason="similar.npz not built")
def test_real_pool_is_training_only():
    """RULES R7: no test cell (or test patient) may appear in the similar-cells pool."""
    idx = SimilarIndex.load(INDEX)
    split = pd.read_csv(ROOT / "ml/outputs/split.csv")
    test = split[split["split"] == "test"]
    assert not set(idx.filenames.tolist()) & set(test["filename"])
    assert not set(idx.patients.tolist()) & set(test["patient_id"].astype(str))
    assert len(idx) == 8000 and set(np.unique(idx.labels)) == {0, 1}
