"""Protocol tests for the classroom game using invented metadata only.

https://fastapi.tiangolo.com/advanced/testing-websockets/ — WebSocket session contexts.
https://starlette.dev/testclient/ — JSON messages over the in-process test connection.
"""

import pytest

from plasmolens_api import rooms

PATH = "/api/v1/rooms"
LABELS = ("Uninfected", "Parasitized")
# Deliberately make the model miss every example. Scores must use the folder label.
CASES = {
    f"sample-{i}.png": {
        "file": f"sample-{i}.png",
        "label": LABELS[i % 2],
        "decision": LABELS[1 - i % 2],
    }
    for i in range(10)
}


@pytest.fixture(autouse=True)
def demo_assets(monkeypatch):
    monkeypatch.setattr(
        rooms, "_assets", lambda directory, analyzer: {"items": list(CASES.values())}
    )


def receive(socket, kind="state", **fields):
    """Other clients can trigger state broadcasts before our expected message arrives."""
    for _ in range(20):
        message = socket.receive_json()
        if message["type"] == kind and fields.items() <= message.items():
            return message
        assert message["type"] == "state", message
    pytest.fail(f"Missing {kind} with {fields}")


def host_room(host):
    host.send_json({"type": "host"})
    welcome = receive(host, "welcome", role="host")
    code = welcome["code"]
    assert len(code) == 6 and code.isdigit()
    assert receive(host, phase="lobby", code=code)["players"] == []
    return welcome


def join(socket, code, name):
    socket.send_json({"type": "join", "code": code, "name": name})
    return receive(socket, "welcome", role="player", name=name, code=code)


def scores(state):
    return {p["name"]: p["score"] for p in state["players"]}


def test_rounds_score_truth_hide_answers_and_restart(client):
    with (
        client.websocket_connect(PATH) as host,
        client.websocket_connect(PATH) as first,
        client.websocket_connect(PATH) as second,
    ):
        code = host_room(host)["code"]
        join(first, code, "Amina")
        join(second, code, "Omar")
        host.send_json({"type": "start"})
        question = receive(host, phase="question", round=1)
        assert question["answered"] == 0
        assert scores(question) == {"Amina": 0, "Omar": 0}
        case = CASES[question["file"]]
        first.send_json({"type": "answer", "answer": case["label"]})
        assert receive(first, phase="question", answered=1)["answer"] == case["label"]
        other = receive(second, phase="question", answered=1)
        assert all(other[key] is None for key in ("answer", "label", "decision", "counts"))
        second.send_json({"type": "answer", "answer": case["decision"]})
        waiting = receive(host, phase="question", answered=2)
        assert waiting["answer"] is None and waiting["counts"] is None
        assert scores(waiting) == {"Amina": 0, "Omar": 0}
        host.send_json({"type": "reveal"})
        for socket in (first, second, host):
            result = receive(socket, phase="reveal")
            assert result["label"] == case["label"]
            assert result["decision"] == case["decision"]
            assert result["counts"] == {"Parasitized": 1, "Uninfected": 1, "unsure": 0}
            assert scores(result) == {"Amina": 1, "Omar": 0}

        host.send_json({"type": "next"})
        assert receive(first, phase="question", round=2, answered=0)["answer"] is None
        second.send_json({"type": "answer", "answer": "unsure"})
        receive(host, phase="question", round=2, answered=1)
        host.send_json({"type": "reveal"})
        result = receive(host, phase="reveal", round=2)
        assert result["counts"]["unsure"] == 1
        assert scores(result) == {"Amina": 1, "Omar": 0}
        host.send_json({"type": "end"})
        assert scores(receive(host, phase="finished")) == {"Amina": 1, "Omar": 0}
        host.send_json({"type": "start"})
        restart = receive(host, phase="question", round=1, answered=0)
        assert scores(restart) == {"Amina": 0, "Omar": 0}


def test_player_resume_preserves_the_locked_answer(client):
    with client.websocket_connect(PATH) as host:
        code = host_room(host)["code"]
        with client.websocket_connect(PATH) as player:
            member = join(player, code, "نور")
            host.send_json({"type": "start"})
            question = receive(player, phase="question")
            label = CASES[question["file"]]["label"]
            player.send_json({"type": "answer", "answer": label})
            receive(host, phase="question", answered=1)
        offline = receive(host, phase="question", answered=1)
        assert not offline["players"][0]["connected"]
        with client.websocket_connect(PATH) as resumed:
            resumed.send_json({"type": "resume", "code": code, "token": member["token"]})
            receive(resumed, "welcome", role="player", name="نور")
            state = receive(resumed, phase="question", answered=1, answer=label)
            assert state["players"] == [{"name": "نور", "score": 0, "connected": True}]
            host.send_json({"type": "reveal"})
            assert scores(receive(resumed, phase="reveal")) == {"نور": 1}


def test_invalid_answer_and_duplicate_vote_do_not_alter_score(client):
    with client.websocket_connect(PATH) as host, client.websocket_connect(PATH) as player:
        join(player, host_room(host)["code"], "Ali")
        host.send_json({"type": "start"})
        question = receive(player, phase="question")
        player.send_json({"type": "answer", "answer": "invalid"})
        assert receive(player, "error")["message"]
        label = CASES[question["file"]]["label"]
        player.send_json({"type": "answer", "answer": label})
        receive(player, phase="question", answered=1)
        player.send_json({"type": "answer", "answer": "unsure"})
        assert receive(player, "error")["message"]
        host.send_json({"type": "reveal"})
        state = receive(host, phase="reveal")
        assert state["answered"] == 1 and state["counts"][label] == 1
        assert scores(state) == {"Ali": 1}


def test_host_resume_and_full_game_finish(client):
    with client.websocket_connect(PATH) as player:
        with client.websocket_connect(PATH) as host:
            welcome = host_room(host)
            join(player, welcome["code"], "Salma")
            host.send_json({"type": "start"})
            first = receive(player, phase="question")
            host.close()
        with client.websocket_connect(PATH) as resumed:
            resumed.send_json(
                {"type": "resume", "code": welcome["code"], "token": welcome["token"]}
            )
            receive(resumed, "welcome", role="host")
            files = set()
            for number in range(1, first["total"] + 1):
                question = receive(resumed, phase="question", round=number)
                files.add(question["file"])
                player.send_json({"type": "answer", "answer": CASES[question["file"]]["label"]})
                receive(resumed, phase="question", round=number, answered=1)
                resumed.send_json({"type": "reveal"})
                assert scores(receive(resumed, phase="reveal", round=number)) == {"Salma": number}
                resumed.send_json({"type": "next"})
            assert len(files) == first["total"] == 5
            assert scores(receive(player, phase="finished")) == {"Salma": first["total"]}


def test_invalid_player_name(client):
    with client.websocket_connect(PATH) as host, client.websocket_connect(PATH) as player:
        player.send_json({"type": "join", "name": "   ", "code": host_room(host)["code"]})
        assert receive(player, "error")["message"] == "Invalid name"
