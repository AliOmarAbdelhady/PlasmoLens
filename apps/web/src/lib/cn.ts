import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge must know our named theme values (src/styles.css `@theme`). Without this it reads
 * `text-body` as a colour and drops the real colour class next to it (e.g. `text-shell`).
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["large-title", "title-1", "title-2", "title-3", "body", "subhead", "footnote", "caption", "caption-2", "display", "display-sm"],
      shadow: ["card", "tile", "dialog", "slide"],
      radius: ["card", "well", "control", "slide", "thumb", "small"],
      tracking: ["display", "title"],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
