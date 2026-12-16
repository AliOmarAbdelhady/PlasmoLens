"""Extra smoke tests for the isolated model-free CI process."""

from fastapi.testclient import TestClient

from plasmolens_api.main import create_app
from plasmolens_api.settings import Settings


def test_teaching_and_hosting_without_assets():
    settings = Settings()
    assert not any(settings.models_dir.iterdir())
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/v1/health").json()["similar_cells"] is False
        response = client.get("/api/v1/teaching")
        assert response.status_code == 503
        assert response.json()["code"] == "teaching-unavailable"
        with client.websocket_connect("/api/v1/rooms") as host:
            host.send_json({"type": "host"})
            assert host.receive_json() == {"type": "error", "message": "Room closed"}
