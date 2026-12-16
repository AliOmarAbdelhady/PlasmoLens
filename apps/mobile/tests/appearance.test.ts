const mockFiles = new Map<string, string>();

jest.mock("expo-file-system", () => ({
  Paths: { document: "doc" },
  File: class {
    key: string;
    constructor(dir: string, name: string) {
      this.key = `${dir}/${name}`;
    }
    get exists() {
      return mockFiles.has(this.key);
    }
    create() {
      mockFiles.set(this.key, "");
    }
    textSync() {
      return mockFiles.get(this.key) ?? "";
    }
    writeSync(s: string) {
      mockFiles.set(this.key, s);
    }
  },
}));
const mockScheme = jest.fn();
jest.mock("react-native", () => ({ Appearance: { setColorScheme: mockScheme } }));

function launch() {
  let mod!: typeof import("@/lib/appearance");
  jest.isolateModules(() => {
    mod = jest.requireActual("@/lib/appearance");
  });
  return mod;
}

test("follows system until overridden, restores at launch and resets", () => {
  const app = launch();
  expect(app.readMode()).toBe("auto");
  for (const mode of ["dark", "light", "auto"] as const) {
    expect(app.setMode(mode)).toBe(true);
    expect(mockScheme).toHaveBeenCalledWith(mode);
    mockScheme.mockClear();
    expect(launch().readMode()).toBe(mode);
    if (mode !== "auto") expect(mockScheme).toHaveBeenCalledWith(mode);
  }
  mockFiles.set("doc/appearance.txt", "invalid");
  expect(launch().readMode()).toBe("auto");
});
