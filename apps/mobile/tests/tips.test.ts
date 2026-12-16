const mockFiles = new Map<string, string>();

jest.mock("expo-file-system", () => ({
  Paths: { document: "doc" },
  File: class {
    key: string;
    constructor(dir: string, name: string) { this.key = `${dir}/${name}`; }
    get exists() { return mockFiles.has(this.key); }
    create() { mockFiles.set(this.key, ""); }
    textSync() { return mockFiles.get(this.key) ?? ""; }
    write(s: string) { mockFiles.set(this.key, s); }
  },
}));

function load() {
  let mod!: typeof import("@/lib/tips");
  jest.isolateModules(() => { mod = jest.requireActual("@/lib/tips"); });
  return mod.tips;
}

describe("tips store", () => {
  beforeEach(() => mockFiles.clear());

  it("shows every screen's tips on first launch, then not after they are seen", () => {
    const tips = load();
    expect(tips.shouldShow("analyse")).toBe(true);
    tips.markSeen("analyse");
    expect(tips.shouldShow("analyse")).toBe(false);
    expect(tips.shouldShow("result")).toBe(true);
    expect(load().shouldShow("analyse")).toBe(false); // persisted across launches
  });

  it("Skip turns all tips off; Show tips again brings them back", () => {
    const tips = load();
    tips.turnOff();
    expect(load().shouldShow("batch")).toBe(false);
    tips.reset();
    expect(load().shouldShow("batch")).toBe(true);
  });

  it("ignores a corrupt file", () => {
    mockFiles.set("doc/tips.json", "{not json");
    expect(load().get()).toEqual({ off: false, seen: [] });
    mockFiles.set("doc/tips.json", JSON.stringify({ off: "yes", seen: [1, "result"] }));
    expect(load().get()).toEqual({ off: false, seen: ["result"] });
  });
});
