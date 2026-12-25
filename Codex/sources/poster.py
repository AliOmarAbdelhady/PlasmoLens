"""A1 artwork. Run from Codex using the project's Python environment."""

import json
import math
import sys
from pathlib import Path

import cv2
import matplotlib as mpl
import numpy as np

mpl.use("Agg")
from matplotlib import patches as p
from matplotlib import pyplot as plt
from matplotlib.collections import PolyCollection
from matplotlib.font_manager import FontProperties
from matplotlib.path import Path as MPath
from matplotlib.textpath import TextToPath

sys.path.insert(0, "../ml/src")
from plasmolens import pipeline, viz

mpl.rcParams.update(
    {
        "pdf.fonttype": 42,
        "pdf.compression": 6,
        "image.composite_image": False,
        "text.parse_math": False,
    }
)
draft = "draft" in sys.argv
K = 72 / 25.4
W, H = 594, 841
fig = plt.figure(figsize=(W / 25.4, H / 25.4))
ax = fig.add_axes([0, 0, 1, 1], xlim=(0, W), ylim=(H, 0))
ax.axis("off")
z = 0


def layer():
    global z
    z += 1
    return z


navy, teal, aqua = "#13344A", "#0A6970", "#42CBD2"
ink, grey, rule, ground = "#0E222E", "#3F5866", "#C3D2D0", "#E6F0EE"
white, pale, rose, violet = "#FFFFFF", "#D8EDF1", "#D9A0AA", "#56167A"
orange, blue = "#B24008", "#155B8A"
fontpath = Path("../apps/web/public/fonts")
fonts = {
    "r": "Inter-Regular",
    "s": "Inter-SemiBold",
    "b": "Inter-Bold",
    "m": "IBMPlexMono-SemiBold",
}
tp = TextToPath()


def font(size, f):
    return FontProperties(fname=str(fontpath / (fonts[f] + ".ttf")), size=size)


def width(s, pt, f="r"):
    return tp.get_text_width_height_descent(s, font(pt, f), False)[0] / K


def text(x, y, s, size, f="r", c=ink, align="left", limit=None, **kwargs):
    if limit and width(s, size, f) > limit:
        print("fit", s, round(width(s, size, f), 1), limit)
        size *= limit / width(s, size, f)
    ax.text(
        x,
        y,
        s,
        ha=align,
        va="baseline",
        fontproperties=font(size, f),
        color=c,
        zorder=layer(),
        **kwargs,
    )
    return width(s, size, f)


def lines(x, y, w, s, pt=22, lead=10.45, c=grey, f="r"):
    words = s.split()
    # Balance the lines of each short text block without changing the type size.
    lo, hi = max(width(word, pt, f) for word in words), w

    def count(mx):
        n = 1
        used = 0
        for word in words:
            d = width(word, pt, f)
            gap = width(" ", pt, f) if used else 0
            if used + gap + d > mx:
                n += 1
                used = d
            else:
                used += gap + d
        return n

    n = count(w)
    for _ in range(14):
        mid = (lo + hi) / 2
        if count(mid) > n:
            lo = mid
        else:
            hi = mid
    w = min(w, hi + 0.6)
    line = ""
    while words:
        word = words.pop(0)
        chunk = (line + " " + word).strip()
        if width(chunk, pt, f) > w:
            text(x, y, line, pt, f, c)
            y += lead
            line = word
        else:
            line = chunk
    text(x, y, line, pt, f, c)
    print(s[:17], round(y, 2))


def patch(a):
    a.set_zorder(layer())
    ax.add_patch(a)
    return a


def box(x, y, w, h, c, rad=0, **kw):
    return patch(
        p.FancyBboxPatch(
            (x, y), w, h, boxstyle=f"round,pad=0,rounding_size={rad}", facecolor=c, lw=0, **kw
        )
    )


def circle(x, y, r, c="none", edge="none", lw=0, **kw):
    return patch(p.Circle((x, y), r, facecolor=c, ec=edge, lw=lw * K, **kw))


def ruleline(x, y, x2, y2, c=rule, lw=0.45, a=1):
    ax.plot([x, x2], [y, y2], color=c, lw=lw * K, alpha=a, solid_capstyle="round", zorder=layer())


def read(name):
    v = cv2.imread("assets/" + name + ".png", -1)
    return v[:, :, [2, 1, 0, 3] if v.shape[-1] == 4 else [2, 1, 0]]


def picture(arr, x, y, w, h=None, clip=None):
    if h is None:
        h = w * arr.shape[0] / arr.shape[1]
    if draft and arr.shape[1] > w * 4:
        arr = cv2.resize(arr, (int(w * 4), int(h * 4)), interpolation=cv2.INTER_AREA)
    obj = ax.imshow(
        arr, extent=(x, x + w, y + h, y), aspect="auto", interpolation="none", zorder=layer()
    )
    if clip:
        obj.set_clip_path(clip)


def logo(x, y, h):
    # Exact vector geometry in the website's logo-mark.svg, on its own ink ground.
    k = h / 340
    x -= 116 * k
    y -= 86 * k
    for a, b, r, c in [(278, 206, 120, white), (278, 206, 102, rose), (323, 173, 24, violet)]:
        circle(x + a * k, y + b * k, r * k, c)
    circle(x + 290 * k, y + 206 * k, 46 * k, "none", violet, 18 * k)
    box(x + 116 * k, y + 86 * k, 76 * k, 340 * k, aqua, 22 * k)
    box(x + 116 * k, y + 336 * k, 76 * k, 90 * k, white, 22 * k)
    box(x + 116 * k, y + 336 * k, 76 * k, 36 * k, white)
    box(x + 116 * k, y + 330 * k, 76 * k, 8 * k, navy)


def section(x, y, n, title):
    text(x, y - 0.6, n, 24, "m", teal)
    ruleline(x + 15.8, y - 9, x + 15.8, y - 0.4, aqua, 1.3)
    text(x + 22, y, title, 34, "b", navy)


def qr(x, y, size, url):
    params = cv2.QRCodeEncoder_Params()
    params.correction_level = cv2.QRCodeEncoder_CORRECT_LEVEL_Q
    a = cv2.QRCodeEncoder_create(params).encode(url) == 0
    yy, xx = np.where(a)
    a = a[yy.min() : yy.max() + 1, xx.min() : xx.max() + 1]
    n = len(a)
    d = size / (n + 9)
    pad = (size - n * d) * 0.5
    box(x, y, size, size, white, 3, url=url)
    polys = []
    for i, row in enumerate(a):
        for j, k in np.where(np.diff(np.r_[0, row, 0]))[0].reshape(-1, 2):
            x1 = x + pad + j * d
            x2 = x + pad + k * d
            t = y + pad + i * d
            polys.append([(x1, t), (x2, t), (x2, t + d + 0.012), (x1, t + d + 0.012)])
    ax.add_collection(
        PolyCollection(polys, facecolors=ink, edgecolors="none", antialiaseds=False, zorder=layer())
    )


# Institutional masthead
def seals():
    # Vector contours from the university artwork. Preserve the holes and winding.
    from scipy.ndimage import gaussian_filter1d
    from skimage.measure import find_contours

    a = read("AASTMT")
    paths = []
    for contour in find_contours(a[:, :, 3], 127.5):
        curve = gaussian_filter1d(contour[:, ::-1], 0.55, axis=0, mode="wrap")
        paths.append(MPath(curve * (50 / 582) + [19, 6]))
    patch(p.PathPatch(MPath.make_compound_path(*paths), fc="#1F569B", lw=0))
    a = read("CCIT")
    k = 54 / 273
    for contour in find_contours(a[:, :, 3], 122):
        curve = gaussian_filter1d(contour[:, ::-1], 1.28, axis=0, mode="wrap")
        if cv2.contourArea(curve.astype("f")) < 92:
            continue
        x, y = curve.mean(0)
        colour = (
            "#032765"
            if 63 < x < 209 and y < 170 and curve[:, 0].min() > 61 and curve[:, 0].max() < 211
            else ("#03501B" if y < 100 else "#053814" if y < 147 else "#071D0D")
        )
        patch(p.PathPatch(MPath(curve * k + [520, 8]), fc=colour, lw=0))
    s = "College of Computing & Information Technology"
    weights = np.array([width(ch, 5, "b") + 0.26 for ch in s])
    for ch, t in zip(s, (np.cumsum(weights) - weights * 0.5) / weights.sum(), strict=True):
        ang = math.radians(171 - 166 * t)
        text(
            546.8 + 25.5 * math.cos(ang),
            8 + 19.5 + 23.8 * math.sin(ang),
            ch,
            5.18,
            "b",
            "#101B22",
            "center",
            rotation=90 - math.degrees(ang),
            rotation_mode="anchor",
        )


seals()
text(
    297, 17, "Arab Academy for Science, Technology and Maritime Transport", 21, "s", teal, "center"
)
text(
    297,
    34.5,
    "Ali Omar   ·   Engy Aly   ·   Jaidaa Magdy   ·   Yassin Rabie   ·   Youssef Ibrahim",
    28.5,
    "b",
    navy,
    "center",
    433,
)
text(297, 50.3, "Lecturer   /   Dr. Ahmed Hamza", 23, "s", grey, "center")

# Hero and measuring scale
picture(read("field"), 0, 63, 594, 194)
cx, cy = 456, 159
for t in range(180):
    v = t * math.pi / 90
    r = 94.5
    length = 4.6 if t % 15 == 0 else 2.6 if t % 5 == 0 else 1.1
    if abs(r * math.sin(v)) > 89:
        continue
    ruleline(
        cx + r * math.cos(v),
        cy + r * math.sin(v),
        cx + (r + length) * math.cos(v),
        cy + (r + length) * math.sin(v),
        aqua,
        0.54 if t % 5 == 0 else 0.26,
        0.9,
    )
circle(cx, cy, 91, "none", aqua, 0.23, alpha=0.57)
for t in [0, 60, 120, 180, 240, 300]:
    a = math.radians(t)
    circle(cx + 91 * math.cos(a), cy + 91 * math.sin(a), 1.27, aqua)
logo(25, 87, 39)
left = 67
title = 124
wa = text(left, 122, "Plasmo", title, "b", white)
text(left + wa - 1, 122, "Lens", title, "b", aqua)
text(25, 150, "Malaria detection in single red blood cells", 40, "s", white, limit=317)
ruleline(25, 168, 333, 168, "#547382", 0.47)
metrics = json.loads(Path("../ml/outputs/results/test_metrics.json").read_text())
for x, k, label in [
    (25, "accuracy", "Test accuracy"),
    (139, "sensitivity", "Sensitivity"),
    (245, "specificity", "Specificity"),
]:
    text(x, 201, f"{metrics[k]:.2%}", 53, "b", aqua if x == 25 else white)
    text(x, 216, label, 23, "s", pale)
text(
    25,
    239,
    "5,555 test cells    /    41 unseen patients    /    95% CI for accuracy  95.65–97.63%",
    21,
    "r",
    pale,
    limit=309,
)
text(570, 246, "Cell illustration", 15, "r", pale, "right")

# Project question and goals
box(0, 257, 594, 83, ground)
section(24, 281, "01", "Introduction")
section(308, 281, "02", "Objectives")
lines(
    24,
    298,
    256,
    "In a Giemsa-stained blood smear, debris can look like a malaria parasite. PlasmoLens shows which features of each red blood cell shape the prediction.",
    23.5,
    11.3,
)
lines(
    308,
    298,
    263,
    "Distinguish parasitized cells from uninfected ones. Train on cells from 159 patients, test on 41 others and explain every mistake using the cell’s masks and measurements.",
    23.5,
    11.3,
)
# Methods
section(24, 364, "03", "Proposed Work")
text(
    570,
    363,
    "27,558 cell images   /   200 patients   /   NIH malaria dataset",
    20,
    "s",
    teal,
    "right",
)
sample = next(Path("../apps/web/public/demo").glob("C115P76*.png"))
res = pipeline.run(pipeline.read_image(str(sample)))
steps = viz.step_panels(res)
labs = [
    "Original",
    "Gray World",
    "Otsu mask",
    "Erosion",
    "Purple mask",
    "Opening",
    "Edges",
    "2 spots",
]
for i, (_, img) in enumerate(steps):
    x = 24 + i * 70
    clip = box(x, 377, 56, 56, "#000000", 4)
    if img.ndim == 2:
        img = np.repeat(img[..., None], 3, axis=2)
    h, w = img.shape[:2]
    s = 52 / max(w, h)
    picture(
        np.uint8(img * 255) if img.dtype != np.uint8 else img,
        x + 28 - w * s / 2,
        405 - h * s / 2,
        w * s,
        h * s,
        clip,
    )
    if i < 7:
        ruleline(x + 59, 405, x + 67, 405, teal, 0.7)
        ruleline(x + 64, 402.4, x + 67, 405, teal, 0.7)
        ruleline(x + 64, 407.6, x + 67, 405, teal, 0.7)
    text(x + 28, 445, labs[i], 20, "s", navy, "center")
assert res.n_spots == 2
for x, title, copy in [
    (
        24,
        "Isolate the cell",
        "Gray World balances stain colours. Otsu thresholding separates the cell from the background. We shrink the mask to keep dark edges from counting as spots.",
    ),
    (
        211,
        "Measure 88 features",
        "We threshold purple pixels in CIELAB, remove noise by morphological opening and count connected spots. We measure their size, colour and shape alongside cell texture.",
    ),
    (
        398,
        "Classify the cell",
        "We trained scikit-learn models on these features. Cross-validation by patient gave 95.96% accuracy for Random Forest and 95.73% for SVM. We tested the frozen 300-tree forest once.",
    ),
]:
    text(x, 467, title, 25, "b", teal)
    lines(x, 481, 172, copy, 21.5, 10.1)
# Results
box(0, 535, 594, 155, ground)
text(24, 559, "Failure analysis", 35, "b", navy)
text(24, 576, "The model misclassified 188 of 5,555 test cells.", 23.5, "s", grey)
for x, n, desc, col in [(24, 120, "missed infections", orange), (211, 68, "false alarms", blue)]:
    delta = text(x, 600, str(n), 46, "b", col)
    text(x + delta + 4, 599, desc, 21, "s", ink)
ruleline(25, 610, 255, 610, orange, 2.5)
ruleline(258, 610, 388.33, 610, blue, 2.5)
text(24, 628, "A missed infection", 24, "b", navy)
text(389, 627.5, "REPORT   /   PAGE 28", 17, "m", teal, "right")
lines(
    24,
    642,
    366,
    "In the example on the far right, one faint spot covered 0.12% of the cell. The median for infected training cells was 2.91%. The forest estimated a 39% probability of infection, below the 50% cut-off.",
    22,
    9.85,
)
text(
    24,
    679,
    "Our 38-page report pairs every error with its masks, feature values and likely cause.",
    20,
    "s",
    teal,
    limit=368,
)
for x, name in [(411, "success"), (495, "failure")]:
    w = 66
    h = 866 / 430 * w
    y = 612.5 - h / 2
    box(x - 2, y - 2, w + 4, h + 4, navy, 7)
    clip = box(x, y, w, h, white, 5.4)
    picture(read(name), x, y, w, h, clip)
# Takeaway
section(24, 722, "04", "Conclusion")
lines(
    143,
    708,
    427,
    "The forest classified 5,367 of 5,555 cells correctly. In 112 of 120 missed infections, the model found no spot or only a small or faint one. Detecting these subtle spots is the next priority.",
    22,
    10.5,
    ink,
)
text(
    143, 732, "For education and research only. Do not use for medical diagnosis.", 17.5, "s", teal
)
# Demos
box(0, 742, 594, 99, navy)
base = "https://plasmolens.pages.dev/"
for i, (feature, sub, path) in enumerate(
    [
        ("Virtual Microscope", "Zoom in and compare masks.", "studio?tool=microscope"),
        ("AI Rewind", "Replay each analysis stage.", "studio?tool=replay"),
        ("Live Game", "Host or join a five-cell quiz.", "live"),
        ("Open PlasmoLens", "plasmolens.pages.dev", ""),
    ]
):
    x = 87 + 140 * i
    qr(x - 23, 753, 46, base + path)
    text(x, 813, feature, 23.5, "b", aqua if i == 3 else white, "center", url=base + path)
    text(x, 826, sub, 18.5, "r", pale, "center")
    if i < 3:
        ruleline(x + 70, 757, x + 70, 825, "#426075", 0.36)
out = "work/draft" if draft else "PlasmoLens-A1"
fig.savefig(
    out + ".pdf",
    dpi=304.8,
    metadata={
        "Title": "PlasmoLens | Malaria detection in single red blood cells",
        "Author": "Ali Omar, Engy Aly, Jaidaa Magdy, Yassin Rabie, Youssef Ibrahim",
        "Subject": "AASTMT · CCIT · A1 research exhibition poster",
    },
)
