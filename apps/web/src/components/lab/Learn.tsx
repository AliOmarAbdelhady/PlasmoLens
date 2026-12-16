// https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage — origin-local progress can be unavailable.
// https://react.dev/learn/updating-arrays-in-state — keep locked picks immutable.
import { teachingApiV1TeachingGet, type TeachingCase } from "@plasmolens/api-client";
import type { HistoryEntry } from "@plasmolens/domain";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Competition, Playback, example } from "./Playback";

const panel = "space-y-4 rounded-card bg-elevated p-5";
const actions = "flex flex-wrap gap-3";

export default function Learn({ tool, entry }: { tool: string; entry?: HistoryEntry }) {
  const { t } = useTranslation();
  if (tool === "competition") return <Competition />;
  if (tool === "academy") return <Academy />;
  if (tool === "challenge") return <Challenge />;
  return entry ? <Playback key={entry.id} entry={entry} /> : <p>{t("steps.none")}</p>;
}

async function teaching() {
  const response = await teachingApiV1TeachingGet();
  if (response.status !== 200 || response.data.items.length < 5) throw new Error("Examples unavailable");
  return response.data.items;
}

function Challenge() {
  const { t } = useTranslation();
  const data = useQuery({ queryKey: ["teaching"], queryFn: teaching, retry: false, networkMode: "always" });
  const [round, start] = useState<TeachingCase[]>();
  if (round) return <Round cells={round} leave={() => start(undefined)} />;
  function choose(level: string) {
    const ordered = [...(data.data ?? [])].sort(
      (a, b) => Math.abs(a.probability_parasitized - 0.5) - Math.abs(b.probability_parasitized - 0.5),
    );
    const n = Math.max(5, Math.floor(ordered.length / 2));
    const pool = level === "hard" ? ordered.slice(0, n) : level === "easy" ? ordered.slice(-n) : ordered;
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    start(pool.slice(0, 5));
  }
  return (
    <section className={panel}>
      <h2 className="text-title-2 font-bold">{t("learn.challenge")}</h2>
      <p>{t("learn.intro")}</p>
      <p className="text-subhead text-ink-2">{t("learn.level")}</p>
      {data.isPending ? (
        <p role="status">{t("common.loading")}</p>
      ) : data.isError ? (
        <>
          <p role="alert">{t("mobile.demoUnavailable")}</p>
          <Button onClick={() => void data.refetch()}>{t("learn.retry")}</Button>
        </>
      ) : (
        <div className={actions}>
          {["easy", "mixed", "hard"].map((level) => (
            <Button
              key={level}
              variant={level === "mixed" ? "primary" : "secondary"}
              onClick={() => choose(level)}
            >
              {t("learn." + level)}
            </Button>
          ))}
        </div>
      )}
      <p className="text-footnote text-ink-2">{t("learn.method")}</p>
    </section>
  );
}

function Round({ cells, leave }: { cells: TeachingCase[]; leave: () => void }) {
  const { t } = useTranslation();
  const [index, next] = useState(0);
  const [picks, pick] = useState<string[]>([]);
  // https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/load_event — wait for this image.
  // https://react.dev/learn/preserving-and-resetting-state — each new key creates a fresh image.
  const [loaded, setLoaded] = useState("");
  const [missing, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const cell = cells[index],
    answer = picks[index];
  const you = picks.filter((a, i) => cells[i].label === a).length;
  const ai = picks.filter((_, i) => cells[i].label === cells[i].decision).length;
  const label = (a: string) => t(a === "unsure" ? "learn.unsure" : "decision." + a);
  const score = <p className="text-title-3 font-bold text-accent">{t("learn.score", { you, ai })}</p>;
  if (!cell)
    return (
      <section className={panel}>
        <p>{t("learn.done")}</p>
        <h2 className="text-title-1 font-bold">
          {t(you === ai ? "learn.tie" : you > ai ? "learn.win" : "learn.loss")}
        </h2>
        {score}
        <p>{t("learn.method")}</p>
        <Button onClick={leave}>{t("learn.again")}</Button>
      </section>
    );
  const imageKey = cell.file + ":" + attempt;
  return (
    <section className="grid items-center gap-5 rounded-card bg-elevated p-5 md:grid-cols-2">
      <img
        key={imageKey}
        onLoad={() => setLoaded(imageKey)}
        className="specimen h-[38dvh] w-full rounded-well object-contain md:h-[50dvh]"
        src={"/demo/" + encodeURIComponent(cell.file)}
        alt={t("learn.cell", { n: index + 1 })}
        onError={() => fail(true)}
      />
      <div className="space-y-4">
        <p>{t("learn.cell", { n: index + 1 })}</p>
        {score}
        {missing ? (
          <>
            <p role="alert">{t("mobile.demoUnavailable")}</p>
            <Button
              onClick={() => {
                fail(false);
                retry(attempt + 1);
              }}
            >
              {t("learn.retry")}
            </Button>
          </>
        ) : !answer ? (
          <>
            <h2 className="text-title-2 font-semibold">{t("learn.guess")}</h2>
            <div className={actions}>
              {["Parasitized", "Uninfected", "unsure"].map((a) => (
                <Button variant="secondary" disabled={loaded !== imageKey} key={a} onClick={() => pick([...picks, a])}>
                  {label(a)}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-3" aria-live="polite">
            <h2 className="text-title-2 font-bold">
              {t(answer === cell.label ? "learn.right" : "learn.wrong")}
            </h2>
            <p>{t("learn.locked", { label: label(answer) })}</p>
            <p>{t("learn.truth", { label: label(cell.label) })}</p>
            <p>
              {t("learn.prediction", {
                label: label(cell.decision),
                p: (cell.probability_parasitized * 100).toFixed(1),
              })}
            </p>
            <p className="whitespace-pre-line rounded-well bg-ground p-3">
              {t("learn.measurements", {
                spots: cell.n_spots,
                area: (100 * cell.spot_area_ratio).toFixed(2),
              })}
            </p>
            <p className="text-footnote text-ink-2">{t("learn.context")}</p>
            <Button onClick={() => next(index + 1)}>{t(index === 4 ? "learn.finish" : "learn.next")}</Button>
          </div>
        )}
        <Button variant="ghost" onClick={leave}>
          {t("learn.again")}
        </Button>
      </div>
    </section>
  );
}

const examples = {
  border: ["cell_mask", "eroded_mask"],
  stain: ["enhanced", "purple_mask"],
  noise: ["purple_mask", "opened_mask"],
  model: ["original", "components"],
};
type Topic = keyof typeof examples;
const topics = Object.keys(examples) as Topic[];
type Progress = Record<Topic, { hits: number; attempts: number }>;
const storage = "plasmolens.academy.v1";
function restore() {
  let saved: Partial<Progress> = {};
  try {
    saved = JSON.parse(localStorage.getItem(storage) ?? "{}");
  } catch {
    /* start fresh */
  }
  return Object.fromEntries(
    topics.map((key) => {
      const x = saved?.[key];
      return [
        key,
        x &&
        Number.isSafeInteger(x.hits) &&
        Number.isSafeInteger(x.attempts) &&
        x.hits >= 0 &&
        x.hits <= x.attempts
          ? x
          : { hits: 0, attempts: 0 },
      ];
    }),
  ) as Progress;
}
function Academy() {
  const { t } = useTranslation();
  const [progress, update] = useState(restore);
  const [saved, persist] = useState(true);
  const [topic, select] = useState<Topic>();
  const [answer, submit] = useState<boolean>();
  const sample = useQuery({
    queryKey: ["academy-sample"],
    queryFn: () => example("Parasitized"),
    enabled: false,
    retry: false,
    networkMode: "always",
  });
  const rate = (key: Topic) => (progress[key].attempts ? progress[key].hits / progress[key].attempts : -1);
  const target = [...topics].sort(
    (a, b) => rate(a) - rate(b) || progress[a].attempts - progress[b].attempts,
  )[0];
  function open(key: Topic) {
    select(key);
    submit(undefined);
  }
  function record(key: Topic, correct: boolean) {
    const prev = progress[key],
      next = { ...progress, [key]: { hits: prev.hits + Number(correct), attempts: prev.attempts + 1 } };
    update(next);
    submit(correct);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      persist(true);
    } catch {
      persist(false);
    }
  }
  return (
    <div className="grid items-start gap-5 md:grid-cols-[2fr_3fr]">
      <section className={panel}>
        <h2 className="text-title-2 font-bold">{t("learn.academy")}</h2>
        <p className="text-subhead text-ink-2">{t(saved ? "learn.saved" : "learn.unsaved")}</p>
        {topics.map((k) => (
          <button
            key={k}
            onClick={() => open(k)}
            aria-pressed={topic === k}
            className="block w-full rounded-well bg-ground p-3 text-start hover:ring-1 hover:ring-accent aria-pressed:ring-2 aria-pressed:ring-accent"
          >
            <strong>{t("learn." + k + ".title")}</strong>
            <span className="block text-footnote">
              {progress[k].attempts ? t("learn.correct", progress[k]) : t("learn.new")}
              {target === k && <span className="ms-2 text-accent">{t("learn.recommend")}</span>}
            </span>
          </button>
        ))}
        <Button variant="secondary" asChild>
          <a href="/studio?tool=challenge">{t("lab.assessment")}</a>
        </Button>
      </section>
      <section className={panel}>
        {!topic ? (
          <>
            <p className="text-accent">{t("learn.recommend")}</p>
            <h2 className="text-title-1 font-bold">{t("learn." + target + ".title")}</h2>
            <Button onClick={() => open(target)}>
              {t(progress[target].attempts ? "learn.practice" : "learn.continue")}
            </Button>
          </>
        ) : (
          <>
            <h2 className="text-title-2 font-semibold">{t("learn." + topic + ".question")}</h2>
            {answer === undefined ? (
              <div className={actions}>
                {((topics.indexOf(topic) + progress[topic].attempts) % 2 ? [true, false] : [false, true]).map(
                  (a) => (
                    <Button
                      className="whitespace-normal"
                      key={String(a)}
                      variant="secondary"
                      onClick={() => record(topic, a)}
                    >
                      {t("learn." + topic + (a ? ".yes" : ".no"))}
                    </Button>
                  ),
                )}
              </div>
            ) : (
              <div className="space-y-3" aria-live="polite">
                <strong>{t(answer ? "learn.right" : "learn.wrong")}</strong>
                <p>{t("learn." + topic + ".reason")}</p>
                <Button onClick={() => open(target)}>{t("learn.continue")}</Button>
              </div>
            )}
            {sample.data ? (
              <div className="grid grid-cols-2 gap-2">
                {examples[topic].map((k) => (
                  <figure key={k}>
                    <img
                      className="specimen aspect-square w-full rounded-well object-contain"
                      alt=""
                      src={
                        "data:image/png;base64," +
                        sample.data.result.steps?.find((s) => s.key === k)?.png_base64
                      }
                    />
                    <figcaption>{t("steps." + k + ".name")}</figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <Button variant="secondary" disabled={sample.isFetching} onClick={() => void sample.refetch()}>
                {t(sample.isError ? "learn.retry" : sample.isFetching ? "common.loading" : "lab.stages")}
              </Button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
