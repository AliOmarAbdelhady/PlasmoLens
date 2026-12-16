"""Upload safety: allow-listed types by magic bytes, size and pixel caps, safe decode.

Layered, as the OWASP File Upload Cheat Sheet recommends (an allow-list, signature check never
relied on alone, size limits): byte cap → signature (PNG / JPEG / WebP; HEIC rejected with a
clear message) → header dimensions → OpenCV decode (re-checked) → only decoded pixels are
used, so metadata such as EXIF is never kept or returned.
https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
"""

from __future__ import annotations

import struct

import cv2
import numpy as np

from plasmolens_api.problems import Problem
from plasmolens_api.settings import Settings


def sniff(data: bytes) -> str | None:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[4:8] == b"ftyp" and data[8:12] in (b"heic", b"heix", b"hevc", b"heim", b"heis",
                                               b"mif1", b"msf1", b"avif"):
        return "heic"
    return None


def header_size(data: bytes, kind: str) -> tuple[int, int] | None:
    """(width, height) from the file header without decoding, or None if not found.

    PNG: IHDR (W3C PNG spec §11.2.2). JPEG: first SOFn segment (ITU T.81 §B.2.2), fill bytes
    0xFF skipped (§B.1.1.2). WebP: VP8 / VP8L / VP8X chunk (Google WebP container spec, RFC 9649).
    """
    try:
        if kind == "png" and len(data) >= 24 and data[12:16] == b"IHDR":
            w, h = struct.unpack(">II", data[16:24])
            return int(w), int(h)
        if kind == "webp" and len(data) >= 30:
            chunk = data[12:16]
            if chunk == b"VP8X":
                w = int.from_bytes(data[24:27], "little") + 1
                h = int.from_bytes(data[27:30], "little") + 1
                return w, h
            if chunk == b"VP8L" and data[20] == 0x2F:
                bits = int.from_bytes(data[21:25], "little")
                return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
            if chunk == b"VP8 " and data[23:26] == b"\x9d\x01\x2a":
                w, h = struct.unpack("<HH", data[26:30])
                return w & 0x3FFF, h & 0x3FFF
            return None
        if kind == "jpeg":
            i = 2
            while i + 9 < len(data):
                if data[i] != 0xFF:
                    i += 1
                    continue
                while i + 1 < len(data) and data[i + 1] == 0xFF:  # fill bytes
                    i += 1
                if i + 9 >= len(data):
                    return None
                marker = data[i + 1]
                if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD,
                              0xCE, 0xCF):
                    h, w = struct.unpack(">HH", data[i + 5:i + 9])
                    return int(w), int(h)
                if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                    i += 2
                    continue
                (seg,) = struct.unpack(">H", data[i + 2:i + 4])
                i += 2 + seg
    except (struct.error, IndexError):
        return None
    return None


def decode(data: bytes, settings: Settings) -> np.ndarray:
    """Validate and decode an uploaded image to a BGR uint8 array, or raise a Problem."""
    if len(data) == 0:
        raise Problem(400, "empty-file", "Empty file", "The uploaded file is empty.")
    if len(data) > settings.max_upload_bytes:
        raise Problem(413, "file-too-large", "File too large",
                      f"The image must be at most {settings.max_upload_bytes // 1024} kB.",
                      limit_bytes=settings.max_upload_bytes)
    kind = sniff(data)
    if kind == "heic":
        raise Problem(415, "heic-not-supported", "HEIC/HEIF is not supported",
                      "Please upload a PNG or JPEG. On iPhone, pick the photo with the system "
                      "picker, which converts it to JPEG.")
    if kind is None:
        raise Problem(415, "unsupported-media-type", "Unsupported image type",
                      "Only PNG, JPEG and WebP images are accepted.")
    size = header_size(data, kind)
    if size is not None:
        _check_dims(*size, settings)
    try:
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    except cv2.error as exc:  # OpenCV refuses images over OPENCV_IO_MAX_IMAGE_PIXELS
        if "PIXELS" in str(exc).upper() or "validateInputImageSize" in str(exc):
            raise Problem(413, "image-too-large", "Image too large",
                          f"The image must be at most {settings.max_pixels:,} pixels.",
                          max_side=settings.max_side, max_pixels=settings.max_pixels) from None
        raise Problem(422, "undecodable-image", "Cannot read image",
                      "The file looks like an image but could not be decoded.") from None
    if img is None or img.ndim != 3 or img.shape[2] != 3:
        raise Problem(422, "undecodable-image", "Cannot read image",
                      "The file looks like an image but could not be decoded.")
    _check_dims(img.shape[1], img.shape[0], settings)
    return img


def _check_dims(w: int, h: int, settings: Settings) -> None:
    if w < 8 or h < 8:
        raise Problem(422, "image-too-small", "Image too small",
                      "The image must be at least 8 × 8 pixels.")
    if w > settings.max_side or h > settings.max_side or w * h > settings.max_pixels:
        raise Problem(413, "image-too-large", "Image too large",
                      f"The image must be at most {settings.max_side} px per side and "
                      f"{settings.max_pixels:,} pixels. Single-cell images are ~130 px.",
                      max_side=settings.max_side, max_pixels=settings.max_pixels)
