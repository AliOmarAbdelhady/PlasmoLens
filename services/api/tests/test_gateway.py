import pytest
from fastapi import WebSocketDisconnect


def test_gateway_covers_http_and_upgrades(make_client, monkeypatch):
    monkeypatch.setenv("PROXY_SECRET", "test-only")
    client = make_client()
    headers = {"X-Proxy-Secret": "test-only"}
    assert client.get("/api/v1/health").status_code == 403
    assert client.get("/api/v1/health", headers=headers).status_code == 200
    with pytest.raises(WebSocketDisconnect), client.websocket_connect("/api/v1/rooms"):
        pytest.fail("Expected gateway rejection")
    with client.websocket_connect("/api/v1/rooms", headers=headers) as ws:
        ws.send_json({"type": "join", "code": "000000", "name": "Test"})
        assert ws.receive_json()["message"] == "Room not found"
