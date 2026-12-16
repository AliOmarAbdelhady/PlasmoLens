"""Generate THE project notebook (RULES.md §7.1) from source, so it is reviewable in git.

Sections, in the required order: Data loading → Preprocessing → Segmentation → Features → ML →
Results. The notebook imports the pipeline from ``ml/src/plasmolens`` (never re-implements it)
and reads the frozen model and the saved one-time test results — it never re-evaluates the
test set (R7).

Sources: nbformat API https://nbformat.readthedocs.io/en/latest/api.html ; executing with
nbconvert https://nbconvert.readthedocs.io/en/latest/usage.html and nbclient
https://nbclient.readthedocs.io/en/stable/client.html .

Run:  uv run python ml/tools/make_notebook.py
      uv run jupyter nbconvert --to notebook --execute --inplace \
          --ExecutePreprocessor.timeout=1200 ml/notebooks/plasmolens.ipynb
"""

from __future__ import annotations

from pathlib import Path

import nbformat as nbf

OUT = Path(__file__).resolve().parents[1] / "notebooks/plasmolens.ipynb"
cells: list = []


def md(s: str) -> None:
    cells.append(nbf.v4.new_markdown_cell(s.strip()))


def code(s: str) -> None:
    cells.append(nbf.v4.new_code_cell(s.strip()))


# ───────────────────────────────────────────────────────────────────────── title
md("""
# PlasmoLens — malaria detection in single red-blood-cell images

**Task.** Decide whether one thin-smear red blood cell is **Parasitized** or **Uninfected**, show the
misclassified cells and explain why each one failed.

**Method.** Classical image processing + scikit-learn only — no deep learning, no pretrained models,
no raw pixels as model input (RULES.md R1–R5). The classifier sees only features we compute:

`raw image → enhancement → segmentation → clean-up → feature extraction → simple ML → decision`

**Honest evaluation.** Patients are split 80/20 *before anything else*; the 41 test patients were used
**exactly once**, at the very end, with the frozen model (R7). This notebook *reads* that single result;
it never re-evaluates the test set.

All pipeline code lives in `ml/src/plasmolens/` and is imported here — the website and mobile app call
the same code.
""")
code("""
import hashlib
import json
from pathlib import Path

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from IPython.display import Markdown, display

from plasmolens import data, features, pipeline, viz

ROOT = Path.cwd().resolve()
ROOT = next(p for p in (ROOT, *ROOT.parents) if (p / "pnpm-workspace.yaml").is_file() and (p / "ml/pyproject.toml").is_file())
RAW = ROOT / "ml/data/raw/cell_images"
OUT = ROOT / "ml/outputs"
pd.set_option("display.max_colwidth", 120)
plt.rcParams.update({"figure.dpi": 110, "axes.spines.top": False, "axes.spines.right": False})

def show(path, title=None, ax=None):
    ax = ax or plt.gca()
    ax.imshow(pipeline.read_image(str(RAW / path))[..., ::-1]); ax.axis("off")
    if title: ax.set_title(title, fontsize=8)
""")

# ───────────────────────────────────────────────────────────────── 1. data loading
md("""
## 1. Data loading

**Dataset:** *Cell Images for Detecting Malaria* (NIH / Kaggle `iarunava/cell-images-for-detecting-malaria`):
27,558 segmented cell images from Giemsa-stained thin blood smears of 200 patients. Labels come from the
folder name only (RULES.md §4).

**Patient-grouped split.** Cells from one patient look alike (same smear, same stain), so a random split
would leak patients into the test set and inflate accuracy. The split (`ml/outputs/split.csv`, committed
and locked) uses `StratifiedGroupKFold`: 20 % of *patients* are test, the rest train with 5 grouped
cross-validation folds.
""")
code("""
split = data.load_split(OUT / "split.csv")
data.validate_split(split)
print(f"{len(split):,} images, {split.patient_id.nunique()} patients")
summary = (split.assign(label=split.label.map({0: "Uninfected", 1: "Parasitized"}))
           .groupby(["split", "label"]).agg(images=("filename", "size"), patients=("patient_id", "nunique")))
display(summary)
both = set(split[split.split == "train"].patient_id) & set(split[split.split == "test"].patient_id)
print("patients in both train and test:", len(both))
""")
code("""
train = split[split.split == "train"]
ex = pd.concat([train[train.label == 1].sample(6, random_state=1), train[train.label == 0].sample(6, random_state=1)])
fig, axes = plt.subplots(2, 6, figsize=(11, 4))
for ax, (_, r) in zip(axes.ravel(), ex.iterrows()):
    show(r.path, f"{'Parasitized' if r.label else 'Uninfected'}\\n{r.patient_id}", ax)
fig.suptitle("Training examples (top: parasitized, bottom: uninfected)"); plt.tight_layout(); plt.show()
sizes = np.array([pipeline.read_image(str(RAW / p)).shape[:2] for p in train.sample(500, random_state=0).path])
print("image size (h × w) on 500 training cells: median", np.median(sizes, 0), "min", sizes.min(0), "max", sizes.max(0))
""")

# ──────────────────────────────────────────────────────────────── 2. preprocessing
md("""
## 2. Preprocessing — colour normalisation (Gray World)

Smears differ in stain intensity and illumination. **Gray World** white balance scales each colour channel so
the image's channel means become equal, which removes most of the slide-to-slide colour cast before we
threshold colours. The black background scales every channel by the same factor, so it does not bias the
correction.
""")
code("""
cells = {"parasitized": train[train.label == 1].sample(1, random_state=7).path.item(),
         "uninfected": train[train.label == 0].sample(1, random_state=7).path.item()}
fig, axes = plt.subplots(2, 4, figsize=(12, 5.5))
for row, (name, p) in zip(axes, cells.items()):
    img = pipeline.read_image(str(RAW / p)); enh = pipeline.enhance_gray_world(img)
    fg = img.sum(2) > 0
    row[0].imshow(img[..., ::-1]); row[0].set_title(f"{name}: original")
    row[1].imshow(enh[..., ::-1]); row[1].set_title("enhanced (Gray World)")
    for ax, im, t in ((row[2], img, "channel histogram before"), (row[3], enh, "after")):
        for c, col in zip(range(3), "bgr"):
            ax.hist(im[..., c][fg], bins=50, histtype="step", color=col)
        ax.set_title(t)
    for ax in row[:2]: ax.axis("off")
plt.tight_layout(); plt.show()
""")

# ───────────────────────────────────────────────────────────────── 3. segmentation
md("""
## 3. Segmentation and clean-up

The required steps (RULES.md §5), each shown below:

1. **Cell mask** — Otsu threshold on the grey image separates the cell from the black background; the largest
   component is kept and holes are filled.
2. **Eroded mask** — a small erosion (5×5 ellipse) removes the cell border, where dark rims would look like
   parasites. The image frame counts as background, so cells touching the frame are trimmed too.
3. **Purple mask** — parasite chromatin stains dark purple. In **CIELAB** we keep pixels *inside the eroded
   mask* that are much darker (L\\*), bluer (lower b\\*) and more magenta (higher a\\*) than the cell's own
   median, using robust MAD units, so the rule adapts to each cell's stain.
4. **Opening** — a 3×3 morphological opening removes isolated noise pixels.
5. **Connected components** — each remaining blob is a candidate parasite spot; blobs < 8 px are dropped.
6. **Edges** — Canny edges inside the cell, used for a texture feature.

The thresholds (`k_dark`, `k_blue`, `k_red`, `min_spot_area`) were tuned by grouped cross-validation on
4,000 **training** cells only (`ml/scripts/tune_segmentation.py`).
""")
code("""
cfg = pipeline.PipelineConfig()
best = json.loads((OUT / "tuning/best_config.json").read_text())
print("pipeline config:", cfg)
print(f"tuning: grouped-CV balanced accuracy of spot features {best['cv_bal_acc']:.4f} ± {best['cv_std']:.4f} "
      f"on {best['n_train_images']} training cells")
""")
code("""
img = pipeline.read_image(str(RAW / cells["parasitized"]))
enh = pipeline.enhance_gray_world(img)
cell = pipeline.segment_cell(enh)
eroded = pipeline.erode_mask(cell, cfg)
lab = pipeline.to_lab(enh)
purple = pipeline.purple_mask(lab, eroded, cfg)
opened = pipeline.open_mask(purple, cfg)
labels, areas = pipeline.label_spots(opened, cfg)
edges = pipeline.edge_map(enh, eroded, cfg)
steps = [("original", img[..., ::-1]), ("enhanced", enh[..., ::-1]), ("cell mask (Otsu)", cell),
         ("eroded mask", eroded), ("purple mask (LAB, inside eroded)", purple), ("opened mask", opened),
         ("edges (Canny)", edges), (f"components: {len(areas)} spot(s)", viz.label_image(labels))]
fig, axes = plt.subplots(2, 4, figsize=(12, 6.5))
for ax, (t, im) in zip(axes.ravel(), steps):
    ax.imshow(im, cmap="gray" if im.ndim == 2 else None, interpolation="nearest"); ax.set_title(t, fontsize=9); ax.axis("off")
fig.suptitle("One parasitized training cell, step by step"); plt.tight_layout(); plt.show()
print("spot areas (px):", areas.tolist())
""")
md("The same eight steps through `pipeline.run()` for more training cells — top three parasitized, bottom three uninfected:")
code("""
demo = pd.concat([train[train.label == 1].sample(3, random_state=3), train[train.label == 0].sample(3, random_state=3)])
fig, axes = plt.subplots(len(demo), 8, figsize=(16, 2.2 * len(demo)))
for row, (_, r) in zip(axes, demo.iterrows()):
    viz.draw_steps(row, pipeline.run(pipeline.read_image(str(RAW / r.path))), fontsize=7)
    row[0].text(-0.08, 0.5, "Parasitized" if r.label else "Uninfected", transform=row[0].transAxes,
                rotation=90, va="center", ha="right", fontsize=8)
plt.tight_layout(); plt.show()
""")

# ───────────────────────────────────────────────────────────────────── 4. features
md("""
## 4. Feature extraction

`features.extract()` turns the masks into **88 hand-crafted numbers** — never pixels (R4). The required set
(RULES.md §6) — `n_spots`, `spot_area_ratio`, `largest_spot_area`, `mean_<ch>`, `std_<ch>`, `darkest_value`,
`hist_<space>_<ch>_<bin>` — plus documented extras: spot contrast and shape, colour percentiles, circular hue,
GLCM and LBP texture (scikit-image) and cell shape. All 27,558 images are in
`ml/outputs/features/features.csv` (one row per image, filename ID, label).
""")
code("""
res = pipeline.run(pipeline.read_image(str(RAW / cells["parasitized"])))
f = features.extract(res)
print(len(f), "features for one cell; the required ones:")
display(pd.Series({k: f[k] for k in ["n_spots", "spot_area_ratio", "largest_spot_area", "mean_lab_L", "std_lab_L",
                                      "darkest_value", "hist_lab_a_5"]}).to_frame("value"))
""")
code("""
feat = pd.read_csv(OUT / "features/features.csv")
meta = json.loads((OUT / "features/features_meta.json").read_text())
cols = [c for c in feat.columns if c not in ["filename", "path", "patient_id", "split", "cv_fold", "label"]]
print(feat.shape, "| features:", len(cols), "| NaN:", int(feat[cols].isna().sum().sum()), "| config hash:", meta["config_hash"])
display(feat.head(3))
# Reproducibility: recompute 40 random rows from the images and compare with the CSV.
chk = feat.sample(40, random_state=0)
re = pd.DataFrame([features.extract(pipeline.run(pipeline.read_image(str(RAW / p)))) for p in chk.path])[cols]
print("max |recomputed − csv| over 40 cells:", float(np.abs(re.to_numpy() - chk[cols].to_numpy()).max()))
""")
md("**Feature table** — what every feature means and why it helps (also in `ml/report/feature_table.md`):")
code("""
table = pd.DataFrame([(c, *features.describe(c)) for c in cols], columns=["feature", "meaning", "why it helps"])
with pd.option_context("display.max_rows", 100):
    display(table)
""")
md("How the key features separate the classes on **training** cells:")
code("""
tr = feat[feat.split == "train"]
keys = ["n_spots", "spot_area_ratio", "darkest_value", "std_lab_a", "hist_lab_a_5", "glcm_contrast"]
fig, axes = plt.subplots(1, len(keys), figsize=(15, 3.2))
for ax, k in zip(axes, keys):
    ax.boxplot([tr.loc[tr.label == 0, k], tr.loc[tr.label == 1, k]], showfliers=False)
    ax.set_xticks([1, 2], ["Uninf.", "Paras."]); ax.set_title(k, fontsize=9)
plt.tight_layout(); plt.show()
""")

# ─────────────────────────────────────────────────────────────────────────── 5. ML
md("""
## 5. Machine learning

All of this uses **training patients only** (`ml/scripts/train_models.py`):

* **Stage A — tuning:** each R5 classifier's hyper-parameters searched with patient-grouped 5-fold CV (repeat seed 0).
* **Stage B — comparison:** every tuned candidate re-scored on two *new* patient-grouped partitions (seeds 1, 2
  → 10 folds) to avoid selection optimism. Ensembles are built only from R5 models; the SVM inside voting is
  calibrated on patient-grouped folds, stacking uses patient-grouped inner CV.
* **Choice:** the top two are compared with the Nadeau–Bengio corrected resampled t-test. Random Forest tied
  the best score (stacking, +0.0001, p = 0.89), so the simpler, faster and more explainable Random Forest was
  frozen (user decision, `docs/DECISIONS.md`). SVM — the other required model — is trained and reported.
* **Threshold:** tuned on out-of-fold probabilities; it stayed 0.5 (gain < 0.001).

Re-running the training takes ~30 minutes; set `RUN_TRAINING = True` to do so. By default the saved,
reviewed results are loaded.
""")
code("""
RUN_TRAINING = False
if RUN_TRAINING:
    import subprocess
    import sys
    subprocess.run([sys.executable, str(ROOT / "ml/scripts/train_models.py")], check=True)
tuned = json.loads((OUT / "results/tuned_params.json").read_text())
comp = pd.read_csv(OUT / "results/model_comparison.csv")
display(pd.DataFrame({k: [str(v)] for k, v in tuned.items()}, index=["tuned params"]).T)
display(comp[["model", "cv_accuracy", "cv_std"]].round(4))
c = comp.sort_values("cv_accuracy")
fig, ax = plt.subplots(figsize=(8, 3.8))
ax.barh(c.model, c.cv_accuracy, xerr=c.cv_std, color=["#222" if m == "Random Forest" else "#aaa" for m in c.model])
ax.axvline(0.95, ls="--", color="k", lw=0.8); ax.set_xlim(0.9, 0.98)
ax.set_xlabel("patient-grouped CV accuracy (10 folds, training patients)"); ax.set_title("Model comparison (frozen model in black)")
plt.tight_layout(); plt.show()
""")
code("""
card = json.loads((OUT / "models/model_card.json").read_text())
assert hashlib.sha256((OUT / "models/model.joblib").read_bytes()).hexdigest() == card["sha256"]
bundle = joblib.load(OUT / "models/model.joblib")
model = bundle["model"]
print(model)
print({k: card[k] for k in ["model", "threshold", "cv_accuracy_mean", "cv_accuracy_std", "selection", "test_set_used"]})
print("best other:", card["best_other"])
""")
md("""
**What the frozen forest relies on.** Permutation importance on held-out *training* folds (not the test set),
per feature and per feature family, plus a refit without each family (`ml/scripts/failure_analysis.py`):
""")
code("""
fam = pd.read_csv(OUT / "results/permutation_importance_families.csv")
drop = pd.read_csv(OUT / "results/drop_family_importance.csv").set_index("family")
fam["drop when removed (refit)"] = fam.family.map(drop["drop"])
display(fam.rename(columns={"importance": "drop when shuffled"}).round(4))
plt.figure(figsize=(12, 5)); plt.imshow(plt.imread(OUT / "figures/permutation_importance.png")); plt.axis("off"); plt.show()
""")
md("""
Shuffling the LAB colour histograms collapses the frozen forest to chance — it routes most decisions through
them — yet a forest **refitted** without them loses only ~0.3 %: the spot, colour and darkness features carry
almost the same information. The feature *set* is redundant; the *frozen* model leans on the histograms, so a
strong stain shift would hurt it (see *What we would improve*).
""")

# ────────────────────────────────────────────────────────────────────── 6. results
md("""
## 6. Results — the one-time test evaluation

`ml/scripts/evaluate_test.py` ran **once** (user-approved, lock file `TEST_EVALUATED.lock`) on the 5,555 cells
of the 41 unseen test patients. The 95 % confidence interval resamples **whole patients** (10,000 bootstrap
draws), because cells of one patient are correlated.
""")
code("""
m = json.loads((OUT / "results/test_metrics.json").read_text())
lo, hi = m["accuracy_95ci_patient_bootstrap"]
display(Markdown(f"**Test accuracy {m['accuracy']:.2%}** (95 % CI {lo:.2%} – {hi:.2%}) · sensitivity "
                 f"{m['sensitivity']:.2%} · specificity {m['specificity']:.2%} · precision {m['precision']:.2%} · "
                 f"{m['n_test']:,} cells / {m['n_test_patients']} patients · CV on training {m['cv_accuracy_train']:.2%}"))
pred = pd.read_csv(OUT / "results/test_predictions.csv")
cm = pd.crosstab(pred.label.map({0: "Uninfected", 1: "Parasitized"}), pred.pred.map({0: "Uninfected", 1: "Parasitized"}),
                 rownames=["true"], colnames=["predicted"])
fig, (a, b) = plt.subplots(1, 2, figsize=(11, 4))
a.imshow(cm.to_numpy(), cmap="Greys")
for i in range(2):
    for j in range(2):
        a.text(j, i, f"{cm.iat[i, j]:,}", ha="center", va="center", color="w" if cm.iat[i, j] > 1500 else "k", fontsize=13)
a.set_xticks([0, 1], cm.columns); a.set_yticks([0, 1], cm.index); a.set_xlabel("predicted"); a.set_ylabel("true")
a.set_title("Confusion matrix (test)")
per = pred.groupby("patient_id").correct.mean().sort_values()
b.bar(range(len(per)), per.to_numpy(), color="#555"); b.axhline(m["accuracy"], ls="--", color="k", lw=0.8)
b.set_ylim(0.5, 1.01); b.set_xlabel("test patient (sorted)"); b.set_ylabel("accuracy"); b.set_title("Accuracy per test patient")
plt.tight_layout(); plt.show()
print("hardest patients:", per.head(5).round(3).to_dict())
""")
md("""
### Failure analysis — every misclassified cell

For each of the 188 wrong cells, `ml/scripts/failure_analysis.py` re-runs the pipeline (all 8 masks), finds the
**features that misled the model** (important features whose value sits on the predicted class's side, judged
against *training* medians) and writes a reason. Confident errors are flagged for an expert label re-check:
independent groups found mislabelled cells in this dataset (Fuhad et al., *Diagnostics* 2020; relabelled set
by M. Delves — Chakradeo, Delves & Titarenko, IEEE DataPort 2020, doi:10.21227/mrgx-rh96).
""")
code("""
fa = pd.read_csv(OUT / "results/failure_analysis.csv")
fa["kind"] = np.where(fa.label == 1, "missed infection (FN)", "false alarm (FP)")
display(fa.groupby(["kind", "category"]).size().rename("cells").to_frame())
print("flagged for label re-check:", int(fa.label_recheck.sum()), "of", len(fa))
for kind in ["FN", "FP"]:
    plt.figure(figsize=(14, 12 if kind == "FN" else 8))
    plt.imshow(plt.imread(OUT / f"figures/failures_overview_{kind}.png")); plt.axis("off"); plt.show()
""")
md("One representative failure per type in full — masks, misleading features and the written reason:")
code("""
CELLS = OUT / "figures/failures"
if not CELLS.exists() or len(list(CELLS.glob("*.png"))) < len(fa):
    import subprocess
    import sys
    subprocess.run([sys.executable, str(ROOT / "ml/scripts/failure_analysis.py")], check=True)
picks = fa.drop_duplicates("category").head(7)
for fig_name in picks.figure:
    plt.figure(figsize=(17, 5.4)); plt.imshow(plt.imread(CELLS / fig_name)); plt.axis("off"); plt.show()
""")
md("All 188 misclassified cells with their reason (each has its own figure in `ml/outputs/figures/failures/`):")
code("""
with pd.option_context("display.max_rows", 200, "display.max_colwidth", 400):
    display(fa[["figure", "patient_id", "proba_parasitized", "category", "label_recheck", "reason"]]
            .round({"proba_parasitized": 2}))
""")
md("""
## What we would improve

* **Stain robustness.** The frozen forest leans on fixed-range LAB histograms; per-slide stain normalisation
  (e.g. Macenko/Reinhard-style colour normalisation implemented with NumPy) or histogram ranges relative to each
  cell's own median would make it less sensitive to stain shifts.
* **Faint and early ring stages.** 65 missed infections had no purple spot at all; a second, softer detector
  (e.g. local-contrast or top-hat on the L\\* channel) could recover small, pale chromatin dots.
* **Edge objects.** Platelets and white-cell fragments touching the cell edge cause false alarms; a shape /
  location test (convexity defects of the cell mask, distance from the cell centre) could reject them.
* **Label noise.** 72 confident errors are flagged for an expert re-check; relabelling them (or training with
  a cleaned set such as the Delves relabelling) would give a fairer estimate.
* **Patient-level variation.** Errors concentrate in a few patients (one has 43 of 120 misses); reporting a
  per-patient decision (many cells per patient) is closer to how microscopy is used clinically.
""")

nb = nbf.v4.new_notebook(cells=cells, metadata={
    "kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
    "language_info": {"name": "python"}})
OUT.parent.mkdir(parents=True, exist_ok=True)
nbf.write(nb, OUT)
print(f"wrote {OUT} ({len(cells)} cells)")
