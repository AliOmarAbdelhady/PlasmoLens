"""Temporary teaching games. One ASGI process owns all room state.
https://fastapi.tiangolo.com/advanced/websockets/ — JSON messages and disconnects.
https://uvicorn.dev/concepts/websockets/ — HTTP upgrade and websockets transport.
"""

import asyncio
import json
import secrets
import unicodedata
from dataclasses import dataclass, field
from typing import Any

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from plasmolens_api.compare import _assets
from plasmolens_api.problems import Problem

router = APIRouter()
CHOICES = ("Parasitized", "Uninfected", "unsure")
ROUNDS = 5
MAX_PLAYERS = 150
MAX_ROOMS = 32
Message = dict[str, Any]


@dataclass
class Seat:
    name: str
    score: int = 0
    answer: str | None = None
    socket: WebSocket | None = None
    token: str = field(default_factory=lambda: secrets.token_urlsafe(24))
    changed: asyncio.Event = field(default_factory=asyncio.Event)


@dataclass
class Room:
    code: str
    cases: list[Message]
    host: Seat = field(default_factory=lambda: Seat(""))
    players: list[Seat] = field(default_factory=list)
    phase: str = "lobby"
    index: int = 0
    expiry: asyncio.TimerHandle | None = None

    def notify(self) -> None:
        # A slow connection only needs the latest state, never a queue of past votes.
        for seat in [self.host, *self.players]:
            seat.changed.set()

    def state(self, seat: Seat) -> Message:
        case = self.cases[self.index]
        reveal = self.phase == "reveal"
        answers = [p.answer for p in self.players if p.answer]
        return {
            "type": "state",
            "code": self.code,
            "phase": self.phase,
            "round": self.index + 1,
            "total": ROUNDS,
            "players": [
                {"name": p.name, "score": p.score, "connected": p.socket is not None}
                for p in sorted(self.players, key=lambda p: -p.score)
            ],
            "answered": len(answers),
            "answer": seat.answer,
            "file": case["file"] if self.phase in ("question", "reveal") else None,
            "label": case["label"] if reveal else None,
            "decision": case["decision"] if reveal else None,
            "counts": {a: answers.count(a) for a in CHOICES} if reveal else None,
        }

    def play(self, seat: Seat, msg: dict[str, str]) -> None:
        action = msg.get("type")
        if seat is not self.host:
            if action != "answer" or self.phase != "question" or msg.get("answer") not in CHOICES:
                raise ValueError("Invalid action")
            if seat.answer:
                raise ValueError("Already answered")
            seat.answer = msg["answer"]
        elif action == "start" and self.phase in ("lobby", "finished"):
            self.cases = secrets.SystemRandom().sample(self.cases, len(self.cases))
            self.index = 0
            self.phase = "question"
            for p in self.players:
                p.answer = None
                p.score = 0
        elif action == "reveal" and self.phase == "question":
            self.phase = "reveal"
            for p in self.players:
                p.score += int(p.answer == self.cases[self.index]["label"])
        elif action == "next" and self.phase == "reveal":
            if self.index + 1 == ROUNDS:
                self.phase = "finished"
            else:
                self.index += 1
                self.phase = "question"
                for p in self.players:
                    p.answer = None
        elif action == "end" and self.phase != "finished":
            self.phase = "finished"
        else:
            raise ValueError("Invalid action")
        self.notify()


def enter(ws: WebSocket, rooms: dict[str, Room], msg: dict[str, str]) -> tuple[Room, Seat]:
    mode = msg.get("type")
    if mode == "host":
        if len(rooms) >= MAX_ROOMS:
            raise ValueError("Too many rooms")
        svc = ws.app.state.service
        items = _assets(svc.models_dir, svc.analyzer)["items"]
        if len(items) < ROUNDS:
            raise ValueError("Room closed")
        code = f"{secrets.randbelow(1000000):06d}"
        while code in rooms:
            code = f"{secrets.randbelow(1000000):06d}"
        room = rooms[code] = Room(code, items)
        return room, room.host
    if mode not in ("resume", "join"):
        raise ValueError("Invalid action")
    if msg.get("code") not in rooms:
        raise ValueError("Room not found")
    room = rooms[msg["code"]]
    if mode == "resume":
        for seat in [room.host, *room.players]:
            if seat.token == msg.get("token"):
                return room, seat
        raise ValueError("Session expired")
    if room.phase == "finished":
        raise ValueError("Room closed")
    name = unicodedata.normalize("NFKC", msg.get("name", "")).strip()
    if not 1 <= len(name) <= 24 or not name.isprintable():
        raise ValueError("Invalid name")
    if any(p.name.casefold() == name.casefold() for p in room.players):
        raise ValueError("Name taken")
    if len(room.players) >= MAX_PLAYERS:
        raise ValueError("Room full")
    seat = Seat(name)
    room.players.append(seat)
    return room, seat


async def command(ws: WebSocket) -> dict[str, str]:
    packet = await ws.receive()
    if packet["type"] == "websocket.disconnect":
        raise WebSocketDisconnect()
    raw = packet.get("text")
    if not raw or len(raw) > 512:
        raise ValueError("Invalid action")
    try:
        msg = json.loads(raw)
    except ValueError:
        raise ValueError("Invalid action") from None
    if not isinstance(msg, dict) or not all(isinstance(v, str) for v in msg.values()):
        raise ValueError("Invalid action")
    return msg


async def updates(ws: WebSocket, room: Room, seat: Seat) -> None:
    while seat.socket is ws:
        await seat.changed.wait()
        seat.changed.clear()
        if seat.socket is ws:
            await ws.send_json(room.state(seat))
            await asyncio.sleep(0.04)


@router.websocket("/api/v1/rooms")
async def live(ws: WebSocket) -> None:
    rooms: dict[str, Room] = ws.app.state.rooms
    await ws.accept()
    try:
        room, seat = enter(ws, rooms, await asyncio.wait_for(command(ws), 15))
    except (Problem, ValueError, TimeoutError) as exc:
        await ws.send_json(
            {"type": "error", "message": str(exc) if isinstance(exc, ValueError) else "Room closed"}
        )
        await ws.close()
        return
    except WebSocketDisconnect:
        return
    if room.expiry:
        room.expiry.cancel()
        room.expiry = None
    old, seat.socket = seat.socket, ws
    seat.changed = asyncio.Event()
    sender = None
    try:
        if old:
            await old.close()
        await ws.send_json(
            {
                "type": "welcome",
                "code": room.code,
                "token": seat.token,
                "role": "host" if seat is room.host else "player",
                "name": seat.name,
            }
        )
        room.notify()
        sender = asyncio.create_task(updates(ws, room, seat))
        while seat.socket is ws:
            try:
                msg = await asyncio.wait_for(command(ws), 3600)
                if seat.socket is ws:
                    room.play(seat, msg)
            except ValueError as exc:
                await ws.send_json({"type": "error", "message": str(exc)})
    except TimeoutError:
        await ws.close()
    except WebSocketDisconnect:
        pass
    finally:
        if sender:
            sender.cancel()
        if seat.socket is ws:
            seat.socket = None
            room.notify()
            if not any(p.socket for p in [room.host, *room.players]):
                room.expiry = asyncio.get_running_loop().call_later(300, rooms.pop, room.code, None)
        if sender:
            await asyncio.gather(sender, return_exceptions=True)
