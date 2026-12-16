import cv2
import numpy as np

from plasmolens_api.uploads import header_size, sniff


def test_sniff_signatures():
    img = np.zeros((10, 12, 3), np.uint8)
    assert sniff(cv2.imencode(".png", img)[1].tobytes()) == "png"
    assert sniff(cv2.imencode(".jpg", img)[1].tobytes()) == "jpeg"
    assert sniff(cv2.imencode(".webp", img)[1].tobytes()) == "webp"
    assert sniff(b"GIF89a....") is None


def test_header_size_png_and_jpeg():
    img = np.zeros((33, 47, 3), np.uint8)
    assert header_size(cv2.imencode(".png", img)[1].tobytes(), "png") == (47, 33)
    assert header_size(cv2.imencode(".jpg", img)[1].tobytes(), "jpeg") == (47, 33)


def test_header_size_truncated_is_none():
    assert header_size(b"\xff\xd8\xff\xe0\x00", "jpeg") is None


def test_header_size_webp_variants():
    img = np.zeros((33, 47, 3), np.uint8)
    lossy = cv2.imencode(".webp", img, [cv2.IMWRITE_WEBP_QUALITY, 80])[1].tobytes()
    lossless = cv2.imencode(".webp", img, [cv2.IMWRITE_WEBP_QUALITY, 101])[1].tobytes()
    assert header_size(lossy, "webp") == (47, 33)
    assert header_size(lossless, "webp") == (47, 33)
    vp8x = (b"RIFF\x00\x00\x00\x00WEBPVP8X\x0a\x00\x00\x00\x00\x00\x00\x00"
            + (2499).to_bytes(3, "little") + (1999).to_bytes(3, "little"))
    assert header_size(vp8x, "webp") == (2500, 2000)


def test_header_size_jpeg_with_fill_bytes():
    data = cv2.imencode(".jpg", np.zeros((33, 47, 3), np.uint8))[1].tobytes()
    assert header_size(data[:2] + b"\xff" * 4 + data[2:], "jpeg") == (47, 33)


def test_png_without_ihdr_has_no_size():
    assert header_size(b"\x89PNG\r\n\x1a\n" + b"\x00" * 30, "png") is None


def test_jpeg_of_only_fill_bytes_has_no_size():
    for n in (1, 7, 20, 200):
        assert header_size(b"\xff\xd8\xff" + b"\xff" * n, "jpeg") is None
