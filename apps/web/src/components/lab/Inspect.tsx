// https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation — pass signal to fetch.
// https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Pinch_zoom_gestures — track pointer pairs by ID.
// https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture — continue drags outside the well.
import {
  comparisonApiV1ComparisonPost,
  exploreOptics,
  ExploreOpticsLayer,
  inspectCellApiV1InspectionsPost,
  type Comparison,
  type Inspection,
  type OpticsResult,
} from "@plasmolens/api-client";
import { BORDERLINE, pct, num, type HistoryEntry } from "@plasmolens/domain";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ProblemMessage } from "@/components/ProblemMessage";
import { ProbabilityBar } from "@/components/result/Result";
import { dataUrlToBlob } from "@/lib/history";

const png = (s: string) => "data:image/png;base64," + s;
const panel = "min-w-0 space-y-3 rounded-card bg-elevated p-4 shadow-card";
const columns = "grid items-start gap-4 md:grid-cols-2";
const well = "mx-auto w-full max-w-sm rounded-well bg-specimen object-contain";
const field = "min-h-11 w-full rounded-control border border-rule bg-ground px-3 text-ink";
type Props = { tool: string; entry: HistoryEntry };
function Choices<T extends number | string>({
  items,
  value,
  set,
  label = String,
}: {
  items: readonly T[];
  value: T;
  set: (v: T) => void;
  label?: (v: T) => string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((v) => (
        <Button
          type="button"
          key={v}
          aria-pressed={value === v}
          variant={value === v ? "primary" : "secondary"}
          onClick={() => set(v)}
        >
          {label(v)}
        </Button>
      ))}
    </div>
  );
}

export default function Inspect({ tool, entry }: Props) {
  return <Workspace key={entry.id + tool} tool={tool} entry={entry} />;
}

function Workspace({ tool, entry }: Props) {
  const { t } = useTranslation();
  const [level, strength] = useState(2);
  const [grid, resize] = useState(4);
  const [reference, replace] = useState<"mean" | "blur">("blur");
  const [layer, select] = useState<ExploreOpticsLayer>("enhanced");
  const [light, illuminate] = useState(0);
  const [defocus, focus] = useState(0);
  const params = { grid, reference, layer, light, defocus };
  const { data, error, isPaused, isPlaceholderData, refetch } = useQuery({
    queryKey: ["web-inspect", tool, entry.id, level, params],
    gcTime: 0,
    placeholderData: tool === "microscope" ? keepPreviousData : undefined,
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }) => {
      const body = { file: await dataUrlToBlob(entry.image) };
      const result =
        tool === "compare" || tool === "opinion"
          ? await comparisonApiV1ComparisonPost(body, { tool }, { signal })
          : tool === "microscope" || tool === "heatmap"
            ? await exploreOptics(body, { mode: tool, ...params }, { signal })
            : tool === "trees" || tool === "audit" || tool === "stress" || tool === "evidence"
              ? await inspectCellApiV1InspectionsPost(body, { tool, level }, { signal })
              : null;
      if (result?.status !== 200) throw result?.data ?? new Error();
      return result.data;
    },
  });
  const r = entry.result;
  const mismatch =
    data &&
    ("model_sha256" in data
      ? data.model_sha256 !== r.model_sha256 ||
        data.pipeline_hash !== r.pipeline_hash ||
        Math.abs(data.probability - r.probability_parasitized) > 1e-8
      : Math.abs(data.probability_parasitized - r.probability_parasitized) > 1e-8);
  const name = (v: string) =>
    ["overlay", "red", "green", "blue"].includes(v) ? t("optics." + v) : t("steps." + v + ".name");
  return (
    <section className="space-y-4 text-subhead">
      {tool === "stress" && (
        <div className={panel}>
          <h3 className="font-semibold">{t("inspect.level")}</h3>
          <Choices
            items={[1, 2, 3]}
            value={level}
            set={strength}
            label={(v) => t("inspect." + ["low", "medium", "high"][v - 1])}
          />
        </div>
      )}
      {tool === "heatmap" && (
        <div className={columns}>
          <div className={panel}>
            <h3>{t("optics.reference")}</h3>
            <Choices
              items={["blur", "mean"] as const}
              value={reference}
              set={replace}
              label={(v) => t("optics." + v)}
            />
          </div>
          <div className={panel}>
            <h3>{t("optics.grid")}</h3>
            <Choices items={[3, 4, 5]} value={grid} set={resize} label={(v) => v + " × " + v} />
          </div>
        </div>
      )}
      {tool === "microscope" && (
        <div className="grid gap-4 rounded-card bg-elevated p-4 shadow-card lg:grid-cols-3">
          <label>
            {t("optics.layer")}
            <select
              className={field}
              value={layer}
              onChange={(e) => select(e.target.value as ExploreOpticsLayer)}
            >
              {Object.values(ExploreOpticsLayer).map((v) => (
                <option key={v} value={v}>
                  {name(v)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("optics.light")}
            <select className={field} value={light} onChange={(e) => illuminate(+e.target.value)}>
              {[-2, -1, 0, 1, 2].map((v) => (
                <option value={v} key={v}>
                  {100 + 20 * v}%
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("optics.defocus")}
            <select className={field} value={defocus} onChange={(e) => focus(+e.target.value)}>
              {[0, 1, 2, 3].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {error || isPaused ? (
        <>
          <ProblemMessage error={error} />
          <Button onClick={() => void refetch()}>{t("inspect.retry")}</Button>
        </>
      ) : !data ? (
        <p role="status">{t("common.working")}</p>
      ) : mismatch ? (
        <p role="alert">{t("inspect.mismatch")}</p>
      ) : "deltas" in data ? (
        tool === "heatmap" ? (
          <Heatmap data={data} entry={entry} grid={grid} />
        ) : (
          <Lens src={png(data.preview!)} entry={entry} title={name(layer)} loading={isPlaceholderData} />
        )
      ) : "trees" in data ? (
        <Details tool={tool} entry={entry} data={data} level={level} />
      ) : (
        <Compare data={data} entry={entry} tool={tool} />
      )}
    </section>
  );
}

function Heatmap({ entry, data, grid }: { entry: HistoryEntry; data: OpticsResult; grid: number }) {
  const { t, i18n } = useTranslation();
  const { width, height, deltas, probability } = data;
  const peak = Math.max(...deltas.map(Math.abs));
  const [index, choose] = useState(() => deltas.findIndex((v) => Math.abs(v) === peak));
  const [overlay, toggle] = useState(0);
  const mask = entry.result.overlay_png_base64;
  const label = (i: number) =>
    t("optics.tile", {
      row: Math.floor(i / grid) + 1,
      col: (i % grid) + 1,
      value: (deltas[i] * 100).toLocaleString(i18n.language, {
        signDisplay: "exceptZero",
        maximumFractionDigits: 2,
      }),
    });
  const edge = (n: number, size: number) => (Math.floor((n * size) / grid) / size) * 100;
  return (
    <div className={columns}>
      <div className={panel}>
        <div
          dir="ltr"
          className={"relative overflow-hidden " + well}
          style={{ aspectRatio: width + "/" + height }}
        >
          <img
            src={overlay && mask ? png(mask) : entry.image}
            className="size-full"
            alt={t(overlay ? "optics.overlay" : "inspect.before")}
          />
          {deltas.map((d, i) => {
            const row = Math.floor(i / grid),
              col = i % grid;
            return (
              <button
                type="button"
                key={i}
                onClick={() => choose(i)}
                aria-label={label(i)}
                aria-pressed={index === i}
                className={
                  "absolute cursor-pointer border focus-visible:z-10 focus-visible:outline-offset-[-5px] " +
                  (i === index ? "border-4 border-on-specimen" : "border-specimen-frame")
                }
                style={{
                  left: edge(col, width) + "%",
                  right: 100 - edge(col + 1, width) + "%",
                  top: edge(row, height) + "%",
                  bottom: 100 - edge(row + 1, height) + "%",
                }}
              >
                <span
                  className={"absolute inset-0 " + (d > 0 ? "bg-para" : "bg-uninf")}
                  style={{ opacity: peak ? 0.8 * Math.sqrt(Math.abs(d) / peak) : 0 }}
                />
              </button>
            );
          })}
        </div>
        {mask && (
          <Choices
            items={[0, 1]}
            value={overlay}
            set={toggle}
            label={(v) => t(v ? "optics.overlay" : "inspect.before")}
          />
        )}
      </div>
      <div className={panel}>
        <div aria-live="polite">
          <h3 className="text-title-3 font-semibold">{label(index)}</h3>
          <p>
            {t("optics.scores", {
              p: pct(probability, i18n.language, 2),
              q: pct(probability - deltas[index], i18n.language, 2),
            })}
          </p>
        </div>
        <p className="font-semibold text-para">{t("optics.positive")}</p>
        <p className="font-semibold text-uninf">{t("optics.negative")}</p>
        <p>{t("optics.method")}</p>
        <p className="text-footnote text-ink-2">{t("optics.caveat")}</p>
      </div>
    </div>
  );
}

const center = { x: 50, y: 50 };
function Lens({
  src,
  entry,
  title,
  loading,
}: {
  src: string;
  entry: HistoryEntry;
  title: string;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState("split");
  const [zoom, setZoom] = useState(1);
  const [point, setPoint] = useState(center);
  const fingers = useRef(new Map<number, typeof center>());
  const pinch = useRef<{ distance: number; zoom: number; anchor: typeof center } | null>(null);
  function release({ pointerId }: { pointerId: number }) {
    if (fingers.current.delete(pointerId)) pinch.current = null;
  }
  const lens = mode === "lens";
  const scale = lens ? zoom * 2 : zoom;
  const move = (x: number, y: number) =>
    setPoint({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  const style = { transform: "scale(" + scale + ")", transformOrigin: point.x + "% " + point.y + "%" };
  return (
    <div className={columns}>
      <div className={panel}>
        <div
          dir="ltr"
          className={"relative touch-none cursor-move overflow-hidden select-none " + well}
          onPointerDown={(e) => {
            const active = fingers.current;
            if (active.size >= 2) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            active.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const b = e.currentTarget.getBoundingClientRect();
            if (active.size === 2) {
              const [first, second] = active.values();
              const x = ((first.x + second.x - 2 * b.left) * 50) / b.width;
              const y = ((first.y + second.y - 2 * b.top) * 50) / b.height;
              // Invert the current transform to keep the specimen under the midpoint.
              pinch.current = {
                distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
                zoom,
                anchor: { x: point.x + (x - point.x) / zoom, y: point.y + (y - point.y) / zoom },
              };
              if (lens) move(x, y);
            } else if (lens) {
              move(((e.clientX - b.left) * 100) / b.width, ((e.clientY - b.top) * 100) / b.height);
            }
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onPointerMove={(e) => {
            const active = fingers.current;
            const prev = active.get(e.pointerId);
            if (!prev) return;
            active.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const b = e.currentTarget.getBoundingClientRect();
            const start = pinch.current;
            if (start && active.size === 2) {
              const [first, second] = active.values();
              const ratio = Math.hypot(first.x - second.x, first.y - second.y) / start.distance;
              const next = Math.max(1, Math.min(8, start.zoom * ratio));
              setZoom(next);
              const x = ((first.x + second.x - 2 * b.left) * 50) / b.width;
              const y = ((first.y + second.y - 2 * b.top) * 50) / b.height;
              if (lens) move(x, y);
              else if (next > 1) {
                move((start.anchor.x * next - x) / (next - 1), (start.anchor.y * next - y) / (next - 1));
              }
            } else if (lens) {
              move(((e.clientX - b.left) * 100) / b.width, ((e.clientY - b.top) * 100) / b.height);
            } else if (scale > 1) {
              move(
                point.x - ((e.clientX - prev.x) * 100) / b.width / (scale - 1),
                point.y - ((e.clientY - prev.y) * 100) / b.height / (scale - 1),
              );
            }
          }}
        >
          <img
            className="w-full"
            draggable={false}
            src={lens ? entry.image : src}
            alt={lens ? t("inspect.before") : title}
            style={lens ? undefined : style}
          />
          {mode !== "view" && (
            <div
              className="absolute inset-0"
              style={{
                clipPath: lens ? "circle(26% at " + point.x + "% " + point.y + "%)" : "inset(0 50% 0 0)",
              }}
            >
              <img
                className="size-full"
                draggable={false}
                src={lens ? src : entry.image}
                alt={lens ? title : t("inspect.before")}
                style={style}
              />
            </div>
          )}
          {lens && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 size-full text-on-specimen"
            >
              <circle
                cx={point.x + "%"}
                cy={point.y + "%"}
                r="26%"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              />
            </svg>
          )}
          {loading && (
            <p role="status" className="absolute inset-0 grid place-items-center bg-scrim text-on-specimen">
              {t("common.working")}
            </p>
          )}
          {mode === "split" && <div className="absolute inset-y-0 left-1/2 w-0.5 bg-on-specimen" />}
        </div>
      </div>
      <div className={panel}>
        <Choices
          items={["view", "split", "lens"]}
          value={mode}
          set={(v) => {
            setMode(v);
            setPoint(center);
          }}
          label={(v) => t("optics." + v)}
        />
        <Choices items={[1, 2, 4, 8]} value={zoom} set={setZoom} label={(v) => (lens ? 2 * v : v) + "×"} />
        {![1, 2, 4, 8].includes(zoom) && <bdi className="font-mono">{scale.toFixed(2)}×</bdi>}
        <p>{t("optics.drag")}</p>
        <div className="flex flex-wrap gap-2" dir="ltr">
          {["left", "up", "down", "right"].map((dir, i) => (
            <Button
              key={dir}
              variant="secondary"
              disabled={scale === 1}
              aria-label={t("optics." + dir)}
              onClick={() => move(point.x + [-10, 0, 0, 10][i], point.y + [0, -10, 10, 0][i])}
            >
              {["←", "↑", "↓", "→"][i]}
            </Button>
          ))}
        </div>
        <Button
          variant="ghost"
          onClick={() => {
            setPoint(center);
            setZoom(1);
            setMode("split");
          }}
        >
          {t("optics.reset")}
        </Button>
        <p className="text-footnote text-ink-2">{t("optics.preview")}</p>
      </div>
    </div>
  );
}

function Details({ entry, tool, data, level }: Props & { data: Inspection; level: number }) {
  const { t, i18n } = useTranslation();
  const [index, select] = useState(0);
  const [layer, setLayer] = useState(0);
  const r = entry.result;
  const { trees, spots, simulations, audit } = data;
  const percent = (p: number) => pct(p, i18n.language, 1);
  const fmt = (n: number) => num(n, i18n.language, 2);
  if (tool === "trees") {
    const tree = trees[index];
    const title = (i: number) => t("inspect.tree", { n: i + 1, p: percent(trees[i].probability) });
    return (
      <div className={columns}>
        <div className={panel}>
          <h3 className="text-title-3 font-semibold">
            {t("inspect.mean", { p: percent(data.probability) })}
          </h3>
          <p>
            {t("inspect.votes", {
              n: trees.filter((tree) => tree.probability >= 0.5).length,
              total: trees.length,
            })}
          </p>
          <select
            className={field}
            value={index}
            aria-label={t("lab.trees")}
            onChange={(e) => select(+e.target.value)}
          >
            {trees.map((_, i) => (
              <option key={i} value={i}>
                {title(i)}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-10 gap-1 overflow-y-auto max-h-72">
            {trees.map((tree, i) => (
              <button
                type="button"
                key={i}
                aria-label={title(i)}
                aria-pressed={index === i}
                onClick={() => select(i)}
                className={
                  "min-h-7 rounded-small text-caption " +
                  (index === i
                    ? "bg-accent text-on-accent"
                    : tree.probability >= 0.5
                      ? "bg-para/10 text-para"
                      : "bg-uninf/10 text-uninf")
                }
              >
                {i + 1}
              </button>
            ))}
          </div>
        </div>
        <div className={panel} aria-live="polite">
          <h3 className="font-semibold">{title(index)}</h3>
          <p>{t("inspect.split")}</p>
          <ol className="divide-y divide-rule">
            {tree.path.map((step, i) => (
              <li key={i} className="py-2">
                <bdi className="break-all font-mono text-footnote">{step.feature}</bdi>
                <br />
                <bdi dir="ltr">
                  {Number(step.value.toPrecision(6))} {step.left ? "≤" : ">"}{" "}
                  {Number(step.threshold.toPrecision(6))}
                </bdi>
              </li>
            ))}
          </ol>
          <p className="font-semibold text-accent">{t("inspect.leaf", { n: tree.leaf_samples })}</p>
        </div>
      </div>
    );
  }
  if (tool === "evidence") {
    const { width: w, height: h } = r.metrics;
    const s = spots[index];
    const layers = [
      { label: t("inspect.before"), src: entry.image },
      ...(r.overlay_png_base64 ? [{ label: t("inspect.overlay"), src: png(r.overlay_png_base64) }] : []),
      ...(r.steps ?? [])
        .filter((x) => ["purple_mask", "opened_mask", "components"].includes(x.key))
        .map((x) => ({ label: t("steps." + x.key + ".name"), src: png(x.png_base64) })),
    ];
    const spot = (i: number) => t("inspect.spot", { n: i + 1, total: spots.length });
    return (
      <div className={columns}>
        <div className={panel}>
          <button
            type="button"
            className={"relative block " + well}
            disabled={!s}
            aria-label={t("inspect.tap")}
            onClick={(e) => {
              if (!e.detail) {
                select((index + 1) % spots.length);
                return;
              }
              const b = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - b.left) * w) / b.width,
                y = ((e.clientY - b.top) * h) / b.height;
              const distances = spots.map((v) => Math.hypot(v.x + v.width / 2 - x, v.y + v.height / 2 - y));
              select(distances.indexOf(Math.min(...distances)));
            }}
          >
            <img className="w-full" src={layers[layer].src} alt={layers[layer].label} />
            {s && (
              <span
                className="absolute border-2 border-on-specimen ring-2 ring-accent"
                style={{
                  left: (s.x / w) * 100 + "%",
                  top: (s.y / h) * 100 + "%",
                  width: (s.width / w) * 100 + "%",
                  height: (s.height / h) * 100 + "%",
                }}
              />
            )}
          </button>
          <Choices
            items={layers.map((_, i) => i)}
            value={layer}
            set={setLayer}
            label={(v) => layers[v].label}
          />
        </div>
        <div className={panel}>
          {s ? (
            <>
              <p>{t("inspect.tap")}</p>
              <select
                className={field}
                value={index}
                aria-label={t("lab.evidence")}
                onChange={(e) => select(+e.target.value)}
              >
                {spots.map((_, i) => (
                  <option value={i} key={i}>
                    {spot(i)}
                  </option>
                ))}
              </select>
              <div className="space-y-3" aria-live="polite">
                <h3 className="font-semibold">{spot(index)}</h3>
                <p>{t("inspect.size", { area: s.area, p: percent(s.fraction) })}</p>
                <p>{t("inspect.box", { w: s.width, h: s.height })}</p>
                <p>{t("inspect.contrast", { v: fmt(s.contrast) })}</p>
                <p>{t("inspect.round", { v: fmt(s.circularity) })}</p>
              </div>
            </>
          ) : (
            t("inspect.empty")
          )}
        </div>
      </div>
    );
  }
  if (audit) {
    const warnings = r.quality.filter((q) => q.code !== "out_of_distribution");
    const mask = r.steps?.find((s) => s.key === "cell_mask");
    return (
      <div className={columns}>
        <div className={panel}>
          <h3 className="text-title-3 font-semibold">
            {t(audit.review ? "inspect.review" : "inspect.clear")}
          </h3>
          {r.borderline && <p className="text-warn">{t("result.borderline")}</p>}
          <p>{t("inspect.limits")}</p>
          <h4 className="font-semibold">{t("inspect.quality")}</h4>
          {warnings.length ? (
            warnings.map((q) => <p key={q.code}>{t("quality." + q.code)}</p>)
          ) : (
            <p>{t("inspect.clearQuality")}</p>
          )}
          <h4 className="font-semibold">{t("inspect.segmentation")}</h4>
          {mask && (
            <img className="w-32 rounded-thumb" alt={t("inspect.segmentation")} src={png(mask.png_base64)} />
          )}
          <p>
            {t("inspect.coverage", { p: percent(r.metrics.cell_fraction), n: r.metrics.n_large_objects })}
          </p>
        </div>
        <div className={panel}>
          <h4 className="font-semibold">{t("inspect.distribution")}</h4>
          <p>
            {t("inspect.distance", { d: fmt(audit.distance), limit: fmt(audit.limit), n: audit.outliers })}
          </p>
          {audit.distance > audit.limit && <p className="text-warn">{t("quality.out_of_distribution")}</p>}
          <h4 className="font-semibold">{t("inspect.agreement")}</h4>
          <p>
            {t(
              !audit.second_opinion
                ? "inspect.unavailable"
                : audit.second_opinion === r.decision
                  ? "inspect.agree"
                  : "inspect.disagree",
            )}
          </p>
          <h4 className="font-semibold">{t("inspect.stability")}</h4>
          <p>
            {t("inspect.stable", {
              n: simulations.filter((v) => v.changed).length,
              total: simulations.length,
            })}
          </p>
        </div>
      </div>
    );
  }
  const effect = simulations[index];
  return (
    <div className={panel}>
      <p>{t("inspect.simulation")}</p>
      <Choices
        items={simulations.map((_, i) => i)}
        value={index}
        set={select}
        label={(i) => {
          const kind = simulations[i].kind;
          return t("inspect." + kind, { v: level * (kind === "blur" ? 0.75 : kind === "noise" ? 4 : 10) });
        }}
      />
      <div className={columns}>
        {[entry.image, png(effect.preview)].map((src, i) => (
          <figure key={i}>
            <img
              className={well + " aspect-square"}
              src={src}
              alt={t(i ? "inspect.after" : "inspect.before")}
            />
            <figcaption className="mt-2 font-semibold">
              {t(i ? "inspect.after" : "inspect.before")} ·{" "}
              {percent(i ? effect.probability : data.probability)}
            </figcaption>
          </figure>
        ))}
      </div>
      <p role="status">
        {t(effect.changed ? "inspect.changed" : "inspect.same")} ·{" "}
        {t(effect.spots === 1 ? "inspect.oneSpot" : "inspect.count", { n: effect.spots })}
      </p>
      {effect.warnings.map((code) => (
        <p key={code} className="text-warn">
          {t("quality." + code)}
        </p>
      ))}
    </div>
  );
}

function Compare({ data, entry, tool }: Props & { data: Comparison }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { match, svm_probability: svm, probability_parasitized: rf } = data;
  const caution = !data.reliable && <p className="font-semibold text-warn">{t("compare.caution")}</p>;
  if (tool === "opinion" && svm != null) {
    const decision = svm >= 0.5 ? "Parasitized" : "Uninfected";
    return (
      <>
        {caution}
        <h3 className="text-title-3 font-semibold">
          {t(decision === data.decision ? "compare.agree" : "compare.disagree")}
        </h3>
        {[rf, svm].some((v) => Math.abs(v - 0.5) < BORDERLINE) && (
          <p className="text-warn">{t("compare.close")}</p>
        )}
        <div className={columns}>
          {[rf, svm].map((p, i) => (
            <div className={panel} key={i}>
              <h4>{t(i ? "compare.svm" : "compare.rf")}</h4>
              <strong>{t("decision." + (i ? decision : data.decision))}</strong>
              <ProbabilityBar
                p={p}
                threshold={0.5}
                decision={i ? decision : data.decision}
                borderline={Math.abs(p - 0.5) < BORDERLINE}
              />
              <p>{t("compare.score", { p: pct(p, lang, 1) })}</p>
            </div>
          ))}
        </div>
        <p className="text-ink-2">{t("compare.method")}</p>
      </>
    );
  }
  if (!match) return <p>{t("compare.unavailable")}</p>;
  return (
    <>
      {caution}
      <div className={columns}>
        <div className={panel}>
          <h3 className="font-semibold">{t("compare.match")}</h3>
          <div className="grid grid-cols-2 gap-3">
            {[entry.image, "data:image/jpeg;base64," + match.thumbnail_jpeg_base64].map((src, i) => (
              <figure key={i}>
                <img
                  src={src}
                  alt={t(i ? "compare.reference" : "compare.selected")}
                  className={well + " aspect-square"}
                />
                <figcaption className="mt-2">
                  {t(i ? "compare.reference" : "compare.selected")} ·{" "}
                  {t("decision." + (i ? match.label : data.decision))}
                </figcaption>
              </figure>
            ))}
          </div>
          <p>{t("compare.similarity", { p: pct(match.proximity, lang, 1) })}</p>
          <p className="text-footnote text-ink-2">{t("compare.methodMatch")}</p>
        </div>
        <div className={panel}>
          <div className="grid grid-cols-3 gap-1 text-footnote">
            {["selected", "reference", "delta"].map((k) => (
              <span key={k}>{t("compare." + k)}</span>
            ))}
          </div>
          {Object.entries(match.measurements).map(([key, ref]) => {
            const diff = match.differences[key],
              ratio = key === "spot_area_ratio" || key === "edge_density";
            const format = (v: number) =>
              ratio ? pct(v, lang, 2) : num(v, lang, key === "glcm_contrast" ? 3 : 0);
            return (
              <div key={key} className="border-t border-rule pt-2">
                <h4 className="font-semibold">{t("compare." + key)}</h4>
                <div className="grid grid-cols-3 gap-1">
                  <span>{format(ref - diff)}</span>
                  <span>{format(ref)}</span>
                  <bdi className="text-accent">
                    {diff > 0 ? "+" : ""}
                    {ratio ? num(diff * 100, lang, 2) : format(diff)}
                  </bdi>
                </div>
              </div>
            );
          })}
          <p className="text-footnote text-ink-2">{t("compare.note")}</p>
        </div>
      </div>
    </>
  );
}
