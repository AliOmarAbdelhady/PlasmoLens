"""v2 backdrops. The hero is Codex's cell illustration (Codex/assets/field.png) at native pixels, never resampled,
extended to the left in the brand ink. The lower band is a matching glow with fine grain, so it prints without banding."""
from pathlib import Path
import cv2, numpy as np

A = Path("claude-banner/assets"); rng = np.random.default_rng(7)
INK = np.array([74, 52, 19], "f")  # #13344A, BGR
HERO_W, HERO_H = 604, 160  # mm, including 5 mm bleed on both sides

art = cv2.imread("Codex/assets/field.png").astype("f"); h, w = art.shape[:2]
k = h / HERO_H; W = round(HERO_W * k)
hero = INK + rng.standard_normal((h, W, 1), dtype="f") * .95
t = np.clip(np.arange(w, dtype="f") / (95 * k), 0, 1); t = (t * t * (3 - 2 * t))[None, :, None]
hero[:, W - w:] = hero[:, W - w:] * (1 - t) + art * t
cv2.imwrite(str(A / "hero-v2.png"), np.clip(hero + .5, 0, 255).astype("u1"), [cv2.IMWRITE_PNG_COMPRESSION, 9])
print("hero", W, h, f"{k * 25.4:.0f} dpi", "cell centre mm", HERO_W - 5 - w / k + 456 * 12 / k, 96 * 12 / k, "r", 87 * 12 / k)

D = 12; x, y = np.meshgrid(np.arange(604 * D, dtype="f") / D, np.arange(98 * D, dtype="f") / D)
g = lambda cx, cy, r: np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / r ** 2)[..., None]
band = INK + g(560, -20, 210) * np.array([46, 44, -6], "f") + g(60, 130, 170) * np.array([18, 17, -4], "f") + rng.standard_normal((98 * D, 604 * D, 1), dtype="f") * .95
cv2.imwrite(str(A / "band-v2.png"), np.clip(band + .5, 0, 255).astype("u1"), [cv2.IMWRITE_PNG_COMPRESSION, 9])
