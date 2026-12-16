"""Build the PlasmoLens PDF report (RULES.md §7.3) with Matplotlib only (allowed library).

Layout: A4 portrait, editorial grid (side column for key numbers + main column), styled with
the shared PlasmoLens theme (``plasmolens.theme``: design tokens "Glass slide and frosted
label", Inter + IBM Plex Mono embedded as TrueType; docs/DECISIONS.md 2026-12-12). Verdict
colours always come with their class name; cell images and masks are never recoloured.

Everything is read from the saved, reviewed outputs; nothing is refitted and the test set is
not re-evaluated (R7). Matplotlib PdfPages: https://matplotlib.org/stable/api/backend_pdf_api.html and the multipage
example https://matplotlib.org/stable/gallery/misc/multipage_pdf.html (metadata, savefig per page).

Run: uv run python ml/report/build_report.py   →  ml/report/PlasmoLens_report.pdf
"""

from __future__ import annotations

import json
import os
import re
import textwrap
from collections.abc import Callable
from datetime import date
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.figure import Figure
from matplotlib.patches import FancyArrowPatch, Rectangle

from plasmolens import explain, features, pipeline, theme, viz

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
OUT = ROOT / "ml/outputs"
PDF = ROOT / "ml/report/PlasmoLens_report.pdf"

# ── theme (shared design tokens → plasmolens.theme) ─────────────────────────────────────
INK, MID, RULE, PAPER = theme.INK, theme.MID, theme.RULE, theme.PAPER
SOFT = theme.MID  # small labels keep ≥ 4.5:1 on white
TINT = theme.GROUND
SHELL, ACCENT = theme.SHELL, theme.ACCENT
PAR, UNI = theme.PARASITIZED, theme.UNINFECTED
SANS, MONO = theme.SANS, theme.MONO
SERIF = SANS  # one family for body and headings (Inter)
LINE_ADVANCE = 1.21  # Inter line advance / (font size × linespacing), measured with Agg
W, H = 8.27, 11.69  # A4, inches
ML, MR, MT, MB = 0.72, 0.72, 0.78, 0.75  # margins
SIDE = 1.55  # side column width (key numbers, notes)
GAP = 0.25
MAIN_X = ML + SIDE + GAP
MAIN_W = W - MR - MAIN_X
FULL_W = W - ML - MR
TITLE = "PlasmoLens — malaria detection with classical image processing"

theme.apply()


def img(path: str) -> np.ndarray:
    return pipeline.read_image(str(RAW / path))[..., ::-1]


class Page:
    """One A4 page with inch-based helpers (origin top-left, y grows downwards)."""

    def __init__(self, doc: Report, section: str | None = None):
        self.doc, self.fig = doc, Figure(figsize=(W, H), facecolor=PAPER)
        self.section = section
        self.y = MT
        doc.n += 1
        self.n = doc.n
        if section is not None:
            self._chrome(section)

    # coordinates ----------------------------------------------------------------------
    def fx(self, x: float) -> float:
        return x / W

    def fy(self, y: float) -> float:
        return 1 - y / H

    def ax(self, x: float, y: float, w: float, h: float, **kw) -> plt.Axes:
        return self.fig.add_axes((self.fx(x), self.fy(y + h), w / W, h / H), **kw)

    def text(self, x: float, y: float, s: str, size: float = 9, **kw) -> None:
        kw.setdefault("color", INK)
        kw.setdefault("va", "top")
        # the layout maths uses size × linespacing per line; Inter's own line advance is ~1.21×
        # its size (measured), so scale linespacing to keep the grid exactly as designed
        kw["linespacing"] = kw.get("linespacing", 1.2) / LINE_ADVANCE
        self.fig.text(self.fx(x), self.fy(y), s, fontsize=size, **kw)

    def rule(self, y: float, x0: float = ML, x1: float = W - MR, lw: float = 0.6,
             color: str = RULE) -> None:
        self.fig.add_artist(plt.Line2D([self.fx(x0), self.fx(x1)], [self.fy(y)] * 2, lw=lw,
                                       color=color))

    def _chrome(self, section: str) -> None:
        self.fig.add_artist(Rectangle((0, self.fy(0.62)), 1, 1 - self.fy(0.62), color=SHELL,
                                      lw=0, zorder=-2))
        lw_ = 0.3
        lg = self.fig.add_axes((self.fx(ML), self.fy(0.46), lw_ / W, lw_ / H))
        lg.imshow(theme.logo())
        lg.axis("off")
        self.text(ML + 0.4, 0.31, "PlasmoLens", 8.5, color=theme.ON_SHELL, family=SANS,
                  weight="bold", va="center")
        self.text(W - MR, 0.31, section, 7, color=theme.ON_SHELL_2, ha="right", va="center")
        self.rule(H - 0.64)
        self.text(W - MR, H - 0.42, f"{self.n:02d}", 7, color=MID, ha="right", va="bottom",
                  weight="bold")
        self.text(ML, H - 0.42, TITLE + " · no deep learning",
                  6.2, color=SOFT, va="bottom")

    # text -----------------------------------------------------------------------------
    def para(self, s: str, x: float = MAIN_X, w: float = MAIN_W, size: float = 9.2,
             family: str = SERIF, color: str = INK, lead: float = 1.42, after: float = 0.1,
             y: float | None = None, **kw) -> float:
        """Wrapped paragraph; returns (and stores) the y below it."""
        cpl = max(20, int(w * 72 / (size * 0.6)))
        lines = []
        for block in s.split("\n"):
            lines += textwrap.wrap(block, cpl) or [""]
        y0 = self.y if y is None else y
        self.text(x, y0, "\n".join(lines), size, family=family, color=color,
                  linespacing=lead, **kw)
        y1 = y0 + len(lines) * size * lead / 72 + after
        if y is None:
            self.y = y1
        return y1

    def bullets(self, items: list[str], x: float = MAIN_X, w: float = MAIN_W,
                size: float = 9.0) -> None:
        for it in items:
            self.text(x, self.y, "—", size, color=MID, family=SERIF)
            self.para(it, x=x + 0.22, w=w - 0.22, size=size, after=0.06)

    def h1(self, number: str, title: str, kicker: str = "") -> None:
        """Section opener: oversized numeral in the side column, title in the main column."""
        self.text(ML - 0.04, self.y - 0.12, number, 54, color=SHELL, weight="bold", family=SANS)
        if kicker:
            self.text(MAIN_X, self.y + 0.05, kicker, 8, color=ACCENT, weight="bold")
        self.text(MAIN_X, self.y + 0.24, title, 21, weight="bold", family=SANS)
        self.y += 0.85
        self.rule(self.y, MAIN_X, W - MR, lw=1.2, color=SHELL)
        self.y += 0.22

    def h2(self, title: str, x: float = MAIN_X) -> None:
        self.y += 0.08
        self.text(x, self.y, title, 11.5, weight="bold", family=SANS)
        self.y += 0.3

    def note(self, label: str, value: str, y: float, sub: str = "") -> None:
        """Key number in the side column."""
        self.text(ML, y, label, 7, color=SOFT, weight="bold")
        self.text(ML, y + 0.15, value, 17, weight="bold", family=SANS, color=SHELL)
        if sub:
            self.para(sub, x=ML, w=SIDE, size=7, family=SANS, color=MID, y=y + 0.47, lead=1.3)

    def caption(self, s: str, x: float = MAIN_X, w: float = MAIN_W) -> None:
        self.para(s, x=x, w=w, size=7.4, family=SANS, color=MID, lead=1.35, after=0.14)

    def image(self, im: np.ndarray, x: float, y: float, w: float, h: float,
              title: str | None = None, cmap: str | None = None, tsize: float = 6.5) -> None:
        a = self.ax(x, y, w, h)
        a.imshow(im, cmap=cmap, interpolation="nearest")
        a.set_xticks([])
        a.set_yticks([])
        for s in a.spines.values():
            s.set_visible(False)
        if title:
            self.text(x, y + h + 0.04, title, tsize, color=MID)

    def table(self, header: list[str], rows: list[list[str]], widths: list[float],
              x: float = MAIN_X, size: float = 7.4, bold_first: bool = True,
              zebra: bool = True, on_break: Callable[[], Page] | None = None) -> Page:
        """Simple wrapped table; continues on new pages via on_break(). Returns last page."""
        page: Page = self
        lead = size * 1.33 / 72

        def head(p: Page) -> None:
            cx = x
            for hd, wd in zip(header, widths, strict=True):
                p.text(cx, p.y, hd, 7, color=SOFT, weight="bold")
                cx += wd
            p.y += 0.2
            p.rule(p.y, x, x + sum(widths), lw=0.9, color=SHELL)
            p.y += 0.06

        head(page)
        for i, row in enumerate(rows):
            wrapped = [textwrap.wrap(str(c), max(6, int(wd * 72 / (size * 0.6)) - 1)) or [""]
                       for c, wd in zip(row, widths, strict=True)]
            hgt = max(len(w) for w in wrapped) * lead + 0.07
            if page.y + hgt > H - MB - 0.1 and on_break is not None:
                page = on_break()
                head(page)
            if zebra and i % 2 == 1:
                page.fig.add_artist(Rectangle((page.fx(x), page.fy(page.y + hgt - 0.02)),
                                              sum(widths) / W, hgt / H, color=TINT, lw=0,
                                              zorder=-1))
            cx = x
            for j, (lines, wd) in enumerate(zip(wrapped, widths, strict=True)):
                page.text(cx, page.y + 0.03, "\n".join(lines), size,
                          family=MONO if (bold_first and j == 0) else SANS,
                          weight="semibold" if (bold_first and j == 0) else "normal",
                          linespacing=1.33, color=INK)
                cx += wd
            page.y += hgt
        page.rule(page.y, x, x + sum(widths), lw=0.6)
        page.y += 0.15
        return page


class Report:
    def __init__(self) -> None:
        self.pages: list[Page] = []
        self.n = 0
        self.toc: list[tuple[str, str, int]] = []

    def page(self, section: str | None = None) -> Page:
        p = Page(self, section)
        self.pages.append(p)
        return p

    def mark(self, number: str, title: str) -> None:
        self.toc.append((number, title, self.n + 1))  # called just before the section's first page


# ── data ────────────────────────────────────────────────────────────────────────────────
split = pd.read_csv(OUT / "split.csv")
feat = pd.read_csv(OUT / "features/features.csv")
meta_cols = ["filename", "path", "patient_id", "split", "cv_fold", "label"]
cols = [c for c in feat.columns if c not in meta_cols]
train = feat[feat["split"] == "train"]
card = json.loads((OUT / "models/model_card.json").read_text())
comp = pd.read_csv(OUT / "results/model_comparison.csv")
metrics = json.loads((OUT / "results/test_metrics.json").read_text())
pred = pd.read_csv(OUT / "results/test_predictions.csv")
fa = pd.read_csv(OUT / "results/failure_analysis.csv")
fam = pd.read_csv(OUT / "results/permutation_importance_families.csv")
perf = pd.read_csv(OUT / "results/permutation_importance.csv")
drop = pd.read_csv(OUT / "results/drop_family_importance.csv").set_index("family")
best_cfg = json.loads((OUT / "tuning/best_config.json").read_text())
ACC = metrics["accuracy"]
LO, HI = metrics["accuracy_95ci_patient_bootstrap"]
N_FN, N_FP = int((fa["label"] == 1).sum()), int((fa["label"] == 0).sum())
rng = np.random.default_rng(42)
# Illustration cells (training only), picked by documented criteria, not by eye: a typical
# parasitized cell (one spot, spot-area ratio between the class median and 75th percentile) and
# a typical uninfected cell (no spot), both of near-median cell area.
_ca = train["cell_area"].median()
_p = train[(train["label"] == 1) & (train["n_spots"] == 1)]
_p = _p[_p["spot_area_ratio"].between(*_p["spot_area_ratio"].quantile([0.5, 0.75]))]
_u = train[(train["label"] == 0) & (train["n_spots"] == 0)]
EX_P = _p.iloc[(_p["cell_area"] - _ca).abs().argsort()[:20]].sample(1, random_state=7)["path"].item()
EX_U = _u.iloc[(_u["cell_area"] - _ca).abs().argsort()[:20]].sample(1, random_state=7)["path"].item()


# ── pages ───────────────────────────────────────────────────────────────────────────────
def cover(doc: Report) -> None:
    p = doc.page()
    mosaic = pd.concat([train[train["label"] == 1].sample(28, random_state=11),
                        train[train["label"] == 0].sample(28, random_state=11)]).sample(frac=1,
                                                                                        random_state=3)
    cols_, size, gap = 8, 0.78, 0.055
    x0, y0 = ML, 0.75
    for k, (_, r) in enumerate(mosaic.iterrows()):
        i, j = divmod(k, cols_)
        p.image(img(r["path"]), x0 + j * (size + gap), y0 + i * (size + gap), size, size)
    y = y0 + 7 * (size + gap) + 0.35
    top = y - 0.2
    p.fig.add_artist(Rectangle((0, 0), 1, p.fy(top), color=SHELL, lw=0, zorder=-2))
    lg = p.fig.add_axes((p.fx(W - MR - 0.9), p.fy(y + 0.95), 0.9 / W, 0.9 / H))
    lg.imshow(theme.logo())
    lg.axis("off")
    white, soft = theme.ON_SHELL, theme.ON_SHELL_2
    p.text(ML, y, "Project report · machine learning part", 8, color=theme.DARK["accent"],
           weight="bold")
    p.text(ML, y + 0.25, "PlasmoLens", 44, weight="bold", color=white)
    p.text(ML, y + 1.05, "Malaria detection in single red blood cells\nwith classical image "
           "processing and scikit-learn", 15, color=soft, linespacing=1.3)
    p.rule(y + 1.85, lw=1.2, color="#42CBD2")
    stats = [("27,558", "cell images"), ("200", "patients"), ("88", "hand-crafted features"),
             (f"{ACC:.1%}", "test accuracy, unseen patients")]
    cw = FULL_W / 4
    for k, (v, lab) in enumerate(stats):
        p.text(ML + k * cw, y + 2.0, v, 20, weight="bold", color=white)
        p.text(ML + k * cw, y + 2.4, lab, 7.5, color=soft)
    p.text(ML, H - 0.6, f"{date.today():%B %Y}", 7.5, color=soft, va="bottom")
    p.text(W - MR, H - 0.6, "No deep learning · no pretrained models · no raw pixels as input",
           7.5, color=soft, va="bottom", ha="right")


def contents(doc: Report, toc: list[tuple[str, str, int]]) -> Page:
    p = doc.page("Contents")
    p.text(ML, p.y, "Summary", 21, weight="bold")
    p.y += 0.55
    p.para(
        "PlasmoLens decides whether a single red blood cell from a Giemsa-stained thin blood smear "
        "is Parasitized or Uninfected. It uses only classical image processing (OpenCV, "
        "scikit-image) and a scikit-learn classifier trained on 88 features that we compute "
        "ourselves — never on pixels. Each image is colour-normalised, the cell is separated from "
        "the background, dark-purple parasite chromatin is found inside the eroded cell mask in "
        "CIELAB, cleaned with a morphological opening and measured with connected components.",
        x=ML, w=FULL_W, size=10.2)
    p.para(
        f"Patients were split 80/20 before anything else. All tuning and model selection used "
        f"patient-grouped cross-validation on the 159 training patients; the frozen Random Forest "
        f"was then evaluated exactly once on the 5,555 cells of 41 unseen patients: "
        f"{ACC:.2%} accuracy (95 % CI {LO:.1%}–{HI:.1%}), sensitivity "
        f"{metrics['sensitivity']:.1%}, specificity {metrics['specificity']:.1%}. Every one of the "
        f"{len(fa)} misclassified cells is shown with its masks, the features that misled the model "
        "and a written reason.", x=ML, w=FULL_W, size=10.2)
    p.y += 0.35
    p.rule(p.y, lw=1.2, color=INK)
    p.y += 0.2
    for num, title, page_no in toc:
        p.text(ML, p.y, num, 11, weight="bold")
        p.text(ML + 0.55, p.y, title, 11)
        p.text(W - MR, p.y, f"{page_no:02d}", 11, ha="right", color=MID)
        p.y += 0.36
        p.rule(p.y - 0.1, ML + 0.55, W - MR, lw=0.4)
    return p


def s1_problem(doc: Report) -> None:
    doc.mark("1", "Problem and dataset")
    p = doc.page("1 · Problem and dataset")
    p.h1("1", "Problem and dataset", "Why this matters")
    p.para(
        "Malaria is diagnosed by examining stained blood smears under a microscope and counting "
        "infected red blood cells — slow, expert work that depends on the microscopist. A cell "
        "infected by Plasmodium carries parasite chromatin and cytoplasm that take up Giemsa stain "
        "and appear as dark purple dots, rings or blobs inside the pale pink cell. Our task is the "
        "single-cell decision: given one segmented cell, is it Parasitized or Uninfected?")
    p.para(
        "The data is the NIH Cell Images for Detecting Malaria set (Kaggle "
        "iarunava/cell-images-for-detecting-malaria): 27,558 cell images cut from thin smears of "
        "200 patients, labelled by an expert slide reader, with the label given by the folder "
        "name. The two classes are balanced.")
    p.note("Images", "27,558", MT + 1.25, "13,779 per class, ~130 × 130 px (median), black background")
    p.note("Patients", "200", MT + 2.35, "150 infected, 50 healthy")
    p.note("Split", "80 / 20", MT + 3.35, "by patient, before anything else")
    p.h2("A split by patient, not by image")
    p.para(
        "Cells from one patient share the same smear, stain and microscope, so they look alike. "
        "Splitting images at random would put cells of the same patient on both sides and reward "
        "the model for recognising the slide, not the parasite. We therefore split patients with "
        "StratifiedGroupKFold: 41 patients (5,555 cells) form the test set, which was locked, saved "
        "and touched once at the very end; the 159 training patients (22,003 cells) are divided "
        "into five patient-grouped folds for all tuning and model selection.")
    summ = (split.assign(cls=split["label"].map({0: "Uninfected", 1: "Parasitized"}))
            .groupby(["split", "cls"]).agg(images=("filename", "size"),
                                           patients=("patient_id", "nunique")).reset_index())
    rows = [[r.split, r.cls, f"{r.images:,}", str(r.patients)] for r in summ.itertuples()]
    p.table(["Set", "Class", "Images", "Patients"], rows, [1.2, 1.5, 1.2, 1.2], bold_first=False)
    p.caption("Patients = patients with at least one cell of that class (infected patients also "
              "have uninfected cells).")
    p.h2("What the classes look like")
    ex = pd.concat([train[train["label"] == 1].sample(6, random_state=1),
                    train[train["label"] == 0].sample(6, random_state=1)])
    s, g = 0.74, 0.08
    for k, (_, r) in enumerate(ex.iterrows()):
        i, j = divmod(k, 6)
        p.image(img(r["path"]), MAIN_X + j * (s + g), p.y + i * (s + 0.25), s, s)
    p.text(ML, p.y + 0.25, "Parasitized", 8, color=PAR, weight="bold")
    p.text(ML, p.y + s + 0.5, "Uninfected", 8, color=UNI, weight="bold")
    p.y += 2 * (s + 0.25) + 0.05
    p.caption("Training cells. Parasites show as dark purple chromatin; uninfected cells are "
              "evenly pink. Stain colour varies strongly between slides — the reason for colour "
              "normalisation.")


def s2_pipeline(doc: Report) -> None:
    doc.mark("2", "The pipeline")
    p = doc.page("2 · Pipeline")
    p.h1("2", "The pipeline", "From pixels to a decision")
    p.para("Seven stages in a fixed order. Everything up to the decision is deterministic image "
           "processing; the classifier only ever sees the 88 numbers produced in stage five.")
    res = pipeline.run(pipeline.read_image(str(RAW / EX_P)))
    stages = [
        ("Raw image", "RGB cell on black", res.original[..., ::-1], None),
        ("Enhancement", "Gray World colour normalisation", res.enhanced[..., ::-1], None),
        ("Segmentation", "Otsu cell mask, eroded; purple threshold in CIELAB", res.purple_mask, "gray"),
        ("Clean-up", "3×3 morphological opening", res.opened_mask, "gray"),
        ("Features", "connected components → 88 numbers", viz.label_image(res.labels), None),
    ]
    y0, bw, bh = p.y + 0.15, 1.12, 1.12
    step = (FULL_W - bw) / 4
    for k, (name, sub, im, cmap) in enumerate(stages):
        x = ML + k * step
        p.text(x, y0, f"{k + 1:02d}", 8, color=SOFT, weight="bold")
        p.image(im, x, y0 + 0.2, bw, bh, cmap=cmap)
        p.text(x, y0 + bh + 0.32, name, 9, weight="bold")
        p.para(sub, x=x, w=bw + 0.05, size=6.8, family=SANS, color=MID, y=y0 + bh + 0.52,
               lead=1.3)
        if k < 4:
            p.fig.add_artist(FancyArrowPatch((p.fx(x + bw + 0.04), p.fy(y0 + 0.2 + bh / 2)),
                                             (p.fx(x + step - 0.04), p.fy(y0 + 0.2 + bh / 2)),
                                             arrowstyle="-|>", mutation_scale=9, color=INK, lw=0.8))
    # ML + decision row
    y1 = y0 + bh + 1.35
    p.rule(y1 - 0.15, lw=0.6)
    boxes = [("06", "Simple ML", "Random Forest · 300 trees\ntrained on features only"),
             ("07", "Decision", f"P(parasitized) ≥ {card['threshold']}\n→ Parasitized")]
    for k, (n, name, sub) in enumerate(boxes):
        x = ML + k * (step * 2)
        p.fig.add_artist(Rectangle((p.fx(x), p.fy(y1 + 0.95)), (step * 2 - 0.3) / W, 0.95 / H,
                                   fill=False, ec=INK, lw=0.9))
        p.text(x + 0.15, y1 + 0.12, n, 8, color=SOFT, weight="bold")
        p.text(x + 0.15, y1 + 0.32, name, 10, weight="bold")
        p.text(x + 0.15, y1 + 0.55, sub, 7, color=MID, linespacing=1.3)
        if k == 0:
            p.fig.add_artist(FancyArrowPatch((p.fx(x + step * 2 - 0.28), p.fy(y1 + 0.47)),
                                             (p.fx(x + step * 2 - 0.02), p.fy(y1 + 0.47)),
                                             arrowstyle="-|>", mutation_scale=9, color=INK, lw=0.8))
    p.y = y1 + 1.35
    p.h2("Why each stage is there", x=ML)
    p.table(["Stage", "What it does", "Why"], [
        ["Enhancement", "Scales each colour channel so the channel means are equal (Gray World).",
         "Removes slide-to-slide stain and illumination casts before colours are thresholded."],
        ["Cell mask", "Otsu threshold on grey; largest component; holes filled.",
         "Separates the cell from the black background automatically, per image."],
        ["Erosion", "5×5 ellipse, one pass; image frame treated as background.",
         "Cuts away the dark cell rim, which would otherwise look like a parasite."],
        ["Purple mask", ("Pixels darker (L*), bluer (b*) and more magenta (a*) than the cell's own "
         "median by k robust MADs, only inside the eroded mask."),
         "Giemsa-stained chromatin is dark purple; relative thresholds adapt to each cell's stain."],
        ["Opening", "3×3 elliptical opening.", "Removes isolated noise pixels."],
        ["Components", "Connected components ≥ 8 px.", "Counts and measures the candidate spots."],
        ["Features", "88 numbers: spots, colour, darkness, histograms, texture, shape.",
         "Turns masks into evidence a simple classifier can weigh — never raw pixels."],
    ], [1.05, 2.45, MAIN_W + SIDE + GAP - 3.5], x=ML)
    p.caption(f"Thresholds k_dark = {best_cfg['config']['k_dark']}, k_blue = "
              f"{best_cfg['config']['k_blue']}, k_red = {best_cfg['config']['k_red']}, minimum spot "
              f"{best_cfg['config']['min_spot_area']} px — tuned by patient-grouped cross-validation "
              f"on {best_cfg['n_train_images']:,} training cells only.", x=ML, w=FULL_W)


def s3_steps(doc: Report) -> None:
    doc.mark("3", "Every step, before and after")
    for part, idx in ((1, range(4)), (2, range(4, 8))):
        p = doc.page("3 · Before and after")
        if part == 1:
            p.h1("3", "Every step, before and after", "Intermediate images")
            p.para("Each required step, shown on the same parasitized and uninfected training cell. "
                   "Left: the step's input. Right: its output.")
        else:
            p.y += 0.1
        steps = []
        for path in (EX_P, EX_U):
            r = pipeline.run(pipeline.read_image(str(RAW / path)))
            steps.append([
                ("Enhancement", "Gray World balances the colour channels.",
                 r.original[..., ::-1], None, r.enhanced[..., ::-1], None),
                ("Cell mask", "Otsu threshold separates cell from background.",
                 r.enhanced[..., ::-1], None, r.cell_mask, "gray"),
                ("Erosion", "The border is removed so rims are not mistaken for parasites.",
                 r.cell_mask, "gray", r.eroded_mask, "gray"),
                ("Purple mask", "Dark-purple pixels in CIELAB, inside the eroded mask only.",
                 r.enhanced[..., ::-1], None, r.purple_mask, "gray"),
                ("Opening", "Tiny noise specks disappear; real spots survive.",
                 r.purple_mask, "gray", r.opened_mask, "gray"),
                ("Components", f"{r.n_spots} spot(s) labelled and measured.",
                 r.opened_mask, "gray", viz.label_image(r.labels), None),
                ("Edges", "Canny edges inside the cell feed the edge-density feature.",
                 r.enhanced[..., ::-1], None, r.edges, "gray"),
                ("All steps", "The complete strip of the eight required images.",
                 r.original[..., ::-1], None, viz.label_image(r.labels), None),
            ])
        rowh, s = 1.68, 1.12
        for i in idx:
            name, desc = steps[0][i][0], steps[0][i][1]
            y = p.y
            p.text(ML, y, f"{i + 1:02d}", 18, weight="bold")
            p.text(ML, y + 0.42, name, 9.5, weight="bold")
            p.para(desc, x=ML, w=SIDE - 0.05, size=7.2, family=SANS, color=MID, y=y + 0.65, lead=1.3)
            if name == "All steps":
                for c, path in enumerate((EX_P, EX_U)):
                    r = pipeline.run(pipeline.read_image(str(RAW / path)))
                    ims = [(r.original[..., ::-1], None), (r.enhanced[..., ::-1], None),
                           (r.cell_mask, "gray"), (r.eroded_mask, "gray"), (r.purple_mask, "gray"),
                           (r.opened_mask, "gray"), (r.edges, "gray"), (viz.label_image(r.labels), None)]
                    sw = (MAIN_W - 7 * 0.05) / 8
                    for k, (im, cm) in enumerate(ims):
                        p.image(im, MAIN_X + k * (sw + 0.05), y + c * (sw + 0.18), sw, sw, cmap=cm)
                p.para("original · enhanced · cell mask · eroded · purple · opened · edges · "
                       "components (top: parasitized, bottom: uninfected)", size=6.3, family=SANS,
                       color=MID, y=y + 2 * (sw + 0.18) - 0.06)
            else:
                for c, label in enumerate(("Parasitized", "Uninfected")):
                    _, _, a, ca, b, cb = steps[c][i]
                    x = MAIN_X + c * (2 * s + 0.35)
                    p.image(a, x, y + 0.17, s, s, cmap=ca)
                    p.fig.add_artist(FancyArrowPatch((p.fx(x + s + 0.03), p.fy(y + 0.17 + s / 2)),
                                                     (p.fx(x + s + 0.17), p.fy(y + 0.17 + s / 2)),
                                                     arrowstyle="-|>", mutation_scale=7, color=INK,
                                                     lw=0.7))
                    p.image(b, x + s + 0.2, y + 0.17, s, s, cmap=cb)
                    p.text(x, y, label, 6.3, color=SOFT, weight="bold")
            p.y += rowh if name != "All steps" else 1.9
            p.rule(p.y - 0.15, ML, W - MR, lw=0.4)


def s4_features(doc: Report) -> None:
    doc.mark("4", "Features")
    p = doc.page("4 · Features")
    p.h1("4", "Features", "What the classifier sees")
    p.para("The classifier never sees pixels. It sees 88 numbers computed from the masks and the "
           "enhanced image: the required set (spot count, spot-area ratio, largest spot, per-channel "
           "mean and standard deviation, darkest value, colour-histogram bins) plus documented "
           "extras for spot contrast and shape, colour percentiles, circular hue, GLCM and LBP "
           "texture (scikit-image) and cell shape. One row per image is saved in features.csv.")
    keys = [("n_spots", "spots per cell"), ("spot_area_ratio", "spot area / cell"),
            ("darkest_value", "darkest grey value"), ("hist_lab_a_5", "share of magenta pixels")]
    bw = (FULL_W - 3 * 0.3) / 4
    for k, (f, lab) in enumerate(keys):
        a = p.ax(ML + k * (bw + 0.3), p.y + 0.25, bw, 1.25)
        data = [train.loc[train["label"] == 0, f], train.loc[train["label"] == 1, f]]
        bp = a.boxplot(data, showfliers=False, widths=0.55, patch_artist=True)
        for patch, c in zip(bp["boxes"], [UNI, PAR], strict=True):
            patch.set(facecolor=c, alpha=0.22, edgecolor=c, lw=0.9)
        for el in ("whiskers", "caps", "medians"):
            for line in bp[el]:
                line.set(color=INK, lw=0.7)
        a.set_xticks([1, 2], ["Uninf.", "Paras."], fontsize=6.5)
        a.tick_params(labelsize=6)
        p.text(ML + k * (bw + 0.3), p.y, f, 7.5, family=MONO, weight="semibold")
        p.text(ML + k * (bw + 0.3), p.y + 0.14, lab, 6.5, color=MID)
    p.y += 1.75
    p.caption("Training cells only. Spot features and the magenta share of the a* histogram "
              "separate the classes almost completely; overlap is where the hard cases live.",
              x=ML, w=FULL_W)
    p.h2("Feature table — meaning and why it helps", x=ML)

    def brk() -> Page:
        q = doc.page("4 · Features")
        q.y += 0.05
        return q

    order = sorted(cols, key=lambda c: (list(explain.FAMILIES).index(explain.family_of(c))
                                        if explain.family_of(c) in explain.FAMILIES else 99))
    rows = []
    last = None
    for c in order:
        fm = explain.family_of(c)
        meaning, why = features.describe(c)
        rows.append([c, meaning, why, fm if fm != last else ""])
        last = fm
    p.table(["Feature", "Meaning", "Why it helps", "Family"], rows, [1.55, 2.25, 2.0, 1.03],
            x=ML, size=6.6, on_break=brk)


def s5_ml(doc: Report) -> None:
    doc.mark("5", "Training and model choice")
    p = doc.page("5 · Machine learning")
    p.h1("5", "Training and model choice", "Honest evaluation")
    p.para(
        "Only scikit-learn classifiers from the allowed list were used: k-nearest neighbours, SVM, "
        "decision tree, random forest, logistic regression and naive Bayes, plus soft voting and "
        "stacking built only from them. Everything on this page used the 159 training patients.")
    p.bullets([
        ("Stage A — tuning. Each model's hyper-parameters were searched with patient-grouped "
        "five-fold cross-validation (repeat seed 0)."),
        ("Stage B — comparison. Every tuned candidate was re-scored on two new patient-grouped "
        "partitions (10 folds), so the score used to choose is not the score used to tune."),
        ("Probabilities for the SVM inside the ensembles were calibrated on patient-grouped folds; "
        "stacking used patient-grouped inner folds — no patient ever on both sides."),
        "The top two were compared with the Nadeau–Bengio corrected resampled t-test.",
    ])
    c = comp.sort_values("cv_accuracy")
    a = p.ax(MAIN_X + 1.55, p.y + 0.1, MAIN_W - 1.85, 2.6)
    a.barh(c["model"], c["cv_accuracy"], xerr=c["cv_std"], height=0.58,
           color=[ACCENT if m == card["model"] else "#B9CCC9" for m in c["model"]],
           error_kw={"lw": 0.7, "capsize": 2, "ecolor": MID})
    a.axvline(0.95, ls="--", lw=0.7, color=MID)
    a.set_xlim(0.90, 0.985)
    a.tick_params(labelsize=7)
    a.set_xlabel("patient-grouped CV accuracy (10 folds)", fontsize=7)
    for yv, (_, r) in enumerate(c.iterrows()):
        a.text(r["cv_accuracy"] + r["cv_std"] + 0.001, yv, f"{r['cv_accuracy']:.2%}", va="center",
               fontsize=6.5, color=INK)
    p.note("Frozen model", "RF", p.y + 0.1,
           f"Random Forest · CV {card['cv_accuracy_mean']:.2%} ± {card['cv_accuracy_std']:.2%}")
    p.note("vs. stacking", f"p = {card['best_other']['p_value']:.2f}", p.y + 1.25,
           "+0.01 % for stacking — a statistical tie")
    p.y += 3.15
    p.para(
        "Random Forest and stacking tied (corrected t-test p = 0.89), so the simpler, faster and "
        "more explainable Random Forest was frozen — 300 trees, max depth 30, at least two samples "
        "per leaf, 20 % of features per split, balanced class weights. The SVM, the other "
        "required model, reached "
        f"{comp.set_index('model').at['SVM (RBF)', 'cv_accuracy']:.2%}. A decision threshold tuned "
        "on out-of-fold probabilities improved accuracy by less than 0.1 %, so it stayed at 0.5. "
        "The frozen model, its hash and every parameter are recorded in model_card.json before the "
        "test set was opened.")
    p = doc.page("5 · Machine learning")
    p.h2("What the frozen forest relies on")
    p.para("Permutation importance asks how much accuracy drops when a feature's values are "
           "shuffled; it was measured on held-out training folds, never on the test set. Because "
           "many features are correlated, whole families were also shuffled together, and each "
           "family was removed and the forest refitted.")
    top = perf.head(15).iloc[::-1]
    a2 = p.ax(MAIN_X + 1.5, p.y + 0.05, MAIN_W - 1.8, 2.6)
    a2.barh(top["feature"], top["importance"], xerr=top["std"], color=SHELL, height=0.6,
            error_kw={"lw": 0.6, "ecolor": MID})
    a2.tick_params(labelsize=6.8)
    a2.set_xlabel("accuracy drop, one feature shuffled", fontsize=7)
    p.note("Single features", "small", p.y + 0.05, "correlated features stand in for each other")
    p.y += 3.15
    g = fam.iloc[::-1]
    lw_ = 1.95  # label column
    cw_ = (MAIN_W - lw_ - 0.6) / 2
    for k, (vals, title, color) in enumerate((
            (g["importance"], "shuffled in the frozen model", SHELL),
            (g["family"].map(drop["drop"]), "removed and refitted", ACCENT))):
        a3 = p.ax(MAIN_X + lw_ + k * (cw_ + 0.25), p.y + 0.2, cw_, 1.9)
        a3.barh(g["family"], vals, color=color, height=0.55)
        a3.set_title(title, fontsize=7, loc="left", color=INK)
        a3.tick_params(labelsize=6.6)
        a3.set_xlabel("accuracy drop", fontsize=6.6)
        if k:
            a3.set_yticks([])
        for yv, v in enumerate(vals):
            a3.text(v, yv, f" {v:.4f}", va="center", fontsize=6, color=MID)
        a3.set_xlim(0, max(vals) * 1.35)
        a3.set_xticks([0, max(vals) / 2, max(vals)], ["0", f"{max(vals) / 2:.3g}", f"{max(vals):.3g}"])
    p.note("Families", "histograms", p.y, "carry the frozen model's decisions")
    p.y += 2.7  # room for the x-axis labels above the caption
    p.caption("Permutation importance per feature family (whole family shuffled together) and "
              "drop-family refit, both on held-out training folds. The frozen forest routes its "
              "decisions through the LAB colour histograms — shuffling them collapses it to chance "
              "— but a forest refitted without them loses only ~0.3 %: the information is "
              "redundant across families. The flip side: the frozen model is sensitive to stain "
              "shifts that move pixels across histogram bins (see section 8).")


def s6_results(doc: Report) -> None:
    doc.mark("6", "Results on unseen patients")
    p = doc.page("6 · Results")
    p.h1("6", "Results on unseen patients", "The one-time test")
    p.para(f"The frozen model was evaluated exactly once on the {metrics['n_test']:,} cells of the "
           f"{metrics['n_test_patients']} test patients, under a lock file that blocks any second "
           "run. The confidence interval resamples whole patients (10,000 bootstrap draws), since "
           "cells of one patient are correlated.")
    y = p.y + 0.1
    p.text(MAIN_X, y, f"{ACC:.1%}", 64, weight="bold", color=SHELL)
    p.text(MAIN_X, y + 1.05, "Test accuracy", 8, color=SOFT, weight="bold")
    # CI bar
    a = p.ax(MAIN_X + 3.0, y + 0.25, MAIN_W - 3.3, 0.55)
    a.plot([LO, HI], [0, 0], color=INK, lw=2.4, solid_capstyle="butt")
    a.plot([ACC], [0], "o", color=INK, ms=6)
    a.axvline(0.95, color=MID, ls="--", lw=0.7)
    a.set_xlim(0.94, 0.985)
    a.set_yticks([])
    a.spines["left"].set_visible(False)
    a.tick_params(labelsize=6.5)
    a.text(0.9495, 0.12, "target 95 %", fontsize=6.3, color=MID, ha="right")
    p.text(MAIN_X + 3.0, y + 1.12, f"95 % CI {LO:.1%} – {HI:.1%}, patient bootstrap", 6.6, color=MID)
    p.y = y + 1.45
    for k, (lab, v) in enumerate([("Sensitivity", metrics["sensitivity"]),
                                  ("Specificity", metrics["specificity"]),
                                  ("Precision", metrics["precision"]),
                                  ("CV accuracy (train)", metrics["cv_accuracy_train"])]):
        x = MAIN_X + k * (MAIN_W / 4)
        p.text(x, p.y, f"{v:.1%}", 15, weight="bold")
        p.text(x, p.y + 0.32, lab, 7, color=MID)
    p.y += 0.75
    p.rule(p.y, MAIN_X, W - MR)
    p.y += 0.25
    cm = metrics["confusion_matrix"]
    mat = np.array([[cm["tn"], cm["fp"]], [cm["fn"], cm["tp"]]])
    a = p.ax(MAIN_X + 0.6, p.y + 0.25, 1.9, 1.9)
    a.imshow(mat, cmap=theme.SEQUENTIAL, vmin=0, vmax=mat.max() * 1.15)
    for i in range(2):
        for j in range(2):
            a.text(j, i, f"{mat[i, j]:,}", ha="center", va="center", fontsize=11, weight="bold",
                   color=PAPER if mat[i, j] > 1000 else INK)
    a.set_xticks([0, 1], ["Uninfected", "Parasitized"], fontsize=6.8)
    a.set_yticks([0, 1], ["Uninfected", "Parasitized"], fontsize=6.8)
    a.set_xlabel("predicted", fontsize=7)
    a.set_ylabel("true", fontsize=7)
    p.text(MAIN_X, p.y, "Confusion matrix", 7.5, color=SOFT, weight="bold")
    per = pred.groupby("patient_id")["correct"].mean().sort_values()
    b = p.ax(MAIN_X + 3.0, p.y + 0.25, MAIN_W - 3.3, 1.9)
    b.bar(range(len(per)), per.to_numpy(), color=ACCENT, width=0.75)
    b.axhline(ACC, color=INK, lw=0.8, ls="--")
    b.set_ylim(0.85, 1.005)
    b.set_xticks([])
    b.tick_params(labelsize=6.5)
    b.set_xlabel("41 test patients, sorted", fontsize=7)
    p.text(MAIN_X + 3.0, p.y, "Accuracy per test patient", 7.5, color=SOFT, weight="bold")
    p.note("Missed infections", f"{cm['fn']}", p.y + 0.1, "parasitized cells called uninfected")
    p.note("False alarms", f"{cm['fp']}", p.y + 1.2, "uninfected cells called parasitized")
    p.y += 2.65
    p.para(f"The test accuracy is slightly above the cross-validated estimate "
           f"({metrics['cv_accuracy_train']:.1%}) and well inside its interval, so there is no sign "
           f"of overfitting to the training patients. The lower end of the interval, {LO:.1%}, is "
           "above the 95 % target. Errors are not spread evenly: the hardest patient reaches "
           f"{per.iloc[0]:.1%}, and missed infections ({cm['fn']}) outnumber false alarms "
           f"({cm['fp']}) — the clinically more costly error, and the first thing to improve.")


def s7_failures(doc: Report) -> None:
    doc.mark("7", "Failure cases")
    p = doc.page("7 · Failure cases")
    p.h1("7", "Failure cases", f"{len(fa)} misclassified cells")
    p.para(
        "For every misclassified test cell the pipeline was re-run, the eight masks kept, and the "
        "features that misled the model identified: important features (by permutation importance "
        "on training folds) whose value sits on the predicted class's side of the midpoint between "
        "the two class medians of the training data. A failure type and a written reason follow "
        "from simple, documented rules whose cut-offs come from training data.")
    kinds = (fa.assign(kind=np.where(fa["label"] == 1, "Missed infection", "False alarm"))
             .groupby(["kind", "category"]).size().rename("n").reset_index()
             .sort_values(["kind", "n"], ascending=[False, False]))
    a = p.ax(MAIN_X + 2.6, p.y + 0.05, MAIN_W - 2.9, 2.3)
    lab = [f"{c}" for c in kinds["category"]][::-1]
    a.barh(lab, kinds["n"].to_numpy()[::-1],
           color=[PAR if k == "Missed infection" else UNI for k in kinds["kind"]][::-1],
           height=0.6)
    a.tick_params(labelsize=6.6)
    for yv, v in enumerate(kinds["n"].to_numpy()[::-1]):
        a.text(v + 1, yv, str(v), va="center", fontsize=6.5)
    a.set_xlabel("cells (ochre: missed infections · blue: false alarms)", fontsize=6.6)
    p.note("Missed infections", str(N_FN), p.y + 0.05, "parasitized → uninfected")
    p.note("False alarms", str(N_FP), p.y + 1.1, "uninfected → parasitized")
    p.note("Label re-check", str(int(fa["label_recheck"].sum())), p.y + 2.15,
           "confident errors worth an expert look")
    p.y += 2.65
    p.h2("Why the model fails")
    p.bullets([
        (f"No purple spot found ({(fa['category'] == 'missed parasite: no purple spot found').sum()} "
        "missed infections). Faint or early ring stages, or parasites outside the eroded mask: "
        "with zero spots the cell looks healthy."),
        (f"Spot too small or faint ({(fa['category'] == 'missed parasite: spot too small or faint').sum()}). "
        "A spot was found but its area and contrast are below a typical infection."),
        (f"Purple object on or attached to the cell "
        f"({(fa['category'] == 'false spot: purple object on or attached to the cell').sum()} false "
        "alarms). Stain precipitate, platelets or debris look like chromatin to a colour rule."),
        (f"Dark object on the cell edge ({(fa['category'] == 'false spot: on the cell edge').sum()}). "
        "Rims, folds and neighbouring cells touching the border."),
        ("Possible label errors. Many confident errors look exactly like the other class — an "
        "independent relabelling of this dataset found mislabelled cells (Fuhad et al. 2020; "
        "Chakradeo, Delves & Titarenko 2020). They are flagged, not relabelled."),
    ])
    # example cards
    picks = fa.groupby("category", group_keys=False).head(1).head(7)
    q = doc.page("7 · Failure cases")
    q.h2("Representative failures, one per type", x=ML)
    for _, r in picks.iterrows():
        q = card_(doc, q, r, big=True)
    q.caption("Every one of the 188 cells is in the appendix; full eight-panel figures are in the "
              "notebook and ml/outputs/figures/failures/.", x=ML, w=FULL_W)


def card_(doc: Report, p: Page, r: pd.Series, big: bool = False) -> Page:
    """One failure: original, opened purple mask (+ components), verdict and reason.

    Big cards print the full written reason; compact (appendix) cards print its first sentence
    plus the features that misled the model. Returns the page the card ended on.
    """
    s = 0.95 if big else 0.62
    tx = ML + (3 if big else 2) * (s + 0.06) + 0.12
    tw = W - MR - tx
    if big:
        body, size = r["reason"], 7.1
    else:
        # first sentence; never split inside "e.g." (next sentence starts with a capital)
        first = re.split(r"(?<=[a-z0-9)%])\.\s+(?=[A-Z])", r["reason"], maxsplit=1)[0].rstrip(".") + "."
        misled = r["misleading_features"] if isinstance(r["misleading_features"], str) else ""
        body, size = first + (f" Misled by: {misled}." if misled else ""), 6.4
    cpl = max(20, int(tw * 72 / (size * 0.6)))
    n_lines = sum(len(textwrap.wrap(b, cpl)) or 1 for b in body.split("\n"))
    hgt = max(s, (0.36 if big else 0.32) + n_lines * size * 1.28 / 72) + (0.22 if big else 0.16)
    if p.y + hgt > H - MB - 0.05:
        p = doc.page(p.section)
        p.y += 0.05
    res = pipeline.run(pipeline.read_image(str(RAW / r["path"])))
    y = p.y
    p.image(res.original[..., ::-1], ML, y, s, s)
    p.image(res.opened_mask, ML + s + 0.06, y, s, s, cmap="gray")
    if big:
        p.image(viz.label_image(res.labels), ML + 2 * (s + 0.06), y, s, s)
    true = "Parasitized" if r["label"] == 1 else "Uninfected"
    predicted = "Uninfected" if r["label"] == 1 else "Parasitized"
    p.text(tx, y, f"{true} → {predicted} · p = {r['proba_parasitized']:.2f} · {r['patient_id']}"
           + (" · label re-check" if r["label_recheck"] else ""),
           6.2 if not big else 6.6, color=MID, weight="bold")
    p.text(tx, y + 0.16, r["category"], 7.4 if not big else 7.8, weight="bold")
    p.para(body, x=tx, w=tw, size=size, family=SANS, color=INK, y=y + (0.36 if big else 0.32),
           lead=1.28)
    p.y = y + hgt
    p.rule(p.y - 0.09, ML, W - MR, lw=0.35)
    return p


def s8_improve(doc: Report) -> None:
    doc.mark("8", "What we would improve")
    p = doc.page("8 · Improvements")
    p.h1("8", "What we would improve", "Next steps")
    items = [
        ("Stain robustness", ("The frozen forest leans on fixed-range LAB histograms. Per-slide "
         "stain normalisation (Reinhard/Macenko-style, in NumPy) or histogram ranges relative to "
         "each cell's own median would make it less sensitive to stain shifts.")),
        ("Faint and early ring stages", (f"{(fa['category'] == 'missed parasite: no purple spot found').sum()} "
         "missed infections had no purple spot at all. A second, softer detector — black top-hat (dark detail on a bright cell) or "
         "local contrast on L* — could recover small, pale chromatin dots.")),
        ("Objects on the edge", ("Platelets and white-cell fragments touching the cell cause false "
         "alarms. A location and shape test (distance from the cell centre, convexity defects of "
         "the cell mask) could reject them.")),
        ("Label noise", (f"{int(fa['label_recheck'].sum())} confident errors are flagged for an "
         "expert re-check. Relabelling them, or training on a cleaned set, would give a fairer "
         "estimate and possibly a better model.")),
        ("Patient-level decisions", ("Errors cluster in a few patients. In practice many cells per "
         "patient are read; aggregating cell predictions into a patient decision with a count "
         "threshold is closer to clinical use.")),
        ("Missed infections first", ("Missed infections are the costlier error. The decision "
         "threshold could be chosen for a target sensitivity instead of accuracy — tuned on "
         "training folds only.")),
    ]
    for k, (t, d) in enumerate(items):
        y = p.y
        p.text(ML, y, f"{k + 1:02d}", 18, weight="bold")
        p.text(MAIN_X, y + 0.02, t, 11, weight="bold")
        p.y = y + 0.32
        p.para(d)
        p.y += 0.12
        p.rule(p.y - 0.08, MAIN_X, W - MR, lw=0.4)
    p.y += 0.2
    p.h2("Reproducibility")
    p.table(["Item", "Value"], [
        ["Pipeline + features", (f"features_version {features.FEATURES_VERSION}, config hash "
         f"{card['features_config_hash']}")],
        ["Frozen model", f"{card['model']}, sha256 {card['sha256'][:16]}…, threshold {card['threshold']}"],
        ["Split", "ml/outputs/split.csv (StratifiedGroupKFold, seed 42), locked"],
        ["Test evaluation", f"once, {metrics['evaluated_at'][:10]}, TEST_EVALUATED.lock"],
        ["Software", (f"Python {card['versions']['python']}, scikit-learn {card['versions']['sklearn']}, "
         "OpenCV, scikit-image, NumPy, SciPy, pandas, Matplotlib")],
    ], [1.6, MAIN_W - 1.6], bold_first=False)


def references(doc: Report) -> None:
    p = doc.page("References")
    p.text(ML, p.y, "References", 21, weight="bold")
    p.y += 0.6
    refs = [
        ("Rajaraman S. et al. Pre-trained convolutional neural networks as feature extractors toward "
        "improved malaria parasite detection in thin blood smear images. PeerJ 6:e4568 (2018) — the "
        "dataset's source paper (we use the data only, not its methods)."),
        "NIH / Kaggle: Cell Images for Detecting Malaria, iarunava/cell-images-for-detecting-malaria.",
        ("Poostchi M. et al. Image analysis and machine learning for detecting malaria. Transl. Res. "
        "194:36–55 (2018), PMC5840030."),
        ("Tek F. B., Dempster A. G., Kale I. Computer vision for microscopy diagnosis of malaria. "
        "Malaria Journal 8:153 (2009)."),
        ("Tek F. B., Dempster A. G., Kale I. Adaptive gray world-based color normalization of thin "
        "blood film images. arXiv:1607.04032 (2016) — colour normalisation of thin smears."),
        ("Horobin R. W. How Romanowsky stains work and why they remain valuable. Biotech. Histochem. "
        "86(1):36–51 (2011)."),
        "Otsu N. A threshold selection method from gray-level histograms. IEEE Trans. SMC 9(1) (1979).",
        ("Haralick R. M. et al. Textural features for image classification. IEEE Trans. SMC 3(6) "
        "(1973) — GLCM.  Ojala T. et al. Multiresolution gray-scale and rotation invariant texture "
        "classification with local binary patterns. IEEE TPAMI 24(7) (2002) — LBP."),
        "Breiman L. Random forests. Machine Learning 45:5–32 (2001).",
        ("Nadeau C., Bengio Y. Inference for the generalization error. Machine Learning 52:239–281 "
        "(2003) — corrected resampled t-test."),
        ("Cawley G. C., Talbot N. L. C. On over-fitting in model selection and subsequent selection "
        "bias in performance evaluation. JMLR 11:2079–2107 (2010)."),
        ("scikit-learn: Permutation feature importance; Permutation importance vs. MDI "
        "(scikit-learn.org/stable/modules/permutation_importance.html)."),
        ("Fuhad K. M. F. et al. Deep learning based automatic malaria parasite detection from blood "
        "smear and its smartphone based application. Diagnostics 10(5):329 (2020) — reports "
        "mislabelled samples in this dataset."),
        ("Chakradeo K., Delves M., Titarenko S. Malaria dataset (thin blood smear, updated) — "
        "relabelled by M. Delves. IEEE DataPort (2020), doi:10.21227/mrgx-rh96."),
    ]
    for k, r in enumerate(refs):
        p.text(ML, p.y, f"[{k + 1}]", 8, color=MID, weight="bold")
        p.para(r, x=ML + 0.4, w=FULL_W - 0.4, size=8.3, after=0.1)


def appendix(doc: Report) -> None:
    doc.mark("A", "Appendix — every misclassified cell")
    for kind, df in (("Missed infections", fa[fa["label"] == 1]), ("False alarms", fa[fa["label"] == 0])):
        p = doc.page("Appendix · every misclassified cell")
        if kind == "Missed infections":
            p.h1("A", "Every misclassified cell", "Appendix")
        p.h2(f"{kind} ({len(df)}) — original · opened purple mask · type · reason", x=ML)
        if kind == "Missed infections":
            p.caption("Each card: the cell, its opened purple mask, the failure type, the first "
                      "sentence of the written reason and the features that misled the model "
                      "(value; typical value of the true class; typical value of the predicted "
                      "class, from training data). The complete reasons and eight-panel figures are "
                      "in the notebook and ml/report/failure_analysis.md.", x=ML, w=FULL_W)
        for _, r in df.iterrows():
            p = card_(doc, p, r)


def audit(pages: list[Page], tol_pt: float = 1.5) -> list[str]:
    """Layout QA: every text must stay inside the page margins (measured after rendering)."""
    from matplotlib.backends.backend_agg import FigureCanvasAgg

    issues = []
    for k, pg in enumerate(pages, 1):
        for ax in pg.fig.axes:  # drop ticks outside the view (never drawn, but measured)
            lo, hi = sorted(ax.get_xlim())
            ticks = [v for v in ax.get_xticks() if lo - 1e-12 <= v <= hi + 1e-12]
            ax.set_xticks(ticks, [lab.get_text() for lab, v in zip(ax.get_xticklabels(),
                                                                    ax.get_xticks(), strict=True)
                                  if lo - 1e-12 <= v <= hi + 1e-12] or None)
        canvas = FigureCanvasAgg(pg.fig)
        canvas.draw()
        r = canvas.get_renderer()
        dpi = pg.fig.dpi
        right, left = (W - MR) * dpi + tol_pt * dpi / 72, ML * dpi - tol_pt * dpi / 72
        for t in pg.fig.findobj(matplotlib.text.Text):
            if not t.get_visible() or not t.get_text().strip():
                continue
            bb = t.get_window_extent(r)
            if bb.x1 > right or bb.x0 < left - 0.3 * dpi:
                issues.append(f"p{k:02d}: {(bb.x1 - right) * 72 / dpi:+.1f}pt '{t.get_text()[:50]}'")
    return issues


def main() -> None:
    doc = Report()
    cover(doc)
    toc_slot = doc.page("Contents")  # placeholder, rebuilt below once page numbers are known
    for build in (s1_problem, s2_pipeline, s3_steps, s4_features, s5_ml, s6_results, s7_failures,
                  s8_improve):
        build(doc)
    doc.mark("R", "References")
    references(doc)
    appendix(doc)
    # rebuild the contents page with real page numbers
    i = doc.pages.index(toc_slot)
    saved_n, doc.n = doc.n, 1
    new = contents(doc, doc.toc)
    doc.pages.pop()  # contents() appended it at the end
    doc.pages[i] = new
    doc.n = saved_n
    with PdfPages(PDF, metadata={"Title": "PlasmoLens — malaria detection with classical image processing",
                                 "Subject": "Single-cell malaria classification; failure analysis",
                                 "Keywords": "malaria, image processing, scikit-learn, random forest"}) as pdf:
        for pg in doc.pages:
            pdf.savefig(pg.fig)
    issues = audit(doc.pages)
    print(f"layout audit: {len(issues)} text(s) outside the margins")
    for issue in issues:
        print("  ", issue)
    if (prev := os.environ.get("REPORT_PREVIEW_DIR")):  # PNG previews for visual review
        Path(prev).mkdir(parents=True, exist_ok=True)
        for k, pg in enumerate(doc.pages, 1):
            pg.fig.savefig(Path(prev) / f"page_{k:02d}.png", dpi=70)
    print(f"wrote {PDF.relative_to(ROOT)} ({len(doc.pages)} pages, {PDF.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
