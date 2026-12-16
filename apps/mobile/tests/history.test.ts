// On-device history: saved locally, newest first, at most 25, removable (DECISIONS 2026-12-11).
jest.mock("expo-file-system", () => {
  const files = new Map<string, string>();
  const dirs = new Set<string>();
  const join = (p: { uri: string } | string, n?: string) => (n ? `${typeof p === "string" ? p : p.uri}/${n}` : typeof p === "string" ? p : p.uri);
  class File {
    uri: string;
    constructor(p: { uri: string } | string, n?: string) { this.uri = join(p, n); }
    get name() { return this.uri.split("/").pop() ?? ""; }
    get exists() { return files.has(this.uri); }
    textSync() { return files.get(this.uri) ?? ""; }
    write(s: string) { files.set(this.uri, s); }
    writeSync(s: string) { files.set(this.uri, s); }
    delete() { files.delete(this.uri); }
    async copy(to: File) { files.set(to.uri, files.get(this.uri) ?? "bytes"); }
  }
  class Directory {
    uri: string;
    constructor(p: { uri: string } | string, n?: string) { this.uri = join(p, n); }
    get exists() { return dirs.has(this.uri); }
    create() { dirs.add(this.uri); }
  }
  return { File, Directory, Paths: { document: { uri: "doc" }, cache: { uri: "cache" } }, __files: files };
});

import fixture from "../../web/src/test/fixtures/analysis.json";
import type { AnalysisResult } from "@plasmolens/api-client";
import { history } from "@/lib/history";

const result = fixture as unknown as AnalysisResult;
const fs = jest.requireMock("expo-file-system") as { __files: Map<string, string> };

beforeEach(() => history.clear());

test("adds, lists newest first and reads back the full result", async () => {
  fs.__files.set("cache/a.png", "a");
  fs.__files.set("cache/b.png", "b");
  await history.add({ id: "1", createdAt: "2026-12-13T10:00:00Z", filename: "a.png", result, sourceUri: "cache/a.png" });
  await history.add({ id: "2", createdAt: "2026-12-13T11:00:00Z", filename: "b.png", result, sourceUri: "cache/b.png", truth: "Parasitized" });
  expect(history.list().map((r) => r.id)).toEqual(["2", "1"]);
  const e = history.get("2");
  expect(e?.image).toBe("doc/history/2.png");
  expect(e?.truth).toBe("Parasitized");
  expect(e?.result.decision).toBe(result.decision);
  expect(fs.__files.get("doc/history/2.png")).toBe("b");
});

test("keeps only the newest 25 and deletes the files of older ones", async () => {
  for (let i = 0; i < 27; i++) {
    fs.__files.set(`cache/${i}.png`, "x");
    await history.add({ id: String(i), createdAt: "2026-12-13T10:00:00Z", filename: `${i}.png`, result, sourceUri: `cache/${i}.png` });
  }
  expect(history.list()).toHaveLength(25);
  expect(history.get("0")).toBeUndefined();
  expect(fs.__files.has("doc/history/0.json")).toBe(false);
});

test("remove and clear delete entries and their files", async () => {
  fs.__files.set("cache/a.png", "a");
  await history.add({ id: "x", createdAt: "2026-12-13T10:00:00Z", filename: "a.png", result, sourceUri: "cache/a.png" });
  history.remove("x");
  expect(history.list()).toEqual([]);
  expect(fs.__files.has("doc/history/x.png")).toBe(false);
});

test("stores image file names, not absolute container paths", async () => {
  fs.__files.set("cache/c.png", "c");
  await history.add({ id: "3", createdAt: "2026-12-13T12:00:00Z", filename: "c.png", result, sourceUri: "cache/c.png" });
  expect(JSON.parse(fs.__files.get("doc/history-index.json") ?? "[]")[0].image).toBe("3.png");
  expect(JSON.parse(fs.__files.get("doc/history/3.json") ?? "{}").image).toBe("3.png");
  expect(history.get("3")?.image).toBe("doc/history/3.png");
});

test("old absolute URIs resolve into the current folder; a corrupt index is ignored", () => {
  jest.isolateModules(() => {
    fs.__files.set("doc/history-index.json", JSON.stringify([{ id: "9", image: "file:///old-uuid/Documents/history/9.png", createdAt: "", filename: "x.png", decision: "Uninfected", probability: 0.1, flagged: false }]));
    const { history: h } = jest.requireActual("@/lib/history") as typeof import("@/lib/history");
    expect(h.list()[0].image).toBe("doc/history/9.png");
  });
  jest.isolateModules(() => {
    fs.__files.set("doc/history-index.json", JSON.stringify({ not: "an array" }));
    const { history: h } = jest.requireActual("@/lib/history") as typeof import("@/lib/history");
    expect(h.list()).toEqual([]);
  });
});
