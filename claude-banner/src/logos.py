"""Trace the two institution logos to vector. Run from the repo root."""
import sys
from pathlib import Path
import cv2, numpy as np
from scipy import ndimage as ndi
from skimage import measure

L = Path("claude-banner/assets/logos")

def path(field, level, k, smooth=0.0, min_area=6.0, eps=0.03):
    """Iso-contours of an antialiased field -> one even-odd SVG path, in source pixels."""
    up = ndi.zoom(field.astype(float), k, order=3)
    if smooth: up = ndi.gaussian_filter(up, smooth * k)
    up = np.pad(up, 2, constant_values=0)
    out = []
    for c in measure.find_contours(up, level):
        x, y = (c[:, 1] - 2) / k, (c[:, 0] - 2) / k
        if abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2 < min_area: continue
        p = measure.approximate_polygon(np.c_[x, y], eps)
        out.append("M" + "L".join(f"{a:.2f} {b:.2f}" for a, b in p) + "Z")
    return "".join(out)

# AASTMT: the official file has a clean alpha channel
a = cv2.imread(str(L / "source-aastmt.png"), -1)
alpha = a[..., 3] / 255
col = a[alpha > .98][:, 2::-1].mean(0).round().astype(int)
hexc = "#%02X%02X%02X" % tuple(col); print("aastmt", a.shape, hexc)
em = alpha[:, :582]
(L / "aastmt.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="34 46 532 514"><title>AASTMT</title><path fill="{hexc}" fill-rule="evenodd" d="{path(em, .5, 4)}"/></svg>')

# CCIT: JPEG on a star field. Wreath and letters are traced; the three swooshes, whose
# edges are ragged in the JPEG, are refitted as circular arcs; the curved text is reset.
im = cv2.imread(str(L / "source-ccit.jpg")).astype(float)
b, g, r = [ndi.gaussian_filter(im[..., i], .45) for i in range(3)]
lum = .114 * b + .587 * g + .299 * r
yy, xx = np.mgrid[:400, :400]
dark = np.clip((165 - lum) / 110, 0, 1)
zone = (yy > 66) & (yy < 314) & (xx > 58) & (xx < 342) & (np.hypot(xx - 203, yy - 176) < 148)
lab, n = ndi.label((dark > .5) & zone)
leaf, letters, arcs = np.zeros_like(dark), [], []
for i in range(1, n + 1):
    m = lab == i
    if m.sum() < 25: continue
    ys, xs = np.nonzero(m); cx, cy = xs.mean(), ys.mean()
    isblue = (b - g)[m].mean() > 18
    soft = np.where(ndi.binary_dilation(m, iterations=2), dark, 0)
    if not isblue: leaf = np.maximum(leaf, soft)
    elif max(np.ptp(xs), np.ptp(ys)) > 75: arcs.append(m)
    else: letters.append((cx, soft, (b[m].mean(), g[m].mean(), r[m].mean())))
print("letters", [round(l[0]) for l in letters], [tuple(map(round, l[2])) for l in letters], "arcs", len(arcs))

def circle(x, y):
    k = np.ones(len(x), bool)
    for _ in range(6):
        s = np.linalg.lstsq(np.c_[2 * x[k], 2 * y[k], np.ones(k.sum())], x[k] ** 2 + y[k] ** 2, rcond=None)[0]
        R = np.sqrt(s[2] + s[0] ** 2 + s[1] ** 2); e = abs(np.hypot(x - s[0], y - s[1]) - R); k = e <= max(np.percentile(e, 80), .4)
    return s[0], s[1], R

swoosh = []
for m in arcs:
    ys, xs = np.nonzero(m)
    cx, cy, R = circle(xs.astype(float), ys.astype(float))
    ang = np.arctan2(ys - cy, xs - cx); rad = np.hypot(xs - cx, ys - cy)
    mid = np.angle(np.mean(np.exp(1j * ang)))
    t = np.angle(np.exp(1j * (ang - mid))); e = np.linspace(t.min(), t.max(), 61); c = (e[1:] + e[:-1]) / 2
    ro, ri, ok = np.zeros(60), np.zeros(60), np.zeros(60, bool)
    for k in range(60):
        z = (t >= e[k]) & (t <= e[k + 1])
        if z.any(): ro[k], ri[k], ok[k] = rad[z].max() + .5, rad[z].min() - .5, True
    ok[:2] = ok[-2:] = False
    fo, fi = np.polyfit(c[ok], ro[ok], 4), np.polyfit(c[ok], ri[ok], 4)
    u = np.linspace(e[0], e[-1], 90); mean, half = (np.polyval(fo, u) + np.polyval(fi, u)) / 2, np.maximum(np.polyval(fo, u) - np.polyval(fi, u), 0) / 2
    half *= np.clip(np.minimum(np.arange(90), np.arange(90)[::-1]) / 7, 0, 1) ** .6  # sharp tips
    pts = [(cx + q * np.cos(a + mid), cy + q * np.sin(a + mid)) for a, q in zip(np.r_[u, u[::-1]], np.r_[mean + half, (mean - half)[::-1]])]
    swoosh.append("M" + "L".join(f"{a:.2f} {b:.2f}" for a, b in pts) + "Z")

bl = np.mean([l[2] for l in letters], 0); blue = "#%02X%02X%02X" % tuple(int(v) for v in bl[::-1])
lt = "".join(path(l[1], .5, 6, .3, 6, .07) for l in letters)
pt = lambda a, b, c: np.linalg.solve(2 * np.array([[b[0] - a[0], b[1] - a[1]], [c[0] - a[0], c[1] - a[1]]]), [b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2, c[0] ** 2 + c[1] ** 2 - a[0] ** 2 - a[1] ** 2])
cx, cy = pt((48, 187), (197, 332), (358, 179)); R = np.hypot(48 - cx, 187 - cy) + 4.5; print("text circle", cx, cy, R)
g0 = [im[(leaf > .9) & (abs(yy - y) < 5)].mean(0)[::-1].astype(int) for y in (80, 130, 190, 250, 300)]; print("leaf", g0)
stops = "".join(f'<stop offset="{o}" stop-color="rgb({c[0]},{c[1]},{c[2]})"/>' for o, c in zip((0, .22, .47, .75, 1), g0))
(L / "ccit.svg").write_text(f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="34 62 332 286"><title>CCIT</title><defs><linearGradient id="leaf" gradientUnits="userSpaceOnUse" x1="0" y1="72" x2="0" y2="305">{stops}</linearGradient>
<path id="arc" d="M{cx - R:.2f} {cy:.2f}A{R:.2f} {R:.2f} 0 0 0 {cx + R:.2f} {cy:.2f}"/></defs>
<path fill="url(#leaf)" fill-rule="evenodd" d="{path(leaf, .5, 5, .3, 5)}"/><path fill="{blue}" d="{''.join(swoosh)}"/><path fill="{blue}" fill-rule="evenodd" d="{lt}"/>
<text font-family="Futura" font-weight="700" font-size="15.2" fill="#0A0F0D"><textPath href="#arc" startOffset="0.6%" textLength="{np.pi * R * .985:.1f}">College of Computing &amp; Information Technology</textPath></text></svg>""")
