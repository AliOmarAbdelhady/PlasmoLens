/**
 * The one place the apps talk to the API. Same origin by default ("/api/v1/..."): the web app
 * is served behind the gateway / Vite proxy, so no CORS. The mobile app sets an absolute base.
 */
let baseUrl = "";

export function setApiBaseUrl(url: string): void {
  baseUrl = url.replace(/\/$/, "");
}

/** RFC 9457 problem details, with the stable `code` the apps translate. */
export class ApiProblem extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly detail: string,
  ) {
    super(detail || title);
    this.name = "ApiProblem";
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${url}`, init);
  } catch {
    throw new ApiProblem(0, "network", "Network error", "The server could not be reached.");
  }
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok) {
    if (type.includes("json")) {
      const p = (await res.json()) as Partial<{ code: string; title: string; detail: string }>;
      throw new ApiProblem(res.status, p.code ?? `http_${res.status}`, p.title ?? res.statusText,
        p.detail ?? "");
    }
    throw new ApiProblem(res.status, `http_${res.status}`, res.statusText, "");
  }
  const data = type.includes("json") ? await res.json() : await res.blob();
  return { data, status: res.status, headers: res.headers } as T;
}
