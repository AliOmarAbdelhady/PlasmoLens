const mockShareAsync = jest.fn();
const mockWritten: unknown[] = [];

jest.mock("expo-sharing", () => ({ shareAsync: (url: string, opts?: object) => mockShareAsync(url, opts) }));
jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  File: class {
    uri: string;
    exists = false;
    constructor(dir: string, name: string) {
      this.uri = `${dir}/${name}`;
    }
    delete() {}
    create() {}
    write(d: unknown) {
      mockWritten.push(d);
    }
  },
}));

import { saveAndShare, shareType } from "@/lib/share";

describe("saveAndShare", () => {
  beforeEach(() => {
    mockShareAsync.mockClear();
    mockWritten.length = 0;
  });

  it("hands the cached file to expo-sharing with its MIME type and UTI (works on Android too)", async () => {
    await saveAndShare('{"a":1}', "cell-plasmolens.json");
    expect(mockWritten).toEqual(['{"a":1}']);
    expect(mockShareAsync).toHaveBeenCalledWith("file:///cache/cell-plasmolens.json", {
      dialogTitle: "cell-plasmolens.json",
      mimeType: "application/json",
      UTI: "public.json",
    });
  });

  it("knows every export type", () => {
    expect(shareType("a.pdf")?.mimeType).toBe("application/pdf");
    expect(shareType("a.png")?.UTI).toBe("public.png");
    expect(shareType("batch.CSV")?.mimeType).toBe("text/csv");
    expect(shareType("noext")).toBeUndefined();
  });
});
