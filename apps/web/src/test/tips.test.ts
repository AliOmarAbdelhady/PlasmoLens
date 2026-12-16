import { beforeEach, expect, test } from "vitest";
import { tips } from "@/lib/tips";

const KEY = "plasmolens.tips";
beforeEach(() => { localStorage.clear(); tips.reload(); });

test("each screen's tips show once and the choice is stored", () => {
  expect(tips.shouldShow("analyse")).toBe(true);
  tips.markSeen("analyse");
  expect(tips.shouldShow("analyse")).toBe(false);
  expect(tips.shouldShow("result")).toBe(true);
  expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ off: false, seen: ["analyse"] });
});

test("Skip turns all tips off; Show tips again resets", () => {
  tips.turnOff();
  expect(tips.shouldShow("batch")).toBe(false);
  tips.reset();
  expect(tips.shouldShow("batch")).toBe(true);
});

test("a corrupt stored value is ignored", () => {
  localStorage.setItem(KEY, "{oops");
  tips.reload();
  expect(tips.get()).toEqual({ off: false, seen: [] });
  localStorage.setItem(KEY, JSON.stringify({ off: 1, seen: ["result", 3] }));
  tips.reload();
  expect(tips.get()).toEqual({ off: false, seen: ["result"] });
});
