// Cloudflare Pages supplies these bindings at request time. Keep them outside the SPA.
interface Context {
  request: Request;
  env: { PLASMOLENS_API?: string; PROXY_SECRET?: string };
}

export async function onRequest({ request, env }: Context): Promise<Response> {
  const incoming = new URL(request.url);
  let target: URL;
  try {
    target = new URL(env.PLASMOLENS_API ?? "");
  } catch {
    return new Response("API gateway is not configured", { status: 503 });
  }
  if (target.protocol !== "https:" || target.origin === incoming.origin ||
      target.username || target.password || target.pathname !== "/" ||
      target.search || target.hash || !env.PROXY_SECRET) {
    return new Response("API gateway is not configured", { status: 503 });
  }

  // Only the path and query come from the visitor. Keep the upstream origin fixed.
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  const outgoing = new Request(target.href, request);
  outgoing.headers.delete("Host");
  outgoing.headers.delete("Cookie");
  outgoing.headers.delete("Authorization");
  outgoing.headers.delete("X-Client-IP");
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) outgoing.headers.set("X-Client-IP", ip);
  outgoing.headers.set("X-Proxy-Secret", env.PROXY_SECRET);
  outgoing.headers.set("X-Request-ID", crypto.randomUUID());

  try {
    // Preserve the original upgrade response and stream normal uploads/downloads.
    // Redirects must never forward the gateway header to a different host.
    return await fetch(outgoing, { redirect: "manual" });
  } catch {
    return new Response("API unavailable", { status: 502 });
  }
}
