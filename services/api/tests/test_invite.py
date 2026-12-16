import cv2
import numpy as np


def test_invitation_roundtrip(client):
    response = client.get("/api/v1/invite/012345.png")
    assert response.headers["content-type"] == "image/png"
    image = cv2.imdecode(np.frombuffer(response.content, np.uint8), cv2.IMREAD_GRAYSCALE)
    url, _, _ = cv2.QRCodeDetector().detectAndDecode(image)
    assert url == "plasmolens:///tool/live?code=012345"
    assert client.get("/api/v1/invite/123.png").status_code == 422
