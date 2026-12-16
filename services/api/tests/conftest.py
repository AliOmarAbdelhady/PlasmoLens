import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from plasmolens_api.main import create_app
from plasmolens_api.settings import Settings


def synthetic_cell(with_parasite: bool = True) -> np.ndarray:
    """Same synthetic cell as ml/tests/test_pipeline.py (black background, pink disk)."""
    img = np.zeros((120, 120, 3), np.uint8)
    cv2.circle(img, (60, 60), 45, (170, 140, 210), -1)
    rng = np.random.default_rng(0)
    noise = rng.integers(-4, 5, img.shape)
    img = np.where(img > 0, np.clip(img.astype(int) + noise, 0, 255), 0).astype(np.uint8)
    if with_parasite:
        cv2.circle(img, (70, 50), 6, (140, 40, 110), -1)
    return img


def png(img: np.ndarray) -> bytes:
    return cv2.imencode(".png", img)[1].tobytes()


@pytest.fixture(scope="session")
def client():
    with TestClient(create_app(Settings())) as c:
        yield c


@pytest.fixture
def make_client():
    clients = []

    def _make(**kw):
        c = TestClient(create_app(Settings(**kw)))
        c.__enter__()
        clients.append(c)
        return c

    yield _make
    for c in clients:
        c.__exit__(None, None, None)
