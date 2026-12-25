"""Check the exported poster without evaluating the model."""

import json
import re
import subprocess
from pathlib import Path

import cv2
import numpy as np

pdf = "PlasmoLens-A1.pdf"


def call(*args):
    return subprocess.check_output(args).decode()


meta = call("pdfinfo", pdf)
size = re.search(r"Page size:\s+([\d.]+) x ([\d.]+)", meta)
assert np.allclose(np.array(size.groups(), float) * 25.4 / 72, [594, 841], atol=0.01)
assert re.search(r"Pages:\s+1\b", meta)
print("PASS 594 x 841 mm, portrait, 1 page")
fonts = call("pdffonts", pdf).splitlines()[2:]
assert all("yes yes yes" in row for row in fonts)
print("PASS all fonts embedded")
body = " ".join(call("pdftotext", "-layout", pdf, "-").split())
for item in [
    "Ali Omar",
    "Engy Aly",
    "Jaidaa Magdy",
    "Yassin Rabie",
    "Youssef Ibrahim",
    "Dr. Ahmed Hamza",
    "Introduction",
    "Objectives",
    "Proposed Work",
    "Conclusion",
    "Failure analysis",
    "AI Rewind",
    "Virtual Microscope",
    "Live Game",
]:
    assert item in body, item
stats = json.loads(Path("../ml/outputs/results/test_metrics.json").read_text())
for key in ["accuracy", "sensitivity", "specificity"]:
    assert format(stats[key], ".2%") in body
assert stats["n_test"] - stats["n_misclassified"] == 5367
print("PASS names, headings and evaluation")
base = "https://plasmolens.pages.dev/"
urls = [base + p for p in ("studio?tool=microscope", "studio?tool=replay", "live", "")]
assert set(re.findall(r"https://\S+", call("pdfinfo", "-url", pdf))) == set(urls)
for dpi in (90, 150, 300):
    scale = dpi / 25.4
    out = Path("work/footer")
    call(
        "pdftoppm",
        "-png",
        "-singlefile",
        "-r",
        str(dpi),
        "-y",
        str(round(742 * scale)),
        "-H",
        str(round(97 * scale)),
        pdf,
        str(out),
    )
    im = cv2.imread(str(out) + ".png")
    for i, url in enumerate(urls):
        x = 87 + 140 * i
        img = im[
            round(6 * scale) : round(62 * scale), round((x - 28) * scale) : round((x + 28) * scale)
        ]
        decoded = cv2.QRCodeDetector().detectAndDecode(img)[0]
        assert decoded == url, (dpi, i, decoded)
        print(f"PASS {dpi} dpi QR {i + 1}  {url}")
