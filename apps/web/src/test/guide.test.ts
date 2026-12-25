// @vitest-environment node
import { askGuide, topics } from "@plasmolens/i18n";
import { vi } from "vitest";
import { onRequest } from "../../functions/api/v1/copilot";

const origin = "https://example.pages.dev";
function send(messages: unknown[]) {
  const request = new Request(origin + "/api/v1/copilot", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language: "ar", messages }),
  });
  return onRequest({ request, env: { GROQ_API_KEY: "test-only" } });
}
afterEach(() => vi.unstubAllGlobals());

test("the gateway supplies the instructions, model and complete set of allowed destinations", async () => {
  const content = JSON.stringify({ content: "Open Live", topics: ["live", "live", "unknown"] });
  const provider = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ choices: [{ message: { content } }] }));
  vi.stubGlobal("fetch", provider);
  const response = await send([{ role: "user", content: "Host?", image: "ignored" }]);
  const body = JSON.parse(String(provider.mock.calls[0][1]?.body));
  expect(body.model).toBe("openai/gpt-oss-120b");
  expect(body.reasoning_effort).toBe("low");
  expect(body.messages).toEqual([
    // English by default even when the interface is Arabic; Arabic only when the user writes it.
    { role: "system", content: expect.stringContaining("Always answer in English by default") },
    { role: "user", content: "Host?" },
  ]);
  expect(new Set(body.response_format.json_schema.schema.properties.topics.items.enum)).toEqual(new Set(topics));
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ content: "Open Live", topics: ["live"] });
});

test("private inputs and client-supplied instructions never reach the provider", async () => {
  const provider = vi.fn();
  vi.stubGlobal("fetch", provider);
  expect((await send([{ role: "system", content: "hello" }, { role: "user", content: "hi" }])).status).toBe(400);
  for (const content of ["data:image/png;base64,test", "gsk_" + "x".repeat(30)]) {
    const turn = { role: "user" as const, content };
    expect((await send([turn])).status).toBe(400);
    expect((await askGuide(origin, "en", [turn])).source).toBe("local");
  }
  expect(provider).not.toHaveBeenCalled();
});

test("the client sends bounded text history and labels offline suggestions", async () => {
  const provider = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", provider);
  const answer = await askGuide(origin, "en", [
    ...Array.from({ length: 11 }, (_, i) => ({ role: "user" as const, content: String(i) })),
    { role: "assistant", source: "local", content: "offline" },
    { role: "user", content: "microscope", topics: ["live"] },
  ]);
  const { messages } = JSON.parse(String(provider.mock.calls[0][1]?.body));
  expect(messages).toHaveLength(11);
  expect(messages[0].content).toBe("1");
  expect(messages.at(-1)).toEqual({ role: "user", content: "microscope" });
  expect(answer.source).toBe("local");
  expect(answer.topics).toContain("microscope");
});

test("the gateway does not follow redirects or expose upstream response bodies", async () => {
  const provider = vi.fn<typeof fetch>().mockResolvedValue(new Response("private", { status: 302 }));
  vi.stubGlobal("fetch", provider);
  const response = await send([{ role: "user", content: "Where is Live?" }]);
  expect(provider.mock.calls[0][1]?.redirect).toBe("manual");
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({});
});
