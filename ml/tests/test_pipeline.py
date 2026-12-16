import cv2
import numpy as np

from plasmolens import features, pipeline


def _cell(with_parasite: bool) -> np.ndarray:
    """Synthetic BGR cell: black background, pink disk, optional dark-purple spot."""
    img = np.zeros((120, 120, 3), np.uint8)
    cv2.circle(img, (60, 60), 45, (170, 140, 210), -1)  # pink (BGR)
    rng = np.random.default_rng(0)
    noise = rng.integers(-4, 5, img.shape)
    img = np.where(img > 0, np.clip(img.astype(int) + noise, 0, 255), 0).astype(np.uint8)
    if with_parasite:
        cv2.circle(img, (70, 50), 6, (140, 40, 110), -1)  # dark purple (BGR)
    return img


def test_pipeline_finds_one_spot_in_infected_cell():
    r = pipeline.run(_cell(True))
    assert r.n_spots == 1
    assert r.cell_mask.sum() > r.eroded_mask.sum() > 0
    assert not (r.purple_mask & ~r.eroded_mask).any()  # only inside the cell (RULES §5)


def test_pipeline_finds_no_spot_in_clean_cell():
    assert pipeline.run(_cell(False)).n_spots == 0


def test_all_intermediates_have_image_shape():
    img = _cell(True)
    r = pipeline.run(img)
    for m in (r.enhanced, r.cell_mask, r.eroded_mask, r.purple_mask, r.opened_mask, r.edges, r.labels):
        assert m.shape[:2] == img.shape[:2]


def test_required_features_present_and_sane():
    f = features.extract(pipeline.run(_cell(True)))
    for k in ("n_spots", "spot_area_ratio", "largest_spot_area", "darkest_value", "mean_lab_L",
              "std_hsv_H", "hist_lab_L_0"):
        assert k in f
    assert f["n_spots"] == 1 and 0 < f["spot_area_ratio"] < 0.1
    assert abs(sum(f[f"hist_lab_L_{i}"] for i in range(features.HIST_BINS)) - 1) < 1e-6


def test_empty_image_does_not_crash():
    r = pipeline.run(np.zeros((50, 50, 3), np.uint8))
    assert r.n_spots == 0 and features.extract(r)["spot_area_ratio"] == 0.0


def test_erosion_trims_border_at_image_frame():
    img = np.zeros((60, 60, 3), np.uint8)
    img[:, :] = (170, 140, 210)  # cell fills the whole frame
    r = pipeline.run(img)
    assert not r.eroded_mask[0, :].any() and not r.eroded_mask[:, 0].any()


def test_every_feature_is_documented_and_finite():
    f = features.extract(pipeline.run(_cell(True)))
    for k, v in f.items():
        meaning, why = features.describe(k)
        assert meaning and why
        assert np.isfinite(v), k


def test_hue_is_circular():
    f = features.extract(pipeline.run(_cell(True)))
    assert abs(f["hue_cos"] ** 2 + f["hue_sin"] ** 2 - 1) < 1e-9
    assert 0 <= f["mean_hsv_H"] < 180


def test_tuned_defaults_are_used():
    cfg = pipeline.PipelineConfig()
    assert (cfg.k_dark, cfg.k_blue, cfg.k_red, cfg.min_spot_area) == (3.0, 1.0, 3.0, 8)


def test_feature_docs_are_specific():
    assert features.describe("glcm_contrast") != features.describe("glcm_energy")
    assert "hue" not in features.describe("mean_bgr_B")[0]
    assert "95th percentile" in features.describe("pct95_L")[0]


def test_edge_cases_hue_and_glcm():
    import numpy as np

    from plasmolens.features import _glcm, _hue_circular

    empty = features.extract(pipeline.run(np.zeros((40, 40, 3), np.uint8)))
    assert empty["hue_cos"] == 0.0 and empty["hue_sin"] == 0.0
    hsv = np.zeros((1, 5, 3), np.uint8)
    hsv[0, :, 0] = [178, 179, 0, 1, 2]
    mean, _ = _hue_circular(hsv, np.ones((1, 5), bool))
    assert 0 <= mean < 180
    sparse = np.zeros((20, 20), bool)
    sparse[::5, ::5] = True  # isolated pixels: no in-cell neighbour pairs
    assert _glcm(np.full((20, 20), 120, np.uint8), sparse)["glcm_correlation"] == 0.0
