import { expect, test } from "vitest";
import { cn } from "@/lib/cn";

test("named type sizes and colours are separate groups", () => {
  expect(cn("bg-on-shell text-shell", "text-body")).toBe("bg-on-shell text-shell text-body");
  expect(cn("text-title-1 font-bold", "text-para")).toBe("text-title-1 font-bold text-para");
  expect(cn("text-caption-2 text-ink-2")).toBe("text-caption-2 text-ink-2");
});

test("later size or colour still wins within its own group", () => {
  expect(cn("text-subhead", "text-body")).toBe("text-body");
  expect(cn("text-ink", "text-accent")).toBe("text-accent");
  expect(cn("shadow-card", "shadow-tile")).toBe("shadow-tile");
});
