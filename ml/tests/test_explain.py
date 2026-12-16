"""Failure-analysis helpers (plasmolens.explain): R7 guard, direction of misleading features."""

import numpy as np
import pandas as pd
import pytest
from sklearn.tree import DecisionTreeClassifier

from plasmolens import explain as E

COLS = ["n_spots", "spot_area_ratio", "spot_dL", "spot_border_fraction", "darkest_value",
        "cell_solidity", "hist_lab_a_5"]


def _train(n: int = 200) -> pd.DataFrame:
    rng = np.random.default_rng(0)
    y = np.repeat([0, 1], n // 2)
    df = pd.DataFrame({
        "n_spots": np.where(y == 1, rng.integers(1, 4, n), 0),
        "spot_area_ratio": np.where(y == 1, rng.uniform(0.02, 0.05, n), 0.0),
        "spot_dL": np.where(y == 1, rng.uniform(10, 20, n), 0.0),
        "spot_border_fraction": np.where(y == 1, rng.uniform(0, 0.1, n), 0.0),
        "darkest_value": np.where(y == 1, rng.uniform(50, 80, n), rng.uniform(140, 160, n)),
        "cell_solidity": rng.uniform(0.95, 0.99, n),
        "hist_lab_a_5": np.where(y == 1, rng.uniform(0.004, 0.01, n), 0.0),
    })
    df["label"], df["split"], df["cv_fold"] = y, "train", np.tile(np.arange(5), n // 5)
    return df


def test_reference_refuses_test_rows():
    df = _train()
    df.loc[0, "split"] = "test"
    with pytest.raises(AssertionError):
        E.ClassReference.from_training(df, COLS)


def test_missed_parasite_without_spots_is_explained():
    ref = E.ClassReference.from_training(_train(), COLS)
    imp = pd.Series(1.0, index=COLS)
    cell = pd.Series({"label": 1, "n_spots": 0, "spot_area_ratio": 0.0, "spot_dL": 0.0,
                      "spot_border_fraction": 0.0, "darkest_value": 150.0, "cell_solidity": 0.97,
                      "hist_lab_a_5": 0.0})
    ex = E.explain(cell, 0.02, ref, imp)
    assert ex.category == "missed parasite: no purple spot found"
    assert ex.label_recheck  # 98% sure and wrong → flag for expert re-check
    assert len(ex.misleading) == 4 and "n_spots" in {m["feature"] for m in ex.misleading}
    assert all(m["position"] > 0.5 for m in ex.misleading)  # all look like the predicted class


def test_edge_spot_false_alarm():
    ref = E.ClassReference.from_training(_train(), COLS)
    cell = pd.Series({"label": 0, "n_spots": 1, "spot_area_ratio": 0.03, "spot_dL": 15.0,
                      "spot_border_fraction": 0.6, "darkest_value": 70.0, "cell_solidity": 0.97,
                      "hist_lab_a_5": 0.006})
    ex = E.explain(cell, 0.7, ref, pd.Series(1.0, index=COLS))
    assert ex.category == "false spot: on the cell edge"
    assert not ex.label_recheck


def test_explain_rejects_correct_predictions():
    ref = E.ClassReference.from_training(_train(), COLS)
    cell = pd.Series({c: 0.0 for c in COLS} | {"label": 1, "cell_solidity": 0.97})
    with pytest.raises(AssertionError):
        E.explain(cell, 0.9, ref, pd.Series(1.0, index=COLS))


def test_importances_are_finite_and_spot_family_matters():
    df = _train()
    model = DecisionTreeClassifier(max_depth=2, random_state=0)
    per_f, per_g = E.grouped_permutation_importance(
        model, df[COLS], df["label"].to_numpy(), df["cv_fold"].to_numpy(), n_repeats=2)
    assert set(per_f["feature"]) == set(COLS) and np.isfinite(per_f["importance"]).all()
    drop = E.drop_family_importance(model, df[COLS], df["label"].to_numpy(), df["cv_fold"].to_numpy())
    assert drop["drop"].iloc[0] == 0.0 and len(drop) == 1 + per_g.shape[0]


def test_clear_spot_outweighed_is_not_called_faint():
    ref = E.ClassReference.from_training(_train(), COLS)
    cell = pd.Series({"label": 1, "n_spots": 2, "spot_area_ratio": 0.06, "spot_dL": 25.0,
                      "spot_border_fraction": 0.0, "darkest_value": 60.0, "cell_solidity": 0.97,
                      "hist_lab_a_5": 0.0})
    ex = E.explain(cell, 0.3, ref, pd.Series(1.0, index=COLS))
    assert ex.category == "missed parasite: clear spot outweighed by other features"
