"""Original decorative biconcave-cell illustration. Independent of all specimen data."""

import sys

import cv2
import numpy as np

D = int(sys.argv[1]) if len(sys.argv) > 1 else 12
rng = np.random.default_rng(68)
H, W = 194 * D, 594 * D


def noise(rows, cols, n):
    return cv2.resize(
        rng.standard_normal((max(2, int(rows * n / cols)), n), dtype="f"),
        (cols, rows),
        interpolation=cv2.INTER_CUBIC,
    )


def paint(t, rgb):
    return t[..., None] * np.array(rgb, "f")


def mix(a, b, t):
    return a + (b - a) * np.clip(t[..., None], 0, 1)


def color(c):
    return np.array(c, "f")


def glow(t):
    return np.exp(-(t**2))


x, y = np.meshgrid(np.arange(W, dtype="f") / D, np.arange(H, dtype="f") / D)
r = np.hypot(x - 464, y - 88)
scene = (
    color([19, 52, 74])
    + paint(glow(r / 145), [-12, -22, -26])
    + paint(glow((r - 111) / 72), [-3, 27, 27])
)
scene += paint(glow(np.hypot(x - 439, y + 12) / 76), [1, 64, 64])
scene += paint(glow(np.hypot(x - 570, y - 178) / 67), [-5, 26, 30])
scene += paint(
    (noise(H, W, 20) * 1.9 + noise(H, W, 75) * 0.9) * np.clip((x - 260) / 175, 0, 1), [0.6, 1, 1]
)
del x, y, r


def cell(x, y, r, angle, ratio, alpha, blur, main=False):
    box = int(1.09 * r * D)
    Y, X = np.mgrid[-box:box, -box:box].astype("f") / (D * r)
    a = np.deg2rad(angle).astype("f")
    u = X * np.cos(a) + Y * np.sin(a)
    v = (-X * np.sin(a) + Y * np.cos(a)) / ratio
    h, w = X.shape
    v += 0.024 * np.sin(3 * u + 1) + 0.014 * np.cos(5 * v - 2)
    R = np.hypot(u, v)
    R += (
        0.012 * np.sin(6 * u + v) * np.cos(3 * v - 1)
        + 0.009 * np.sin(5 * v)
        + 0.003 * noise(h, w, 12)
        + 0.0008 * noise(h, w, 100)
    )
    R2 = R**2
    z = (0.108 + 1.07 * R2 - 0.63 * R2**2) * np.sqrt(np.maximum(0, 1 - R2))
    z += 0.008 * noise(h, w, 6) + 0.002 * noise(h, w, 23)

    def gradient(z):
        return [cv2.Sobel(z, cv2.CV_32F, axis, 1 - axis, ksize=3, scale=box / 8) for axis in (1, 0)]

    sx, sy = gradient(z)
    sx *= 1.22
    sy *= 1.22
    n1 = noise(h, w, int(w * 0.17))
    n2 = noise(h, w, int(w * 0.045))
    n3 = noise(h, w, int(w * 0.44))
    rough = 0.7 * n1 + 0.6 * n2 + 0.28 * n3
    tx, ty = gradient((0.00077 * n1 + 0.00152 * n2 + 0.00022 * n3) * 3 / D)

    def light(p, q):
        nz = 1 / np.sqrt(1 + p * p + q * q)
        return nz, (0.35 * p + 0.82 * q + 0.40) * nz, (0.21 * p + 0.48 * q + 0.852) * nz

    nz, lum, spec = light(sx, sy)
    _, bump, spec2 = light(sx + tx, sy + ty)
    c = mix(color([83, 14, 54]), color([233, 98, 126]), (lum + 0.65) * 0.71)
    c = mix(c, color([255, 193, 175]), (lum - 0.43) * 1.52)
    c += paint(0.13 * spec.clip(0) ** 6 + spec2.clip(0) ** 18 * 0.4, [75, 52, 52])
    c += paint((bump - lum) * 0.85 + 0.05 * rough + 0.06 * noise(h, w, 20), [75, 71, 78])
    c += paint((1 - nz) ** 2, [85, 59, 88])
    c += paint(glow((R - 0.974) / 0.025) * np.maximum(0.1, -Y + 0.05), [21, 37, 32])
    c += paint(glow((R - 0.996) / 0.007), [26, 30, 22])
    c += paint(glow((R - 0.933) / 0.049) * np.maximum(0.0, Y + 0.2), [50, 22, 18])
    c += paint(glow((R - 0.33) / 0.28), [10, 3, 14])
    if main:
        # Signet-ring motif from the PlasmoLens identity
        U = (u - 0.31) + 0.009 * noise(h, w, 28)
        V = (v + 0.04) + 0.009 * noise(h, w, 31)
        t = np.arctan2(V, U)
        radius = np.hypot(U, V)
        ring = radius - 0.194 - 0.014 * np.sin(t * 3 + 0.2) - 0.006 * np.cos(t * 5) - 0.003 * rough
        val = ring / (0.031 + 0.012 * np.sin(t + 1.5) + 0.003 * n2)
        node = np.hypot((U - 0.147) * 0.86, V + 0.127)
        c = mix(
            c,
            color([88, 19, 112]),
            0.37 * glow(ring / 0.079) + 0.52 * glow(node / 0.117) + 0.17 * glow(radius / 0.18),
        )
        stain = mix(
            color([62, 12, 91]),
            color([158, 67, 166]),
            0.29 + 0.25 * rough + 0.16 * n2 + 0.15 * np.cos(t - 1),
        )
        c = mix(c, stain, np.clip(2.4 - 1.6 * abs(val), 0, 1) * 0.78 + 0.19 * glow(val))
        c = mix(c, color([74, 9, 80]), np.clip((0.087 - node) * 55, 0, 1) * 0.95)
        c += paint(glow(np.hypot(U - 0.132, V + 0.146) / 0.035), [75, 24, 50])
    mask = np.clip((1 - R) * box, 0, 1)
    if blur:
        c = cv2.GaussianBlur(c, (0, 0), blur * D)
        mask = cv2.GaussianBlur(mask, (0, 0), blur * D)
    x0, y0 = round(x * D) - box, round(y * D) - box
    sub = scene[max(y0, 0) : min(y0 + 2 * box, H), max(0, x0) : min(x0 + 2 * box, W)]
    ys, xs = -min(0, y0), -min(0, x0)
    sl = np.s_[ys : ys + len(sub), xs : xs + sub.shape[1]]
    sub[:] = mix(sub, c[sl], mask[sl] * alpha)


for args in [
    (315, 6, 31, 33, 0.53, 0.24, 2),
    (586, 26, 37, 49, 0.6, 0.48, 1.5),
    (363, 182, 34, -28, 0.47, 0.34, 1.2),
    (564, 157, 23, -35, 0.65, 0.5, 1.3),
    (342, 82, 15, -55, 0.47, 0.24, 1.1),
    (475, 201, 25, 28, 0.57, 0.21, 1.9),
    (500, -24, 45, -19, 0.6, 0.35, 1.6),
]:
    cell(*args)
for _ in range(1050):
    x, y = rng.uniform(275, 594), rng.uniform(0, 194)
    if rng.uniform(0, 1) > ((x - 275) / 115):
        continue
    rad = rng.uniform(0.04, 0.33) * D
    if rng.random() < 0.1:
        rad *= 4
    L = int(3 * rad) + 2
    i, j = int(x * D), int(y * D)
    if i + L >= W or j + L >= H or j < L:
        continue
    yy, xx = np.mgrid[-L:L, -L:L].astype("f")
    scene[j - L : j + L, i - L : i + L] += paint(
        glow(np.hypot(xx, yy) / rad) * rng.uniform(0.08, 0.86) / max(1, rad / D * 3),
        [148, 205, 212],
    )
cell(456, 96, 87, -24, 0.837, 1, 0, True)
scene += paint(rng.standard_normal((H, W), dtype="f") * 0.95, [1, 1, 1])
cv2.imwrite("assets/field.png", np.uint8(np.clip(scene, 0, 255))[..., ::-1])
