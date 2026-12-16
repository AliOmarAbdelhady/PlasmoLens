import { ar } from "./ar";
import { en } from "./en";
import { findTopics, topics, type Topic } from "./search";

export type GuideTurn = {
  role: "user" | "assistant";
  content: string;
  topics?: Topic[];
  source?: "local" | "groq";
};

export async function askGuide(
  origin: string,
  lang: string,
  turns: GuideTurn[],
  signal?: AbortSignal,
): Promise<GuideTurn> {
  const sensitive = /(?:gsk_|cfat_|ghp_|github_pat_|sk-)[A-Za-z0-9_-]{14,}|data:image\//i;
  const messages = turns
    .filter((turn) => !sensitive.test(turn.content) && turn.source !== "local")
    .slice(-11)
    .map(({ role, content }) => ({ role, content: content.trim().slice(0, 1200) }));
  const language = lang.startsWith("ar") ? "ar" : "en";
  const query = messages.at(-1)?.content ?? "";
  const strings = language === "ar" ? ar : en;
  if (sensitive.test(turns.at(-1)?.content ?? ""))
    return { role: "assistant", content: strings.chat.privateText, source: "local" };
  if (!query || messages.at(-1)?.role !== "user") throw new Error("Missing question");
  const control = new AbortController();
  const abort = () => control.abort();
  if (signal?.aborted) throw new Error("Cancelled");
  signal?.addEventListener("abort", abort);
  const timeout = setTimeout(abort, 30000);
  try {
    const response = await fetch(origin.replace(/\/$/, "") + "/api/v1/copilot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language, messages }),
      signal: control.signal,
    });
    if (!response.ok) throw new Error("Help unavailable");
    const data = (await response.json()) as { content: string; topics: Topic[] };
    if (typeof data.content !== "string" || !data.content.trim() || !Array.isArray(data.topics))
      throw new Error("Invalid reply");
    return {
      role: "assistant",
      content: data.content.trim(),
      topics: data.topics.filter((t) => topics.includes(t)).slice(0, 4),
      source: "groq",
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    const matches = findTopics(query).slice(0, 3);
    const previous = turns.at(-2)?.topics ?? [];
    const links = matches.length ? matches : previous;
    return {
      role: "assistant",
      content:
        strings.chat.unavailable +
        " " +
        (links.length ? strings.copilot.guide[links[0]] : strings.copilot.noMatch),
      topics: links,
      source: "local",
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
