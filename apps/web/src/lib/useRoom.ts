import type { RoomCommand, RoomMessage, RoomState, RoomWelcome } from "@plasmolens/domain";
import { useEffect, useRef, useState } from "react";

type Login = Extract<RoomCommand, { type: "host" | "join" | "resume" }>;
const key = "plasmolens.live";

function savedSession(code: string): Login | null {
  try {
    const saved: RoomWelcome = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (saved && (!code || (saved.role === "player" && saved.code === code))) {
      return { type: "resume", code: saved.code, token: saved.token };
    }
  } catch { /* Storage is optional. */ }
  return null;
}

function forget() {
  try { sessionStorage.removeItem(key); } catch { /* Storage is optional. */ }
}

export function useRoom(code: string) {
  const [login, connect] = useState<Login | null>(() => savedSession(code));
  const [member, setMember] = useState<RoomWelcome>();
  const [room, setRoom] = useState<RoomState>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [offline, setOffline] = useState(false);
  const socket = useRef<WebSocket | null>(null);

  function reset() {
    connect(null);
    setMember(undefined);
    setRoom(undefined);
    setError("");
    setOffline(false);
    setPending(false);
  }

  function leave() {
    forget();
    reset();
  }

  useEffect(() => {
    if (!login) return;
    let next: Login = login;
    let stopped = false;
    let attempts = 0;
    let timer: number;
    function fail(reason: string) {
      stopped = true;
      if (reason !== "disconnected") forget();
      reset();
      setError(reason);
    }
    function open() {
      const url = new URL("/api/v1/rooms", window.location.href);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(url.href);
      socket.current = ws;
      let ready = false;
      timer = window.setTimeout(() => ws.close(), 30000);
      ws.onopen = () => { if (!stopped) ws.send(JSON.stringify(next)); };
      ws.onmessage = ({ data }) => {
        if (stopped) return;
        const event: RoomMessage = JSON.parse(data);
        if (event.type === "error") {
          if (!ready || event.message === "Room closed" || event.message === "Session expired") {
            fail(event.message);
          } else {
            setError(event.message);
            setPending(false);
          }
        } else if (event.type === "welcome") {
          next = { type: "resume", code: event.code, token: event.token };
          setMember(event);
          try { sessionStorage.setItem(key, JSON.stringify(event)); } catch { /* In-memory resume still works. */ }
        } else if (event.type === "state") {
          window.clearTimeout(timer);
          attempts = 0;
          ready = true;
          setRoom(event);
          setOffline(false);
          setPending(false);
          setError("");
        }
      };
      ws.onclose = () => {
        window.clearTimeout(timer);
        if (stopped) return;
        if (next.type !== "resume" || attempts === 5) {
          fail("disconnected");
          return;
        }
        setOffline(true);
        timer = window.setTimeout(open, 500 * 2 ** attempts++);
      };
    }
    open();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      socket.current?.close();
      socket.current = null;
    };
  }, [login]);

  function send(command: RoomCommand) {
    if (!pending && !offline && socket.current?.readyState === WebSocket.OPEN) {
      setPending(true);
      socket.current.send(JSON.stringify(command));
    }
  }
  return {
    member, room, error, leave, offline, send, busy: pending || offline,
    connecting: !!login && !room,
    resume: !login && error === "disconnected" ? savedSession(code) : null,
    enter: (request: Login) => { setError(""); connect(request); },
  };
}
