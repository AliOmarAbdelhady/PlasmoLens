// https://react.dev/reference/react/useEffect — pause and remove timers when playback stops.
// https://www.radix-ui.com/primitives/docs/components/dialog — modal focus and Escape handling.
import { analyse, getHealth } from "@plasmolens/api-client";
import { STEP_KEYS, pct, reasonKey, when, type HistoryEntry, type Label } from "@plasmolens/domain";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { loadDemoFile, loadDemoManifest } from "@/lib/analyse";
import { fileToDataUrl, history, newId } from "@/lib/history";
import { useHistory } from "@/lib/useHistory";

const steps = [...STEP_KEYS, "model", "decision"] as const;
const total = steps.length * 2;
const complete = (entry: HistoryEntry) =>
  STEP_KEYS.every((k) => entry.result.steps?.some((s) => s.key === k && s.png_base64));
const clock = (v: number) => "0:" + String(Math.floor(v)).padStart(2, "0");

export async function example(label: Label): Promise<HistoryEntry> {
  const item = (await loadDemoManifest()).find((d) => d.label === label);
  if (!item) throw new Error("Missing training case");
  const file = await loadDemoFile(item);
  const [result, image] = await Promise.all([analyse(file), fileToDataUrl(file)]);
  const entry = {
    id: newId(),
    createdAt: new Date().toISOString(),
    truth: label,
    filename: item.file,
    image,
    result,
  };
  if (!complete(entry)) throw new Error("Missing stages");
  return entry;
}

export function Playback({ entry, show = false }: { entry: HistoryEntry; show?: boolean }) {
  const { t, i18n } = useTranslation();
  const [time, seek] = useState(0);
  const [speed, rate] = useState(1);
  const [loop, repeat] = useState(show);
  const [play, setPlay] = useState(
    () => show && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  const running = play && time < total;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now(),
        delta = ((now - last) * speed) / 1000;
      last = now;
      seek((v) => (loop ? (v + delta) % total : Math.min(total, v + delta)));
    }, 100);
    const pause = () => setPlay(false);
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    media?.addEventListener?.("change", pause);
    document.addEventListener("visibilitychange", pause);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", pause);
      media?.removeEventListener?.("change", pause);
    };
  }, [running, speed, loop]);
  if (!complete(entry)) return <p>{t("steps.none")}</p>;
  const r = entry.result,
    lang = i18n.language;
  const index = Math.min(Math.floor(time / 2), steps.length - 1),
    key = steps[index];
  const stage = key === "decision" ? "original" : key === "model" ? "components" : key;
  const title =
    key === "decision"
      ? t("decision." + r.decision)
      : key === "model"
        ? t("replay.model")
        : t("steps." + stage + ".name");
  const caption =
    key === "decision"
      ? t(...reasonKey(r.explanation.reason, lang))
      : key === "model"
        ? t("replay.vote", { n: Object.keys(r.features).length })
        : t("steps." + stage + ".what");
  const f = r.features,
    m = r.metrics;
  const measurement = {
    original: m.width && m.height && t("replay.size", { w: m.width, h: m.height }),
    enhanced: null,
    cell_mask: m.cell_fraction != null && t("replay.fraction", { p: pct(m.cell_fraction, lang) }),
    eroded_mask: null,
    purple_mask: f.darkest_value != null && t("replay.dark", { n: f.darkest_value }),
    opened_mask: null,
    edges: f.edge_density != null && t("replay.edge", { p: pct(f.edge_density, lang, 1) }),
    components:
      f.n_spots != null &&
      f.spot_area_ratio != null &&
      t("replay.spots", { n: f.n_spots, p: pct(f.spot_area_ratio, lang, 2) }),
    model: null,
    decision: t("result.probability", {
      p: pct(r.probability_parasitized, lang, 1),
      cut: pct(r.threshold, lang),
    }),
  }[key];
  function jump(position: number) {
    setPlay(false);
    seek(position);
  }
  return (
    <section className="grid min-w-0 items-center gap-5 rounded-card bg-elevated p-4 md:grid-cols-2 md:gap-8">
      <img
        className={
          "specimen w-full rounded-well object-contain " +
          (show ? "h-[38dvh] md:h-[68dvh]" : "h-[34dvh] md:h-[48dvh]")
        }
        alt={t("steps." + stage + ".name")}
        src={"data:image/png;base64," + r.steps?.find((s) => s.key === stage)?.png_base64}
      />
      <div className="min-w-0 space-y-4">
        <div className="min-h-44 space-y-2">
          <p className="font-mono text-footnote text-accent">
            <bdi>
              {index + 1} / {steps.length}
            </bdi>
          </p>
          <h2 className={show ? "text-large-title font-bold lg:text-display" : "text-title-1 font-bold"}>
            {title}
          </h2>
          <p className={show ? "text-title-3 lg:text-title-1" : "text-body"}>{caption}</p>
          {!!measurement && <p className="text-title-3 font-semibold text-accent">{measurement}</p>}
          {key === "decision" && r.borderline && <p className="text-warn">{t("result.borderline")}</p>}
          {!r.reliable && <p className="text-warn">{t("replay.warning")}</p>}
        </div>
        <input
          className="h-8 w-full cursor-pointer accent-accent"
          type="range"
          min={0}
          max={total}
          step={0.1}
          value={time}
          onChange={(e) => jump(e.target.valueAsNumber)}
          aria-label={t("replay.seek")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={!index}
            aria-label={t("steps.prev")}
            onClick={() => jump((index - 1) * 2)}
          >
            <SkipBack className="rtl:rotate-180" />
          </Button>
          <Button
            aria-label={t(running ? "replay.pause" : time === total ? "replay.restart" : "replay.play")}
            onClick={() => {
              if (time === total) seek(0);
              setPlay(!running);
            }}
          >
            {running ? <Pause /> : <Play />}
          </Button>
          <Button
            variant="secondary"
            disabled={index === steps.length - 1}
            aria-label={t("steps.next")}
            onClick={() => jump((index + 1) * 2)}
          >
            <SkipForward className="rtl:rotate-180" />
          </Button>
          <bdi className="ms-auto font-mono text-footnote">
            {clock(time)} / {clock(total)}
          </bdi>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-subhead">
          <label>
            {t("replay.speed")}{" "}
            <select
              className="min-h-11 rounded-small bg-ground px-2"
              value={speed}
              onChange={(e) => rate(Number(e.target.value))}
            >
              {[0.5, 1, 1.5, 2].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input
              className="size-5 accent-accent"
              type="checkbox"
              checked={loop}
              onChange={(e) => repeat(e.target.checked)}
            />
            {t("replay.repeat")}
          </label>
        </div>
      </div>
    </section>
  );
}

const labels = ["Parasitized", "Uninfected"] as const;
export function Competition() {
  const { t, i18n } = useTranslation();
  const rows = useHistory();
  const cases = labels.flatMap((label) => rows.find((e) => e.truth === label && complete(e)) ?? []);
  const [id, select] = useState<string>();
  const active = cases.find((item) => item.id === id);
  const status = useQuery({
    queryKey: ["lab-health"],
    queryFn: getHealth,
    retry: false,
    networkMode: "always",
    refetchInterval: 30000,
  });
  const prepare = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      for (const label of labels)
        if (!cases.some((e) => e.truth === label)) history.add(await example(label));
    },
    onSettled: () => {
      void status.refetch();
    },
  });
  const connection = t(
    status.isPending ? "replay.checking" : status.isError ? "replay.offline" : "replay.online",
  );
  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-card bg-elevated p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className={status.isError ? "text-warn" : "text-accent"}>{connection}</strong>
          <Button variant="ghost" onClick={() => void status.refetch()} disabled={status.isFetching}>
            {t("replay.refresh")}
          </Button>
        </div>
        <p>{t("replay.intro")}</p>
        <div className="flex flex-wrap items-center gap-3">
          {cases.length === 2 ? (
            <strong>{t("replay.ready")}</strong>
          ) : (
            <Button
              className="whitespace-normal"
              disabled={prepare.isPending}
              onClick={() => prepare.mutate()}
            >
              {t(prepare.isPending ? "replay.preparing" : "replay.prepare")}
            </Button>
          )}
          <Button variant="secondary" asChild>
            <a href="/live">{t("replay.live")}</a>
          </Button>
        </div>
        {prepare.isError && (
          <p role="alert" className="text-warn">
            {t("replay.failed")}
          </p>
        )}
      </section>
      <h2 className="text-title-3 font-bold">{t("replay.available")}</h2>
      {!cases.length && <p>{t("replay.empty")}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {cases.map((entry) => (
          <article key={entry.id} className="space-y-3 rounded-card bg-elevated p-4">
            <img className="specimen h-48 w-full rounded-well object-contain" src={entry.image} alt="" />
            <h3 className="text-title-2 font-semibold">{t("decision." + entry.truth)}</h3>
            <p className="text-footnote text-ink-2">
              {t("replay.recorded")} · {when(entry.createdAt, i18n.language)}
            </p>
            <Button className="w-full" onClick={() => select(entry.id)}>
              {t("replay.present")}
            </Button>
          </article>
        ))}
      </div>
      {active && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) select(undefined);
          }}
          title={t("replay.case", { n: cases.indexOf(active) + 1 }) + " · " + t("replay.recorded")}
          description={connection + " · " + t("disclaimer.title")}
          className="h-dvh max-h-dvh w-screen rounded-none"
        >
          <Playback entry={active} key={active.id} show />
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="secondary" onClick={() => select(undefined)}>
              {t("replay.exit")}
            </Button>
            {cases.length > 1 && (
              <Button onClick={() => select(cases.find((e) => e.id !== id)?.id)}>{t("replay.next")}</Button>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}
