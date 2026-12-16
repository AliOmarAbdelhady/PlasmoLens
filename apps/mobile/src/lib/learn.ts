// https://react.dev/learn/updating-arrays-in-state — update lesson history immutably.
// https://docs.expo.dev/versions/latest/sdk/filesystem/ — small synchronous progress file.
import { File, Paths } from "expo-file-system";
import { teachingApiV1TeachingGet, type TeachingCase } from "@plasmolens/api-client";
import "./api";

export const labels = ["Parasitized", "Uninfected"] as const;
export type Label = (typeof labels)[number];
export type Cell = TeachingCase & { label: Label; decision: Label };

function validCell(x: TeachingCase): x is Cell {
  return (
    typeof x.file === "string" &&
    labels.some((label) => label === x.label) &&
    labels.some((label) => label === x.decision) &&
    Number.isFinite(x.probability_parasitized) &&
    x.probability_parasitized >= 0 &&
    x.probability_parasitized <= 1 &&
    Number.isInteger(x.fold) &&
    Number.isFinite(x.spot_area_ratio) &&
    Number.isInteger(x.n_spots)
  );
}

export async function loadTeaching(): Promise<Cell[]> {
  const response = await teachingApiV1TeachingGet();
  if (response.status !== 200) throw new Error("Teaching data unavailable");
  const { items } = response.data;
  if (
    !Array.isArray(items) ||
    items.length < 5 ||
    new Set(items.map((x) => x.file)).size !== items.length ||
    !items.every(validCell)
  ) {
    throw new Error("Invalid teaching data");
  }
  return items;
}

export function normalizeCode(input: string) {
  return input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).trim();
}

// The code is a public shuffle seed. Sorting by filename first keeps server order irrelevant.
export function deck(cells: Cell[], code: string, round: number) {
  const copy = cells.slice().sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  let seed = Number(code);
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return Array.from({ length: 5 }, (_, i) => copy[(round * 5 + i) % copy.length]);
}

export const topics = ["border", "stain", "noise", "model"] as const;
export type Topic = (typeof topics)[number];
export type Progress = Record<Topic, { attempts: number; hits: number }>;
const progressFile = new File(Paths.document, "academy-v1.json");

export function loadProgress(): Progress {
  let data: Partial<Progress> = {};
  try {
    if (progressFile.exists) data = JSON.parse(progressFile.textSync());
  } catch {
    /* Recover unreadable local progress. */
  }
  return Object.fromEntries(
    topics.map((topic) => {
      const item = data?.[topic];
      return [
        topic,
        item &&
        Number.isSafeInteger(item.hits) &&
        Number.isSafeInteger(item.attempts) &&
        item.attempts >= item.hits &&
        item.hits >= 0
          ? item
          : { attempts: 0, hits: 0 },
      ];
    }),
  ) as Progress;
}

export function saveProgress(progress: Progress) {
  try {
    if (!progressFile.exists) progressFile.create();
    progressFile.writeSync(JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function practiceOrder(progress: Progress) {
  const rate = (topic: Topic) => {
    const { hits, attempts } = progress[topic];
    return attempts ? hits / attempts : -1;
  };
  return [...topics].sort((a, b) => rate(a) - rate(b) || progress[a].attempts - progress[b].attempts);
}
