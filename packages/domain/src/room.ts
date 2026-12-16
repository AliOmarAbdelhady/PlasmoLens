// Messages exchanged over /api/v1/rooms. Only the server decides scores and reveals labels.
export type RoomLabel = "Parasitized" | "Uninfected";
export type RoomAnswer = RoomLabel | "unsure";

export type RoomCommand =
  | { type: "host" }
  | { type: "join"; code: string; name: string }
  | { type: "resume"; code: string; token: string }
  | { type: "start" | "reveal" | "next" | "end" }
  | { type: "answer"; answer: RoomAnswer };

export interface RoomWelcome {
  type: "welcome";
  code: string;
  token: string;
  role: "host" | "player";
  name: string;
}

export interface RoomState {
  type: "state";
  code: string;
  phase: "lobby" | "question" | "reveal" | "finished";
  round: number;
  total: number;
  players: { name: string; score: number; connected: boolean }[];
  answered: number;
  file: string | null;
  label: RoomLabel | null;
  decision: RoomLabel | null;
  counts: Record<RoomAnswer, number> | null;
  answer: RoomAnswer | null;
}

export type RoomMessage = RoomWelcome | RoomState | { type: "error"; message: string };
