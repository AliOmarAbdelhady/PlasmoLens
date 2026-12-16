"""plasmolens.batch (parasitemia summary) and plasmolens.export (PDF / PNG / CSV)."""

import csv
import io
from pathlib import Path

import numpy as np
import pytest

from plasmolens import batch, export

MODELS = Path(__file__).resolve().parents[2] / "ml/outputs/models"
needs_model = pytest.mark.skipif(not (MODELS / "model.joblib").exists(), reason="no model")


def test_wilson_known_values():
    # Brown, Cai & DasGupta (2001): Wilson interval for 0/n is (0, z²/(n+z²)), not (0, 0)
    lo, hi = batch.wilson(0, 20)
    assert lo == 0 and hi == pytest.approx(1.96**2 / (20 + 1.96**2), rel=1e-3)
    lo, hi = batch.wilson(8, 20)
    assert lo == pytest.approx(0.2188, abs=1e-3) and hi == pytest.approx(0.6134, abs=1e-3)
    assert batch.wilson(0, 0) == (0.0, 1.0)


def test_rogan_gladen():
    assert batch.rogan_gladen(0.5, 1.0, 1.0) == 0.5
    se, sp = 0.9, 0.95
    true = 0.3
    apparent = true * se + (1 - true) * (1 - sp)
    assert batch.rogan_gladen(apparent, se, sp) == pytest.approx(true)
    assert batch.rogan_gladen(0.01, se, sp) == 0.0  # clipped below
    with pytest.raises(ValueError):
        batch.rogan_gladen(0.5, 0.5, 0.5)


def test_summarise_counts_and_notes():
    s = batch.summarise(["Parasitized", "Uninfected", "Uninfected", "Parasitized"],
                        [True, False, True, True], [False, True, False, False], 0.95, 0.97)
    assert (s["n_cells"], s["n_parasitized"], s["n_unreliable"], s["n_borderline"]) == (4, 2, 1, 1)
    assert s["parasitemia_pct"] == 50.0
    codes = {n["code"] for n in s["notes"]}
    assert {"few_cells", "unreliable_included"} <= codes
    empty = batch.summarise([], [], [], 0.95, 0.97)
    assert empty["n_cells"] == 0 and empty["parasitemia_pct"] == 0.0


def test_safe_name_and_csv_injection():
    assert export.safe_name("../../etc/passwd") == "passwd"
    assert export.safe_name("C:\\x\\a\x00b.png") == "ab.png"
    assert export.safe_name("") == "image"
    assert len(export.safe_name("a" * 500)) == 120
    items = [{"index": 0, "filename": "=HYPERLINK(\"x\")", "ok": False,
              "error": {"code": "unsupported-media-type"}, "result": None}]
    rows = list(csv.reader(io.StringIO(export.to_csv(items, ["n_spots"]))))
    assert rows[1][1].startswith("'=")
    assert export._csv_safe("  =1+1").startswith("'") and export._csv_safe("\n=x").startswith("'")
    assert export._csv_safe(-1.5) == -1.5


def test_long_filenames_are_shortened_to_fit():
    from matplotlib.backends.backend_agg import FigureCanvasAgg
    from matplotlib.figure import Figure

    fig = Figure(figsize=export.A4)
    export._fit_text(fig, 0.12, 0.5, "W" * 120 + ".png", 0.36, fontsize=7.5)
    t = fig.texts[-1]
    w = t.get_window_extent(FigureCanvasAgg(fig).get_renderer()).width / fig.bbox.width
    assert w <= 0.36 and t.get_text().endswith(".png") and "…" in t.get_text()
    assert export._middle("abcdefghij", 5) == "ab…ij"


@needs_model
def test_exports_render():
    from test_pipeline import _cell

    from plasmolens.analysis import Analyzer

    an = Analyzer.load(MODELS)
    meta = {"model_sha256": an.model_sha256, "pipeline_hash": an.pipeline_hash}
    a = an.analyse(_cell(True))
    pdf = export.analysis_pdf(a, "cell.png", meta)
    assert pdf.startswith(b"%PDF") and pdf.count(b"/Type /Page\n") + pdf.count(
        b"/Type /Page ") >= 1
    assert len(export.analysis_figures(a, "cell.png", meta)) == 2
    long = "C123P456THINF_IMG_20150918_144104_CELL_166_" + "W" * 80 + ".png"
    assert export.analysis_pdf(a, long, meta).startswith(b"%PDF")
    items = [{"index": 0, "filename": long, "ok": True, "error": None, "result": {
        "decision": a.decision, "probability_parasitized": a.probability,
        "explanation": a.explanation, "quality": []}}]
    from plasmolens import batch as B
    summ = B.summarise([a.decision], [True], [False], 0.95, 0.97)
    assert export.batch_pdf(items, [a.overlay], summ, meta).startswith(b"%PDF")
    empty = B.summarise([], [], [], 0.95, 0.97)
    assert export.batch_pdf([], [], empty, meta).startswith(b"%PDF")
    png = export.share_card(a, meta)
    import cv2
    im = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
    assert im.shape[:2] == (630, 1200)


@needs_model
def test_share_card_text_blocks_never_overlap():
    """Worst case: long reason + many warnings; no two text boxes may intersect."""
    import copy

    from matplotlib.backends.backend_agg import FigureCanvasAgg

    from plasmolens.analysis import Analyzer, Message

    an = Analyzer.load(MODELS)
    meta = {"model_sha256": an.model_sha256, "pipeline_hash": an.pipeline_hash}
    a = an.analyse(np.random.default_rng(0).integers(0, 255, (300, 300, 3), dtype=np.uint8))
    a = copy.copy(a)
    a.explanation = {**a.explanation, "reason": {**a.explanation["reason"],
                                                 "text": "very long reason " * 40}}
    a.quality = [Message("x", "a long warning sentence " * 10)] * 6
    fig = export.share_card_figure(a, meta)
    r = FigureCanvasAgg(fig).get_renderer()
    boxes = [t.get_window_extent(r) for t in fig.texts if t.get_text()]
    for i, b1 in enumerate(boxes):
        assert 0 <= b1.x0 and b1.x1 <= fig.bbox.width + 1 and b1.y0 >= 0
        for b2 in boxes[i + 1:]:
            assert not b1.overlaps(b2), (b1, b2)


def test_fit_text_reuses_one_canvas():
    from matplotlib.figure import Figure

    fig = Figure(figsize=export.A4)
    export._fit_text(fig, 0.1, 0.5, "a" * 300, 0.3, fontsize=7)
    canvas = fig.canvas
    for _ in range(5):
        export._fit_text(fig, 0.1, 0.4, "b" * 300, 0.3, fontsize=7)
    assert fig.canvas is canvas
