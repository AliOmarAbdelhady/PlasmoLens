// @vitest-environment node
import { vi } from "vitest";
import { onRequest } from "../../functions/api/[[path]]";

const site = "https://example.pages.dev";
const env = { PLASMOLENS_API: "https://api.example.org", PROXY_SECRET: "test-only" };

afterEach(() => vi.unstubAllGlobals());

test("the gateway streams the body and preserves the full API path, query, and response", async () => {
  const path = "/api/v1/analyses?step=a%20b&step=c";
  const request = new Request(site + path, {
    method: "POST", body: "sample",
    headers: { "CF-Connecting-IP": "192.0.2.8", "Cookie": "session=example" },
  });
  const response = new Response("result", { status: 201 });
  const forward = vi.fn(async () => response);
  vi.stubGlobal("fetch", forward);
  expect(await onRequest({ request, env })).toBe(response);
  const [outgoing, init] = vi.mocked(fetch).mock.calls[0] as [Request, RequestInit];
  expect(outgoing.url).toBe(env.PLASMOLENS_API + path);
  expect(outgoing.method).toBe("POST");
  expect(await outgoing.text()).toBe("sample");
  expect(outgoing.headers.has("Cookie")).toBe(false);
  expect(outgoing.headers.get("X-Client-IP")).toBe("192.0.2.8");
  expect(outgoing.headers.get("X-Proxy-Secret")).toBe(env.PROXY_SECRET);
  expect(init.redirect).toBe("manual");
});

test("the upgrade and original WebSocket response pass through intact", async () => {
  const request = new Request(site + "/api/v1/rooms", {
    headers: { Upgrade: "websocket", Origin: site },
  });
  // Node's Response constructor cannot represent a Cloudflare switching-protocols response.
  const response = { status: 101, webSocket: {} };
  vi.stubGlobal("fetch", vi.fn(async () => response));
  expect(await onRequest({ request, env })).toBe(response);
  const outgoing = vi.mocked(fetch).mock.calls[0][0] as Request;
  expect(outgoing.url).toBe(env.PLASMOLENS_API + "/api/v1/rooms");
  expect(outgoing.headers.get("Upgrade")).toBe("websocket");
  expect(outgoing.headers.get("Origin")).toBe(site);
  expect(outgoing.headers.get("X-Proxy-Secret")).toBe(env.PROXY_SECRET);
});

test("unconfigured, recursive or invalid upstreams stay unavailable", async () => {
  const request = new Request(site + "/api/v1/booth/site");
  vi.stubGlobal("fetch", vi.fn());
  for (const settings of [{}, { ...env, PROXY_SECRET: "" }, { ...env, PLASMOLENS_API: site },
    { ...env, PLASMOLENS_API: "http://example.org" }, { ...env, PLASMOLENS_API: "bad URL" }]) {
    expect((await onRequest({ request, env: settings })).status).toBe(503);
  }
  expect(fetch).not.toHaveBeenCalled();
});

test("a failed upstream produces a gateway response", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error()));
  const request = new Request(site + "/api/v1/booth/site");
  expect((await onRequest({ request, env })).status).toBe(502);
});
