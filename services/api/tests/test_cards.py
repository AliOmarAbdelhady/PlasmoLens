import cv2
import numpy as np
import pytest


@pytest.mark.parametrize(
    ("route", "path"), [("booth/4", "booth?sample=4"), ("rooms/002341", "live?code=002341")]
)
def test_web_invitation(client, monkeypatch, route, path):
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://example.org/")
    response = client.get(f"/api/v1/{route}/qr.png")
    assert response.status_code == 200
    img = cv2.imdecode(np.frombuffer(response.content, np.uint8), cv2.IMREAD_GRAYSCALE)
    assert cv2.QRCodeDetector().detectAndDecode(img)[0] == "https://example.org/" + path


def test_invalid_card(client):
    assert client.get("/api/v1/booth/21/qr.png").status_code == 422
    assert client.get("/api/v1/rooms/234/qr.png").status_code == 422
