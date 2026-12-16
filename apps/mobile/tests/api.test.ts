jest.mock("expo-file-system", () => ({
  File: class {
    async arrayBuffer() { return new Uint8Array([1, 2, 3]).buffer; }
  },
}));

import { filePart, type UploadPart } from "@/lib/api";

test("file parts keep the picked name and a sensible type", () => {
  expect(filePart("file:///a/cell.png", "cell.png")).toMatchObject({ name: "cell.png", type: "image/png" });
  expect(filePart("file:///a/x.webp", "x.webp")).toMatchObject({ type: "image/webp" });
  expect(filePart("file:///a/p", "photo", "image/jpeg")).toMatchObject({ type: "image/jpeg" });
});

test("file parts send the file bytes unchanged (Expo fetch reads bytes())", async () => {
  const part = filePart("file:///a/cell.png", "cell.png") as unknown as UploadPart;
  expect(Array.from(await part.bytes())).toEqual([1, 2, 3]);
});
