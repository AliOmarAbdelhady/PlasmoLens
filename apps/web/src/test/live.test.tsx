import type { RoomMessage, RoomState } from "@plasmolens/domain";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { vi } from "vitest";
import i18n from "@/i18n";
import { Live } from "@/routes/live";

const code = "012345";
const lobby: RoomState = {
  type: "state", code, phase: "lobby", round: 1, total: 5,
  players: [{ name: "Ali", connected: true, score: 0 }],
  answered: 0, file: null, label: null, decision: null, counts: null, answer: null,
};
const question: RoomState = { ...lobby, phase: "question", file: "cell.png" };
const welcome = { type: "welcome", role: "player", code, name: "Ali", token: "private" } as const;

function socket() { return MockSocket.current; }
class MockSocket {
  static OPEN = 1;
  readyState = 1;
  static current: MockSocket;
  constructor() { MockSocket.current = this; }
  send = vi.fn();
  close = vi.fn();
  onopen = () => {};
  onclose = () => {};
  onmessage = (_event: { data: string }) => { void _event; };
  receive(...messages: RoomMessage[]) {
    act(() => messages.forEach(message => this.onmessage({ data: JSON.stringify(message) })));
  }
}

function mount() {
  return render(<I18nextProvider i18n={i18n}>
    <QueryClientProvider client={new QueryClient()}><Live code={code} /></QueryClientProvider>
  </I18nextProvider>);
}
function click(name: string) { fireEvent.click(screen.getByRole("button", { name })); }
function join() {
  mount();
  expect(screen.getByLabelText("Room code")).toHaveValue(code);
  fireEvent.change(screen.getByLabelText("Nickname"), { target: { value: " Ali " } });
  click("Join a game");
  socket().onopen();
  expect(socket().send).toHaveBeenCalledWith(JSON.stringify({ type: "join", code, name: "Ali" }));
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
  vi.stubGlobal("WebSocket", MockSocket);
  vi.stubGlobal("fetch", async () => Response.json({ origin: "https://example.org" }));
});
afterEach(() => {
  sessionStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("scan, answer once, resume the same identity, and wait for the server to reveal", () => {
  vi.useFakeTimers();
  join();
  socket().receive(welcome, question);
  const vote = () => screen.getByRole("button", { name: "Uninfected" });
  expect(vote()).toBeDisabled();
  fireEvent.error(screen.getByAltText("Cell to classify"));
  expect(vote()).toBeDisabled();
  click("Retry");
  expect(vote()).toBeDisabled();
  fireEvent.load(screen.getByAltText("Cell to classify"));
  expect(vote()).toBeEnabled();
  click("Uninfected");
  expect(socket().send).toHaveBeenLastCalledWith(JSON.stringify({ type: "answer", answer: "Uninfected" }));
  expect(screen.getByRole("button", { name: "Parasitized" })).toBeDisabled();
  const locked: RoomState = { ...question, answer: "Uninfected", answered: 1 };
  socket().receive(locked);
  expect(screen.queryByText(/Dataset/)).toBeNull();
  act(() => socket().onclose());
  act(() => vi.advanceTimersByTime(500));
  socket().onopen();
  expect(socket().send).toHaveBeenCalledWith(JSON.stringify({ type: "resume", code, token: welcome.token }));
  socket().receive(welcome, locked);
  expect(screen.getByText(/Your pick/)).toBeInTheDocument();
  socket().receive({ ...locked, phase: "reveal", label: "Uninfected", decision: "Parasitized" });
  expect(screen.getByText(/Dataset · Uninfected/)).toBeInTheDocument();
  expect(screen.getByText(/Model · Parasitized/)).toBeInTheDocument();
  socket().receive({ ...question, round: 2, file: "next.png" });
  expect(vote()).toBeDisabled();
  click("Leave room");
  expect(socket().close).toHaveBeenCalled();
  expect(sessionStorage.getItem("plasmolens.live")).toBeNull();
});

test("host sees the QR, controls progression and sees tied scores", () => {
  mount();
  click("Host a game");
  socket().onopen();
  socket().receive({ ...welcome, name: "", role: "host" }, { ...lobby, players: [] });
  expect(screen.getByRole("img")).toHaveAttribute("src", "/api/v1/rooms/012345/qr.png");
  expect(screen.getByRole("button", { name: "Start game" })).toBeDisabled();
  socket().receive(lobby);
  click("Start game");
  expect(socket().send).toHaveBeenLastCalledWith('{"type":"start"}');
  socket().receive(question);
  expect(screen.queryByRole("button", { name: "Parasitized" })).toBeNull();
  click("Reveal");
  expect(socket().send).toHaveBeenLastCalledWith('{"type":"reveal"}');
  socket().receive({ ...question, phase: "reveal", label: "Parasitized", round: 5 });
  click("See scores");
  expect(socket().send).toHaveBeenLastCalledWith('{"type":"next"}');
  socket().receive({ ...lobby, phase: "finished", players: [
    ...lobby.players, { name: "A", score: 4, connected: true }, { name: "B", score: 4, connected: false },
  ] });
  expect(screen.getAllByRole("listitem").map(row => row.textContent?.[0])).toEqual(["1", "1", "3"]);
  click("Play again");
  expect(socket().send).toHaveBeenLastCalledWith('{"type":"start"}');
});

test("name collision errors and joining are localized", async () => {
  join();
  await act(() => i18n.changeLanguage("ar"));
  socket().receive({ type: "error", message: "Name taken" });
  expect(screen.getByRole("alert")).toHaveTextContent("هذا الاسم مستخدم");
  expect(screen.getByLabelText("رمز الغرفة")).toHaveValue(code);
});

test("a long outage allows the same player to retry without losing the session", () => {
  vi.useFakeTimers();
  join();
  socket().receive(welcome, lobby);
  for (let n = 0; n < 6; n++) {
    act(() => socket().onclose());
    act(() => vi.advanceTimersByTime(500 * 2 ** n));
  }
  click("Retry");
  socket().onopen();
  expect(socket().send).toHaveBeenCalledWith(JSON.stringify({ type: "resume", code, token: welcome.token }));
  socket().receive({ type: "error", message: "Session expired" });
  expect(screen.getByRole("alert")).toHaveTextContent("Your session expired");
  expect(sessionStorage.getItem("plasmolens.live")).toBeNull();
});
