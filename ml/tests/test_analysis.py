"""plasmolens.analysis / reference: the single entry point used by the API and apps."""

from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from plasmolens import analysis, features, pipeline
from plasmolens.reference import KEY_FEATURES, Reference, _percentile

MODELS = Path(__file__).resolve().parents[2] / "ml/outputs/models"
needs_model = pytest.mark.skipif(not (MODELS / "model.joblib").exists(), reason="no model")


def _cell(with_parasite: bool):
    from test_pipeline import _cell as c
    return c(with_parasite)


def test_percentile_from_quantiles():
    q = np.linspace(0, 100, 101)
    assert _percentile(q, 50.0) == pytest.approx(50, abs=1)
    assert _percentile(q, -5) == 0 and _percentile(q, 500) == 100
    assert _percentile(np.zeros(101), 0.0) == pytest.approx(50, abs=1)  # ties → middle


def test_pipeline_hash_changes_with_config():
    a = analysis.pipeline_hash()
    b = analysis.pipeline_hash(pipeline.PipelineConfig(k_dark=9))
    assert a != b and len(a) == 16


def test_reference_build_refuses_test_rows():
    df = pd.DataFrame({"a": [1.0, 2, 3, 4], "label": [0, 1, 0, 1],
                       "split": ["train", "train", "test", "train"], "cv_fold": [0, 1, 2, 3]})
    with pytest.raises(AssertionError):
        Reference.build(df, ["a"], "x", pd.DataFrame(), {})


@needs_model
def test_analyzer_end_to_end_on_synthetic_cells():
    an = analysis.Analyzer.load(MODELS)
    for parasite in (True, False):
        img = _cell(parasite)
        a = an.analyse(img)
        assert a.features == features.extract(pipeline.run(img))
        assert 0 <= a.probability <= 1
        assert a.decision == analysis.NAMES[int(a.probability >= a.threshold)]
        assert a.overlay.shape == img.shape
        assert [p["feature"] for p in a.positions] == KEY_FEATURES
        assert a.explanation["decision"] == a.decision


@needs_model
def test_quality_flags_noise():
    an = analysis.Analyzer.load(MODELS)
    noise = np.random.default_rng(0).integers(0, 255, (300, 300, 3), dtype=np.uint8)
    codes = {m.code for m in an.analyse(noise).quality}
    assert {"no_black_background", "out_of_distribution"} <= codes


@needs_model
def test_tampered_model_is_refused(tmp_path):
    import shutil
    for f in ("model.joblib", "model_card.json", "reference.json"):
        shutil.copy(MODELS / f, tmp_path / f)
    with open(tmp_path / "model.joblib", "ab") as fh:
        fh.write(b"x")
    with pytest.raises(RuntimeError):
        analysis.Analyzer.load(tmp_path)
