"""The PlasmoLens image-processing pipeline (RULES.md §5), one function per step.

raw image → enhancement → segmentation → clean-up → measurement

Every step returns its intermediate image so the notebook, the report and the apps can show it.
Only OpenCV, scikit-image, NumPy and SciPy are used (RULES.md §3).

Sources (AGENTS.md §2):
- Gray World colour normalisation for thin blood films: Tek, Dempster & Kale,
  arXiv:1607.04032 (https://arxiv.org/abs/1607.04032); Gray World assumption: Buchsbaum (1980).
- Giemsa stains parasite chromatin dark purple-magenta against pale pink RBC cytoplasm:
  Horobin 2011, Biotech Histochem 86(1):36-51 (https://doi.org/10.3109/10520295.2010.515491);
  classical colour-threshold thin-smear pipelines reviewed by Poostchi et al. 2018
  (https://pmc.ncbi.nlm.nih.gov/articles/PMC5840030/); CIELAB a*/b* isolate purple chromatin:
  Sarrafzadeh & Dehnavi 2015 (https://pmc.ncbi.nlm.nih.gov/articles/PMC4617159/).
- Otsu threshold, morphological opening, connected components: OpenCV docs
  (https://docs.opencv.org/4.x/d7/d4d/tutorial_py_thresholding.html,
  https://docs.opencv.org/5.x/d3/dbe/tutorial_opening_closing_hats.html,
  https://docs.opencv.org/4.x/d3/dc0/group__imgproc__shape.html).
"""

from __future__ import annotations

from dataclasses import dataclass, field

import cv2
import numpy as np
from scipy import ndimage as ndi


@dataclass(frozen=True)
class PipelineConfig:
    """Tunable parameters. Tuned on training folds only (RULES.md R7)."""

    erode_kernel: int = 5  # ellipse diameter in px; "erode a little" to drop the cell border
    erode_iterations: int = 1
    # Parasite pixels are darker (L*), bluer (lower b*) and more magenta (higher a*) than the
    # cell's own median. Pilot (train only): real spots differ by dL≈-15, da≈+23, db≈-17;
    # false spots by dL≈-8, da≈+6, db≈-5.
    # Defaults tuned on 4,000 TRAIN cells with patient-grouped 5-fold CV (R7); see
    # ml/scripts/tune_segmentation.py and ml/outputs/tuning/best_config.json.
    k_dark: float = 3.0  # L* < median - k_dark * MAD
    k_blue: float = 1.0  # b* < median - k_blue * MAD
    k_red: float = 3.0  # a* > median + k_red * MAD (0 disables the a* condition)
    mad_floor_l: float = 2.0  # clamp tiny MAD on very uniform cells
    mad_floor_b: float = 1.5
    mad_floor_a: float = 1.5
    open_kernel: int = 3
    min_spot_area: int = 8  # px; components smaller than this are noise
    canny_low: int = 30
    canny_high: int = 90


@dataclass
class PipelineResult:
    """All intermediate images (RULES.md §5) plus the measured spots."""

    original: np.ndarray  # BGR uint8
    enhanced: np.ndarray  # BGR uint8, Gray World corrected
    cell_mask: np.ndarray  # bool, cell vs black background (Otsu)
    eroded_mask: np.ndarray  # bool, cell mask minus a thin border
    purple_mask: np.ndarray  # bool, purple candidate pixels inside the eroded mask
    opened_mask: np.ndarray  # bool, purple mask after morphological opening
    edges: np.ndarray  # bool, Canny edges inside the eroded mask
    labels: np.ndarray  # int32 connected-component labels of the opened mask (0 = none)
    spot_areas: np.ndarray  # int, area of each kept spot
    lab: np.ndarray = field(repr=False)  # float32 L*a*b* of the enhanced image

    @property
    def n_spots(self) -> int:
        return len(self.spot_areas)


def read_image(path: str) -> np.ndarray:
    img = cv2.imread(path, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError(f"cannot read image {path}")
    return img


def enhance_gray_world(img: np.ndarray) -> np.ndarray:
    """Gray World: scale each channel so its mean equals the mean grey level.

    The background is black (≈0 in every channel), so it lowers each channel mean by the same
    factor and the gains equal those computed on the cell alone — enhancement can run before
    segmentation, as RULES.md §5 requires.
    """
    f = img.astype(np.float32)
    means = f.reshape(-1, 3).mean(axis=0)
    gains = means.mean() / np.maximum(means, 1e-6)
    return np.clip(f * gains, 0, 255).astype(np.uint8)


def segment_cell(enhanced: np.ndarray) -> np.ndarray:
    """Cell vs black background: Otsu threshold → largest component → fill holes."""
    gray = cv2.cvtColor(enhanced, cv2.COLOR_BGR2GRAY)
    _, binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
    if n <= 1:
        return np.zeros(gray.shape, bool)
    largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    return ndi.binary_fill_holes(labels == largest)


def erode_mask(mask: np.ndarray, cfg: PipelineConfig) -> np.ndarray:
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (cfg.erode_kernel, cfg.erode_kernel))
    # Pixels outside the image count as background, so a cell touching the frame is eroded there too.
    return cv2.erode(
        mask.astype(np.uint8), k, iterations=cfg.erode_iterations,
        borderType=cv2.BORDER_CONSTANT, borderValue=0,
    ).astype(bool)


def to_lab(enhanced: np.ndarray) -> np.ndarray:
    """Float CIE L*a*b* (L in 0..100) from a BGR uint8 image."""
    return cv2.cvtColor(enhanced.astype(np.float32) / 255.0, cv2.COLOR_BGR2LAB)


def _mad(x: np.ndarray) -> float:
    return float(np.median(np.abs(x - np.median(x)))) if x.size else 0.0


def purple_mask(lab: np.ndarray, inside: np.ndarray, cfg: PipelineConfig) -> np.ndarray:
    """Dark-purple pixels inside the cell, relative to the cell's own stain (LAB).

    A pixel is a parasite candidate when it is clearly darker (L*), bluer (lower b*) and, if
    ``k_red > 0``, more magenta (higher a*) than the median of its own cell — this adapts to
    stain variation between slides.
    """
    if inside.sum() == 0:
        return np.zeros(inside.shape, bool)
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    l_in, a_in, b_in = L[inside], a[inside], b[inside]
    l_thr = np.median(l_in) - cfg.k_dark * max(_mad(l_in), cfg.mad_floor_l)
    b_thr = np.median(b_in) - cfg.k_blue * max(_mad(b_in), cfg.mad_floor_b)
    mask = inside & (L < l_thr) & (b < b_thr)
    if cfg.k_red > 0:
        a_thr = np.median(a_in) + cfg.k_red * max(_mad(a_in), cfg.mad_floor_a)
        mask &= a > a_thr
    return mask


def open_mask(mask: np.ndarray, cfg: PipelineConfig) -> np.ndarray:
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (cfg.open_kernel, cfg.open_kernel))
    return cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_OPEN, k).astype(bool)


def label_spots(mask: np.ndarray, cfg: PipelineConfig) -> tuple[np.ndarray, np.ndarray]:
    """Connected components of the cleaned mask; drop components below ``min_spot_area``."""
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=8)
    keep = [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] >= cfg.min_spot_area]
    out = np.zeros_like(labels)
    for new, old in enumerate(keep, start=1):
        out[labels == old] = new
    areas = np.array([stats[i, cv2.CC_STAT_AREA] for i in keep], dtype=int)
    return out, areas


def edge_map(enhanced: np.ndarray, inside: np.ndarray, cfg: PipelineConfig) -> np.ndarray:
    gray = cv2.cvtColor(enhanced, cv2.COLOR_BGR2GRAY)
    return (cv2.Canny(gray, cfg.canny_low, cfg.canny_high) > 0) & inside


def run(img: np.ndarray, cfg: PipelineConfig | None = None) -> PipelineResult:
    """Run every step on one BGR image and return all intermediates."""
    cfg = cfg or PipelineConfig()
    enhanced = enhance_gray_world(img)
    cell = segment_cell(enhanced)
    eroded = erode_mask(cell, cfg)
    lab = to_lab(enhanced)
    purple = purple_mask(lab, eroded, cfg)
    opened = open_mask(purple, cfg)
    labels, areas = label_spots(opened, cfg)
    return PipelineResult(
        original=img,
        enhanced=enhanced,
        cell_mask=cell,
        eroded_mask=eroded,
        purple_mask=purple,
        opened_mask=opened,
        edges=edge_map(enhanced, eroded, cfg),
        labels=labels,
        spot_areas=areas,
        lab=lab,
    )
