"""Hand-crafted features for one processed cell (RULES.md §6).

Every value is computed by us from the masks and the colour channels inside the cell —
never raw pixels (R4). Each feature's meaning and "why it helps" is in ``FEATURE_DOCS`` and in
the report's feature table.

Sources (AGENTS.md §2): see docs/research/phase2-features.md.
- GLCM texture: Haralick et al. 1973; scikit-image ``graycomatrix`` / ``graycoprops``.
- Uniform LBP: Ojala et al. 2002 (TPAMI); scikit-image ``local_binary_pattern``.
- Circular hue statistics: ``scipy.stats.circmean`` / ``circstd``.
- Shape descriptors: scikit-image ``regionprops``.
"""

from __future__ import annotations

import cv2
import numpy as np
from scipy import stats
from skimage.feature import graycomatrix, graycoprops, local_binary_pattern
from skimage.measure import regionprops

from plasmolens.pipeline import PipelineResult

FEATURES_VERSION = "2"  # bump whenever a feature definition changes
HIST_BINS = 8
# Histogram ranges from training cells only (pilot, p0.5–p99.5 over both classes, rounded out).
LAB_RANGES = {"L": (30.0, 85.0), "a": (-20.0, 50.0), "b": (-35.0, 20.0)}
GLCM_LEVELS = 32  # level 0 is reserved for "outside the cell" and dropped
GLCM_PROPS = ("contrast", "dissimilarity", "homogeneity", "energy", "correlation")
LBP_P, LBP_R = 8, 1
PERCENTILES = (5, 50, 95)

FEATURE_DOCS: dict[str, tuple[str, str]] = {
    "n_spots": ("Number of purple spots (connected components)", "Parasites appear as 1+ dark purple spots; healthy cells have none"),
    "spot_area_ratio": ("Total spot area / cell area", "How much of the cell the parasite occupies"),
    "largest_spot_area": ("Area of the largest spot (px)", "Real parasites are bigger than noise specks"),
    "largest_spot_ratio": ("Largest spot area / cell area", "Size of the main spot independent of image size"),
    "cell_area": ("Cell area (px)", "Normalises size-dependent features; very small crops are often artefacts"),
    "spot_dL": ("Mean L* of spots minus cell median L*", "Parasite chromatin is much darker than cytoplasm"),
    "spot_da": ("Mean a* of spots minus cell median a*", "Chromatin is magenta (higher a*); stain debris is not"),
    "spot_db": ("Mean b* of spots minus cell median b*", "Chromatin is bluer (lower b*)"),
    "largest_spot_solidity": ("Solidity of the largest spot", "Compact parasites vs. ragged stain artefacts"),
    "largest_spot_eccentricity": ("Eccentricity of the largest spot", "Ring/dot shapes vs. elongated border artefacts"),
    "spot_border_fraction": ("Share of spot area within 5 px of the cell border or image frame", "Edge artefacts sit on the border; parasites are inside"),
    "darkest_value": ("Darkest grey value inside the cell", "Parasites create the darkest pixels in a cell"),
    "green_attenuation": ("p5(G) / p50(G) inside the cell", "Giemsa-stained chromatin absorbs green light strongly"),
    "edge_density": ("Canny edge pixels / cell pixels", "Parasites add internal edges to a smooth cell"),
    "cell_eccentricity": ("Eccentricity of the cell mask", "Shape of the cell; deformed crops are harder"),
    "cell_solidity": ("Solidity of the cell mask", "Irregular outlines flag segmentation problems"),
    "cell_circularity": ("4πA/P² of the cell mask", "Round healthy cells vs. irregular crops"),
    "hue_cos": ("cos of the circular mean hue", "Hue without the 0/180 wrap-around cut"),
    "hue_sin": ("sin of the circular mean hue", "Hue without the 0/180 wrap-around cut"),
}


_CHANNELS = {
    "bgr_B": "blue (BGR)", "bgr_G": "green (BGR)", "bgr_R": "red (BGR)",
    "hsv_H": "hue (HSV, circular)", "hsv_S": "saturation (HSV)", "hsv_V": "value (HSV)",
    "lab_L": "lightness L* (CIELAB)", "lab_a": "green-magenta a* (CIELAB)",
    "lab_b": "blue-yellow b* (CIELAB)",
}
_PCT_CH = {"L": "lightness L*", "a": "a* (green-magenta)", "b": "b* (blue-yellow)", "G": "green (BGR)"}
_GLCM_DOCS = {
    "contrast": ("GLCM contrast: weighted squared grey-level difference of neighbours",
                 "Sharp dark parasite dots on a smooth cell raise local contrast"),
    "dissimilarity": ("GLCM dissimilarity: mean absolute grey-level difference of neighbours",
                      "Like contrast but less dominated by a few extreme pairs"),
    "homogeneity": ("GLCM homogeneity: closeness of neighbour grey levels",
                    "Healthy cytoplasm is homogeneous; parasites break it up"),
    "energy": ("GLCM energy: uniformity of the co-occurrence distribution",
               "Uniform healthy cells have high energy"),
    "correlation": ("GLCM correlation: linear dependence of neighbour grey levels",
                    "Captures smooth gradients vs. abrupt spot boundaries"),
}
_LBP_DOCS = ["flat dark (all neighbours brighter)", "dark spot tip", "corner", "edge end",
             "straight edge", "edge end (inverse)", "corner (inverse)", "bright spot tip",
             "flat bright (all neighbours darker)", "non-uniform (noisy) pattern"]


def describe(name: str) -> tuple[str, str]:
    """(meaning, why it helps) for any feature name."""
    if name in FEATURE_DOCS:
        return FEATURE_DOCS[name]
    for stat, word in (("mean_", "Mean"), ("std_", "Standard deviation")):
        if name.startswith(stat) and name[len(stat):] in _CHANNELS:
            ch = _CHANNELS[name[len(stat):]]
            why = ("Overall stain colour; infected cells shift towards purple" if stat == "mean_"
                   else "Parasites make the cell's colour less uniform")
            return f"{word} of {ch} inside the cell", why
    if name.startswith("pct"):
        p, ch = name[3:].split("_")
        return (f"{p}th percentile of {_PCT_CH[ch]} inside the cell",
                "Distribution tails capture small dark/purple regions the mean misses")
    if name.startswith("hist_lab_"):
        ch, j = name[len("hist_lab_"):].split("_")
        lo, hi = LAB_RANGES[ch]
        w = (hi - lo) / HIST_BINS
        return (f"Share of cell pixels with {ch}* in [{lo + int(j) * w:.1f}, {lo + (int(j) + 1) * w:.1f})",
                "Colour distribution, robust to spot segmentation errors")
    if name.startswith("glcm_"):
        return _GLCM_DOCS[name[len("glcm_"):]]
    if name.startswith("lbp_"):
        i = int(name[len("lbp_"):])
        return (f"Share of cell pixels with uniform LBP code {i} ({_LBP_DOCS[i]})",
                "Micro-texture: parasites add spots and edges to flat cytoplasm")
    raise KeyError(name)


def _channel_stats(prefix: str, img: np.ndarray, inside: np.ndarray, names: str) -> dict[str, float]:
    out: dict[str, float] = {}
    for i, ch in enumerate(names):
        v = img[..., i][inside].astype(np.float64)
        out[f"mean_{prefix}_{ch}"] = float(v.mean()) if v.size else 0.0
        out[f"std_{prefix}_{ch}"] = float(v.std()) if v.size else 0.0
    return out


def _hue_circular(hsv: np.ndarray, inside: np.ndarray) -> tuple[float, float]:
    """OpenCV hue is 0..179 and wraps around (red at both ends): use circular statistics."""
    h = hsv[..., 0][inside].astype(np.float64)
    if not h.size:
        return 0.0, 0.0
    mean = float(stats.circmean(h, high=180, low=0)) % 180.0  # circmean can return exactly 180
    return mean, float(stats.circstd(h, high=180, low=0))


def _glcm(gray: np.ndarray, inside: np.ndarray) -> dict[str, float]:
    """GLCM over cell pixels only: background → level 0, which is then removed."""
    out = {f"glcm_{p}": 0.0 for p in GLCM_PROPS}
    if inside.sum() < 4:
        return out
    q = np.zeros(gray.shape, np.uint8)
    q[inside] = 1 + (gray[inside].astype(np.int32) * (GLCM_LEVELS - 1) // 256).astype(np.uint8)
    angles = [0, np.pi / 4, np.pi / 2, 3 * np.pi / 4]
    m = graycomatrix(q, distances=[1, 2], angles=angles, levels=GLCM_LEVELS, symmetric=True)
    m = m[1:, 1:].astype(np.float64)
    totals = m.sum(axis=(0, 1))  # one total per (distance, angle)
    valid = totals > 0
    if not valid.any():  # no in-cell neighbour pairs at all
        return out
    m = np.divide(m, totals[None, None], out=np.zeros_like(m), where=valid[None, None])
    for p in GLCM_PROPS:
        # Average only over (distance, angle) slices that have pairs; empty slices would
        # otherwise report e.g. correlation = 1.0.
        out[f"glcm_{p}"] = float(np.nan_to_num(graycoprops(m, p))[valid].mean())
    return out


def _lbp(gray: np.ndarray, inside: np.ndarray) -> dict[str, float]:
    codes = local_binary_pattern(gray, LBP_P, LBP_R, method="uniform")[inside]
    hist, _ = np.histogram(codes, bins=LBP_P + 2, range=(0, LBP_P + 2))
    hist = hist / max(codes.size, 1)
    return {f"lbp_{i}": float(h) for i, h in enumerate(hist)}


def _shape(mask: np.ndarray) -> dict[str, float]:
    props = regionprops(mask.astype(np.uint8))
    if not props:
        return {"cell_eccentricity": 0.0, "cell_solidity": 0.0, "cell_circularity": 0.0}
    p = props[0]
    circ = 4 * np.pi * p.area / p.perimeter**2 if p.perimeter else 0.0
    return {"cell_eccentricity": float(p.eccentricity), "cell_solidity": float(p.solidity),
            "cell_circularity": float(min(circ, 1.0))}


def _spots(r: PipelineResult) -> dict[str, float]:
    out = {"spot_dL": 0.0, "spot_da": 0.0, "spot_db": 0.0, "largest_spot_solidity": 0.0,
           "largest_spot_eccentricity": 0.0, "spot_border_fraction": 0.0}
    if not r.n_spots:
        return out
    spot = r.labels > 0
    med = np.median(r.lab[r.eroded_mask], axis=0)
    d = r.lab[spot].mean(axis=0) - med
    out["spot_dL"], out["spot_da"], out["spot_db"] = (float(x) for x in d)
    largest = max(regionprops(r.labels), key=lambda p: p.area)
    out["largest_spot_solidity"] = float(largest.solidity)
    out["largest_spot_eccentricity"] = float(largest.eccentricity)
    # "Near the border" = within 5 px of the background. Pad by 1 px so the image frame also
    # counts as background (distanceTransform treats out-of-frame pixels as foreground).
    padded = np.pad(r.cell_mask.astype(np.uint8), 1)
    dist = cv2.distanceTransform(padded, cv2.DIST_L2, 3)[1:-1, 1:-1]
    out["spot_border_fraction"] = float((dist[spot] <= 5).mean())
    return out


def extract(r: PipelineResult) -> dict[str, float]:
    """All features for one processed cell, in a fixed order."""
    inside = r.eroded_mask
    cell_area = int(r.cell_mask.sum())
    spot_total = int(r.spot_areas.sum())
    largest = int(r.spot_areas.max()) if r.n_spots else 0

    f: dict[str, float] = {
        "n_spots": float(r.n_spots),
        "spot_area_ratio": spot_total / cell_area if cell_area else 0.0,
        "largest_spot_area": float(largest),
        "largest_spot_ratio": largest / cell_area if cell_area else 0.0,
        "cell_area": float(cell_area),
    }
    f |= _spots(r)

    hsv = cv2.cvtColor(r.enhanced, cv2.COLOR_BGR2HSV)
    f |= _channel_stats("bgr", r.enhanced, inside, "BGR")
    f |= _channel_stats("hsv", hsv, inside, "HSV")
    f["mean_hsv_H"], f["std_hsv_H"] = _hue_circular(hsv, inside)
    # Continuous encoding of the circular mean so 0 and 180 (both red) are neighbours.
    theta = f["mean_hsv_H"] * 2 * np.pi / 180
    has_cell = bool(inside.any())
    f["hue_cos"] = float(np.cos(theta)) if has_cell else 0.0
    f["hue_sin"] = float(np.sin(theta)) if has_cell else 0.0
    f |= _channel_stats("lab", r.lab, inside, "Lab")

    gray = cv2.cvtColor(r.enhanced, cv2.COLOR_BGR2GRAY)
    g_in = gray[inside]
    f["darkest_value"] = float(g_in.min()) if g_in.size else 0.0

    green = r.enhanced[..., 1][inside].astype(np.float64)
    for ch, v in (("L", r.lab[..., 0][inside]), ("a", r.lab[..., 1][inside]),
                  ("b", r.lab[..., 2][inside]), ("G", green)):
        for p in PERCENTILES:
            f[f"pct{p}_{ch}"] = float(np.percentile(v, p)) if v.size else 0.0
    f["green_attenuation"] = (f["pct5_G"] / f["pct50_G"]) if f["pct50_G"] else 0.0

    for i, ch in enumerate("Lab"):
        v = r.lab[..., i][inside]
        hist, _ = np.histogram(np.clip(v, *LAB_RANGES[ch]), bins=HIST_BINS, range=LAB_RANGES[ch])
        for j, h in enumerate(hist / max(v.size, 1)):
            f[f"hist_lab_{ch}_{j}"] = float(h)

    f["edge_density"] = float(r.edges.sum()) / max(int(inside.sum()), 1)
    f |= _glcm(gray, inside)
    f |= _lbp(gray, inside)
    f |= _shape(r.cell_mask)
    return f
