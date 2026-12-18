"""The failure gallery picks a few saved test failures; it never runs the model (R7)."""

import importlib.util
from pathlib import Path

import pandas as pd
import pytest

_spec = importlib.util.spec_from_file_location(
    "build_failures", Path(__file__).resolve().parents[1] / "scripts" / "build_failures.py"
)
assert _spec is not None and _spec.loader is not None
bf = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(bf)


def _fa() -> pd.DataFrame:
    rows = []
    for i, cat in enumerate(bf.TYPES):
        for j in range(3):
            rows.append({"filename": f"c{i}_{j}.png", "patient_id": f"P{j % 2}", "category": cat})
    rows.append({"filename": "solo.png", "patient_id": "P9", "category": next(iter(bf.TYPES))})
    return pd.DataFrame(rows)


def test_pick_two_per_type_from_different_patients():
    picked = bf.pick(_fa())
    assert set(picked["category"]) == set(bf.TYPES)
    assert picked.groupby("category").size().le(bf.PER_TYPE).all()
    assert not picked.duplicated(["category", "patient_id"]).any()
    assert picked.equals(bf.pick(_fa()))  # reproducible


def test_pick_rejects_unknown_failure_type():
    df = _fa()
    df.loc[0, "category"] = "something new"
    with pytest.raises(ValueError):
        bf.pick(df)


def test_misleading_parser():
    s = "hist_lab_a_5=0 (true 0.0048, pred 0); spot_dL=-9.5 (true -16.7, pred 1e-05)"
    out = bf.misleading(s)
    assert [m["feature"] for m in out] == ["hist_lab_a_5", "spot_dL"]
    assert out[1] == {"feature": "spot_dL", "value": -9.5, "median_true": -16.7, "median_pred": 1e-05}
    assert bf.misleading(float("nan")) == []
    with pytest.raises(ValueError):
        bf.misleading("not parseable")


def test_script_never_loads_the_model():
    src = (Path(__file__).resolve().parents[1] / "scripts" / "build_failures.py").read_text()
    assert "joblib" not in src and "model.joblib" not in src and ".predict" not in src


def test_real_failure_categories_all_have_codes():
    csv = Path(__file__).resolve().parents[1] / "outputs/results/failure_analysis.csv"
    if not csv.exists():
        pytest.skip("failure analysis not generated")
    assert set(pd.read_csv(csv)["category"]) <= set(bf.TYPES)
