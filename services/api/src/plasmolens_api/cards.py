"""Printable booth and browser room links. Only fixed application paths are encoded.

https://docs.opencv.org/4.12.0/d2/dbb/classcv_1_1QRCodeEncoder.html — text QR encoding.
https://docs.opencv.org/4.x/d4/da8/group__imgcodecs.html — in-memory PNG output.
"""

import os
from typing import Any
from urllib.parse import urlsplit

import cv2
import numpy as np
from fastapi import APIRouter, Request, Response

from plasmolens_api.problems import Problem
from plasmolens_api.ratelimit import client_ip

router = APIRouter(prefix="/api/v1", tags=["teaching"])
PNG: dict[int | str, dict[str, Any]] = {
    200: {"content": {"image/png": {"schema": {"type": "string", "format": "binary"}}}},
    422: {"description": "Invalid code"},
    429: {"description": "Rate limited"},
    500: {"description": "Invalid site configuration"},
}


def site() -> str:
    origin = os.environ.get("PUBLIC_SITE_URL", "https://plasmolens.pages.dev").rstrip("/")
    url = urlsplit(origin)
    if (
        url.scheme not in {"http", "https"}
        or not url.hostname
        or url.username
        or url.password
        or url.path
        or url.query
        or url.fragment
        or len(origin) > 200
    ):
        raise Problem(
            500,
            "invalid-site",
            "Invalid site configuration",
            "Set PUBLIC_SITE_URL to the website origin.",
        )
    return origin


def qr(request: Request, path: str) -> Response:
    state = request.app.state
    state.limiter.hit(client_ip(request, state.settings))
    matrix = cv2.QRCodeEncoder.create().encode(site() + path)
    padded = np.pad(matrix, 4, constant_values=255)
    ok, encoded = cv2.imencode(".png", padded.repeat(9, axis=0).repeat(9, axis=1))
    if not ok:
        raise RuntimeError("Cannot encode QR")
    return Response(
        encoded.tobytes(), media_type="image/png", headers={"Cache-Control": "no-store"}
    )


@router.get("/booth/site")
def booth_site() -> dict[str, str]:
    return {"origin": site()}


@router.get("/booth/{number}/qr.png", response_class=Response, responses=PNG)
def card(request: Request, number: int) -> Response:
    if not 1 <= number <= 20:
        raise Problem(422, "invalid-card", "Unknown card", "Choose a card from 1 to 20.")
    return qr(request, f"/booth?sample={number}")


@router.get("/rooms/{code}/qr.png", response_class=Response, responses=PNG)
def room_invite(request: Request, code: str) -> Response:
    if not (len(code) == 6 and code.isascii() and code.isdigit()):
        raise Problem(422, "invalid-code", "Unknown code", "Use six digits.")
    return qr(request, f"/live?code={code}")
