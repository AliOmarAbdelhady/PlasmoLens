"""Cell images, dot art, charts data and QR codes. Uses the project pipeline; run from the repo root.

The model is only run on one TRAINING cell. Test-set numbers are read from the saved one-time evaluation (RULES R7).
"""
import json, shutil, sys
from pathlib import Path
import cv2, numpy as np, pandas as pd
from scipy import ndimage as ndi
sys.path.insert(0, "ml/src")
from plasmolens import pipeline, viz
from plasmolens.analysis import Analyzer
from plasmolens.explain import FAMILIES

OUT = Path("claude-banner/assets"); C = OUT / "cells"; C.mkdir(exist_ok=True)
HERO = "C119P80ThinF_IMG_20151002_124345_cell_158.png"
split = pd.read_csv("ml/outputs/split.csv").set_index("filename")
assert split.loc[HERO, "split"] == "train"
src = Path("ml/data/raw/cell_images/Parasitized") / HERO
shutil.copy(src, C / "hero.png")
res = pipeline.run(pipeline.read_image(str(src)))
an = Analyzer.load(Path("ml/outputs/models")).analyse(res.original)

def save(name, img, k=10):
    if img.dtype == bool: img = img.astype(np.uint8) * 255
    if img.ndim == 2: img = cv2.cvtColor(img if img.max() > 1 else img * 255, cv2.COLOR_GRAY2BGR)
    h, w = img.shape[:2]; s = max(h, w); t = np.zeros((s, s, 3), np.uint8); t[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = img
    cv2.imwrite(str(C / f"{name}.png"), cv2.resize(t, None, fx=k, fy=k, interpolation=cv2.INTER_NEAREST))

spots = viz.label_image(res.labels)
for n, i in dict(original=res.original, enhanced=res.enhanced, cell=res.cell_mask, eroded=res.eroded_mask, purple=res.purple_mask, opened=res.opened_mask, edges=res.edges).items(): save("step_" + n, i)
teal = np.zeros_like(res.original); teal[res.opened_mask > 0] = (210, 203, 66); save("step_spots", teal)  # brand teal label colour

# Hero: one vector dot per pixel of the real cell, in its real colour
m = ndi.gaussian_filter((res.cell_mask > 0).astype(float), 2.6); inside = (m > .5) & (res.original.sum(-1) > 150); edge = ndi.distance_transform_edt(inside)
h, w = inside.shape; d = []
for y, x in zip(*np.nonzero(inside)):
    par = res.opened_mask[y, x] > 0
    r = .52 if par else .24 + .23 * min(edge[y, x] / 13, 1)
    b, g, rr = res.original[y, x]
    d.append(f'<circle cx="{x + .5}" cy="{y + .5}" r="{r:.2f}" fill="#{rr:02X}{g:02X}{b:02X}"/>')
ys, xs = np.nonzero(res.opened_mask)
(OUT / "hero.svg.txt").write_text(f'<g>{"".join(d)}</g>')

qr = {"site": "", "microscope": "/studio?tool=microscope", "rewind": "/studio?tool=replay", "live": "/live"}
p = cv2.QRCodeEncoder_Params()
(OUT / "qr").mkdir(exist_ok=True)
for n, path in qr.items():
    p.correction_level = cv2.QRCodeEncoder_CORRECT_LEVEL_M if path else cv2.QRCodeEncoder_CORRECT_LEVEL_Q  # longer links: fewer, larger modules
    q = cv2.QRCodeEncoder.create(p).encode("https://plasmolens.pages.dev" + path) < 128
    yy, xx = np.nonzero(q); q = q[yy.min():yy.max() + 1, xx.min():xx.max() + 1]; s = q.shape[0]; assert q.shape[0] == q.shape[1]
    b = "".join(f"M{x} {y}h1v1h-1z" for y, x in zip(*np.nonzero(q)))
    (OUT / "qr" / f"{n}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 {s + 8} {s + 8}" shape-rendering="crispEdges"><path fill="#fff" d="M-4-4h{s + 8}v{s + 8}h-{s + 8}z"/><path fill="#0E222E" d="{b}"/></svg>'); print(n, s)

F = Path("apps/web/public/failures/steps")
for n, f in {"nospot": "C175P136NThinF_IMG_20151127_142009_cell_211", "faint": "C118P79ThinF_IMG_20151002_110834_cell_137", "object": "C157P118ThinF_IMG_20151115_163611_cell_9", "edge": "C77P38ThinF_IMG_20150602_112011_cell_68"}.items():
    for s in ("original", "opened_mask"): save(f"fail_{n}_{s}", cv2.imread(str(F / f"{f}_{s}.png")), 8)

card = json.loads(Path("ml/outputs/models/model_card.json").read_text())
cmp_ = pd.read_csv("ml/outputs/results/model_comparison.csv"); fa = pd.read_csv("ml/outputs/results/failure_analysis.csv")
data = dict(size=[w, h], spot=[float(xs.mean()), float(ys.mean()), int(len(xs))], n_spots=int(res.n_spots), pixels=int(inside.sum()), cell_px=int((res.cell_mask > 0).sum()),
    proba=float(an.proba if hasattr(an, "proba") else getattr(an, "probability", np.nan)), families={k: sum(map(t, card["features"])) for k, t in FAMILIES.items()},
    models=cmp_[["model", "cv_accuracy", "cv_std"]].values.tolist(), test=json.loads(Path("ml/outputs/results/test_metrics.json").read_text()),
    failures=fa["category"].value_counts().to_dict(), n_features=len(card["features"]))
(OUT / "data.json").write_text(json.dumps(data, indent=1)); print(json.dumps(data, indent=0)[:1800])
