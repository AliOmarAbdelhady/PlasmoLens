// Check the exact browser build plus the protected API through the public gateway.
// https://nodejs.org/api/globals.html#class-websocket
// https://developer.mozilla.org/en-US/docs/Web/API/WebSocket
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";

const site = "https://plasmolens.pages.dev";
const bundle = readFileSync(process.argv[2], "utf8").match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(bundle, "Missing app entry");
async function get(path) {
  const response = await fetch(site + path, {signal: AbortSignal.timeout(15000)});
  if (response.status !== 200) {
    const body = (await response.text()).slice(0, 600);
    assert.fail(`${path} returned ${response.status} (cf-ray ${response.headers.get("cf-ray")}, cf-mitigated ${response.headers.get("cf-mitigated")}): ${body}`);
  }
  return response;
}
for (let i = 0; i < 20; i++) {
  if ((await (await get("/studio")).text()).includes(bundle)) break;
  if (i === 19) throw Error("The public site has not switched to this build");
  await wait(3000);
}
assert.match((await get(bundle)).headers.get("content-type"), /javascript/);
assert.ok((await (await get("/copilot")).text()).includes(bundle));
// The SPA fallback answers unknown paths with HTML, so check the type of each public file.
assert.match((await get("/robots.txt")).headers.get("content-type"), /text\/plain/);
assert.match((await get("/sitemap.xml")).headers.get("content-type"), /xml/);
assert.match((await get("/social-card.jpg")).headers.get("content-type"), /image\/jpeg/);
assert.equal((await get("/")).headers.get("x-frame-options"), "DENY");
// An empty conversation checks the Pages route and secret binding without invoking Groq.
const chat = await fetch(site + "/api/v1/copilot", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({messages: []}),
  signal: AbortSignal.timeout(15000),
});
assert.equal(chat.status, 400, "Expected the configured Copilot gateway to reject an empty conversation");
assert.equal(chat.headers.get("cache-control"), "no-store");
assert.equal((await (await get("/api/v1/health")).json()).status, "ok");
assert.equal((await (await get("/api/v1/teaching")).json()).items.length, 20);
assert.match((await get("/api/v1/booth/1/qr.png")).headers.get("content-type"), /image\/png/);
const ws = new WebSocket("wss://plasmolens.pages.dev/api/v1/rooms");
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error("WebSocket timeout")), 15000);
    ws.onopen = () => ws.send(JSON.stringify({type:"join",code:"invalid",name:"CI"}));
    ws.onerror = () => reject(Error("WebSocket failed"));
    ws.onmessage = ({data}) => {
      clearTimeout(timeout);
      const message = JSON.parse(data);
      if (message.type === "error" && message.message === "Room not found") resolve();
      else reject(Error("Unexpected room response"));
    };
  });
} finally {
  ws.close();
}
console.log("Verified production bundle, directory, Copilot, health, teaching gallery, QR and live transport.");
