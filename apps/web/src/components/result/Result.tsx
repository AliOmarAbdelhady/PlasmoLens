import type { AnalysisResult, FeatureEvidence, SimilarCell, StepImage } from "@plasmolens/api-client";
import { resultReport, resultShareCard } from "@plasmolens/api-client";
import { ChevronLeft, ChevronRight, Download, FileText, ImageIcon } from "lucide-react";
import { motion } from "motion/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Caution, VerdictIcon } from "@/components/Icons";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { BORDERLINE, featureValue, meaningOf, pct, reasonKey, resultForExport, STEP_KEYS, trackPosition, type HistoryEntry } from "@plasmolens/domain";
import { dataUrlToBlob } from "@/lib/history";

const spring = { type: "spring", bounce: 0, duration: 0.5 } as const;
const png = (b64: string) => `data:image/png;base64,${b64}`;
/** A step image from the API (base64) or a static file (the failure gallery). */
export type StepSource = StepImage | { key: string; title: string; url: string };
const stepSrc = (s: StepSource) => ("url" in s ? s.url : png(s.png_base64));

function verdictColor(decision: string) {
  return decision === "Parasitized" ? "text-para" : "text-uninf";
}

/** Probability of Parasitized with the cut-off marker and, when borderline, the borderline band. */
export function ProbabilityBar({ p, threshold, decision, borderline }: {
  p: number; threshold: number; decision: string; borderline: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="relative mt-3 h-2 rounded-full bg-[var(--pl-bar-track)]" role="img"
      aria-label={t("result.barLabel", { p: pct(p, i18n.language), cut: pct(threshold, i18n.language) })}>
      {borderline && (
        <span className="absolute -inset-y-1 rounded-sm border border-dashed border-warn bg-warn/15"
          style={{ insetInlineStart: `${(threshold - BORDERLINE) * 100}%`, width: `${BORDERLINE * 200}%` }} />
      )}
      <motion.i className={cn("absolute inset-y-0 start-0 rounded-full",
        decision === "Parasitized" ? "bg-para" : "bg-uninf")}
        initial={{ width: 0 }} animate={{ width: `${p * 100}%` }} transition={{ ...spring, delay: 0.15 }} />
      <b className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded bg-ink rtl:translate-x-1/2"
        style={{ insetInlineStart: `${threshold * 100}%` }} />
    </div>
  );
}

/** Where the value sits between typical Uninfected (start) and typical Parasitized (end). */
function PositionTrack({ ev, decision }: { ev: FeatureEvidence; decision: string }) {
  const x = trackPosition(ev.position, decision);
  return (
    <div className="relative col-span-2 mt-1 mb-2.5 h-1 rounded-full bg-[var(--pl-bar-track)]" aria-hidden>
      <i className={cn("absolute -top-[3px] size-2.5 -translate-x-1/2 rounded-full border-2 border-elevated rtl:translate-x-1/2",
        x >= 0.5 ? "bg-para" : "bg-uninf")} style={{ insetInlineStart: `${x * 100}%` }} />
    </div>
  );
}

/** The frosted-label verdict plate: specimen well + verdict + probability + why + 3 features. */
export function VerdictPlate({ entry }: { entry: HistoryEntry }) {
  const { t, i18n } = useTranslation();
  const r = entry.result;
  const [overlay, setOverlay] = useState(false);
  const decision = r.decision;
  const ex = r.explanation;
  const conf = ex.confidence;
  const top = ex.supporting.slice(0, 3);
  return (
    <motion.section initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring}
      aria-labelledby="verdict"
      className={cn("relative overflow-hidden rounded-card bg-elevated shadow-card",
        r.borderline && "border-2 border-dashed border-warn")}>
      <div className={cn("flex flex-wrap gap-4 border-b-[0.5px] border-rule p-4 sm:flex-nowrap sm:p-5",
        r.borderline ? "bg-warn-wash" : "frost-label")}>
        <div className="specimen grid size-[120px] shrink-0 place-items-center overflow-hidden rounded-well sm:size-[148px]">
          <img src={overlay && r.overlay_png_base64 ? png(r.overlay_png_base64) : entry.image}
            alt={overlay ? t("result.overlayAlt") : t("result.originalAlt")}
            className="max-h-full max-w-full" />
        </div>
        <div className="min-w-0 flex-1">
          {r.borderline && (
            <p className="mb-1 flex items-center gap-1.5 text-subhead font-semibold text-warn">
              <Caution size={18} />{t("result.borderline")}
            </p>
          )}
          <h2 id="verdict" className={cn("flex items-center gap-2 text-title-1 font-bold", verdictColor(decision))}>
            <VerdictIcon decision={decision} size={28} />
            {t(`decision.${decision}`)}
          </h2>
          <p className="mt-1 text-subhead text-ink-2">
            {t("result.probability", { p: pct(r.probability_parasitized, i18n.language), cut: pct(r.threshold, i18n.language) })}
          </p>
          <ProbabilityBar p={r.probability_parasitized} threshold={r.threshold} decision={decision} borderline={r.borderline} />
          <p className={cn("mt-3 text-subhead font-semibold", conf === "borderline" ? "text-warn" : "text-accent")}>
            {t(`confidence.${conf}`)}
          </p>
          {r.overlay_png_base64 && (
            <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 text-subhead">
              <input type="checkbox" checked={overlay} onChange={(e) => setOverlay(e.target.checked)} className="size-4" />
              {t("result.showOverlay")}
            </label>
          )}
        </div>
      </div>
      <p className="px-4 pt-3 text-body sm:px-5">{t(...reasonKey(ex.reason, i18n.language))}</p>
      <div className="grid grid-cols-[1fr_auto] gap-x-3 px-4 pt-3 pb-3 text-footnote text-ink-2 sm:px-5">
        {top.map((ev) => (
          <div key={ev.feature} className="contents">
            <span className="min-w-0"><bdi lang="en">{meaningOf(ev)}</bdi></span>
            <strong className="text-subhead font-semibold text-ink">{featureValue(ev.feature, ev.value, i18n.language)}</strong>
            <PositionTrack ev={ev} decision={decision} />
          </div>
        ))}
        <div className="col-span-2 -mt-1 flex justify-between text-caption">
          <span>{t("result.typicalUninfected")}</span><span>{t("result.typicalParasitized")}</span>
        </div>
      </div>
      {entry.truth && (
        <p className="border-t-[0.5px] border-rule px-4 py-3 text-footnote text-ink-2 sm:px-5">
          {t("result.truth", { label: t(`decision.${entry.truth}`) })}{" "}
          {entry.truth === decision ? t("result.truthMatch") : t("result.truthMiss")}
        </p>
      )}
    </motion.section>
  );
}

export function QualityWarnings({ result }: { result: AnalysisResult }) {
  const { t } = useTranslation();
  if (!result.quality.length) return null;
  return (
    <section aria-labelledby="quality" className="rounded-card border border-warn bg-warn-wash p-4 sm:p-5">
      <h2 id="quality" className="flex items-center gap-2 text-body font-semibold text-warn">
        <Caution size={20} />{t("result.qualityTitle")}
      </h2>
      <ul className="mt-2 space-y-1.5 text-subhead">
        {result.quality.map((m) => <li key={m.code}>{t(`quality.${m.code}`, { defaultValue: m.text })}</li>)}
      </ul>
    </section>
  );
}

/** All 8 intermediate images (RULES §5) in a black specimen well; each opens a zoom viewer. */
export function StepRail({ steps }: { steps: StepSource[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const [last, setLast] = useState(0); // keeps the dialog content during its close
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const show = (i: number) => { setLast(i); setOpen(i); };
  const ordered = STEP_KEYS.map((k) => steps.find((s) => s.key === k)).filter((s): s is StepSource => !!s);
  const idx = open ?? last;
  const cur = ordered[idx];
  return (
    <>
      <ol className="specimen flex snap-x gap-3 overflow-x-auto rounded-slide p-3 sm:grid sm:grid-cols-4 sm:gap-4 sm:p-4 lg:grid-cols-8">
        {ordered.map((s, i) => (
          <motion.li key={s.key} className="w-[84px] shrink-0 snap-start sm:w-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.25 + i * 0.04 }}>
            <button type="button" ref={(el) => { tiles.current[i] = el; }} onClick={() => show(i)} className="press block w-full rounded-md text-start"
              aria-label={t("steps.open", { name: t(`steps.${s.key}.name`) })}>
              <span className="grid aspect-square place-items-center bg-specimen ring-1 ring-specimen-frame">
                <img src={stepSrc(s)} alt="" className="pixelated max-h-full max-w-full" />
              </span>
              <span className="mt-1.5 block text-caption text-on-specimen">
                <span className="me-1 text-on-specimen-2">{i + 1}</span>{t(`steps.${s.key}.name`)}
              </span>
            </button>
          </motion.li>
        ))}
      </ol>
      {cur && (
        <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}
          onCloseAutoFocus={(e) => { e.preventDefault(); tiles.current[idx]?.focus(); }}
          title={`${idx + 1} · ${t(`steps.${cur.key}.name`)}`} description={t(`steps.${cur.key}.what`)}>
          <div className="specimen grid place-items-center rounded-well p-3">
            <img src={stepSrc(cur)} alt={t(`steps.${cur.key}.name`)} className="pixelated aspect-square w-full max-w-[480px] object-contain" />
          </div>
          <p className="mt-3 text-footnote text-ink-2">
            {t("steps.serverTitle")} <bdi lang="en" className="font-mono">{cur.title}</bdi>
          </p>
          <div className="mt-4 flex justify-between gap-2">
            <Button variant="secondary" disabled={idx === 0} onClick={() => show(idx - 1)}>
              <ChevronLeft size={18} className="rtl:rotate-180" aria-hidden />{t("steps.prev")}
            </Button>
            <Button variant="secondary" disabled={idx === ordered.length - 1} onClick={() => show(idx + 1)}>
              {t("steps.next")}<ChevronRight size={18} className="rtl:rotate-180" aria-hidden />
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function EvidenceList({ items, title, tone, forClass, againstClass }: {
  items: FeatureEvidence[]; title: string; tone: "for" | "against"; forClass: string; againstClass: string;
}) {
  const { t, i18n } = useTranslation();
  if (!items.length) return null;
  return (
    <div>
      <h3 className="text-body font-semibold">{title}</h3>
      <ul className="mt-2 divide-y-[0.5px] divide-rule">
        {items.map((ev) => (
          <li key={ev.feature} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-subhead font-semibold"><bdi lang="en">{meaningOf(ev)}</bdi></span>
              <span className={cn("text-subhead font-semibold", tone === "for" ? "text-ink" : "text-ink-2")}>
                {featureValue(ev.feature, ev.value, i18n.language)}
              </span>
            </div>
            <p className="mt-0.5 text-footnote text-ink-2">
              {t("evidence.typical", {
                a: t(`decision.${forClass}`), av: featureValue(ev.feature, ev.median_pred, i18n.language),
                b: t(`decision.${againstClass}`), bv: featureValue(ev.feature, ev.median_true, i18n.language),
              })}
            </p>
            <p className="mt-0.5 text-footnote text-ink-2"><bdi lang="en">{ev.why}</bdi></p>
            <p className="mt-0.5 font-mono text-caption text-ink-2"><bdi>{ev.feature}</bdi></p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Evidence({ result }: { result: AnalysisResult }) {
  const { t } = useTranslation();
  const ex = result.explanation;
  const other = ex.decision === "Parasitized" ? "Uninfected" : "Parasitized";
  return (
    <section aria-labelledby="evidence" className="rounded-card bg-elevated p-4 sm:p-5">
      <h2 id="evidence" className="text-title-3 font-semibold">{t("evidence.title")}</h2>
      <p className="mt-1 max-w-[65ch] text-subhead text-ink-2">{t("evidence.intro")}</p>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <EvidenceList tone="for" forClass={ex.decision} againstClass={other} items={ex.supporting} title={t("evidence.for", { decision: t(`decision.${ex.decision}`) })} />
        <EvidenceList tone="against" forClass={other} againstClass={ex.decision} items={ex.opposing} title={t("evidence.against", { decision: t(`decision.${other}`) })} />
      </div>
    </section>
  );
}

function SimilarTile({ c }: { c: SimilarCell }) {
  const { t, i18n } = useTranslation();
  return (
    <li>
      <div className="specimen grid aspect-square place-items-center overflow-hidden rounded-well">
        {c.thumbnail_jpeg_base64
          ? <img src={`data:image/jpeg;base64,${c.thumbnail_jpeg_base64}`} alt={t("similar.alt", { label: t(`decision.${c.label}`) })} className="max-h-full max-w-full" />
          : <span className="text-caption text-on-specimen">{t("similar.noImage")}</span>}
      </div>
      <p className={cn("mt-1.5 flex items-center gap-1 text-footnote font-semibold", verdictColor(c.label))}>
        <VerdictIcon decision={c.label} size={14} />{t(`decision.${c.label}`)}
      </p>
      <p className="text-caption text-ink-2">{t("similar.proximity", { p: pct(c.proximity, i18n.language) })}</p>
    </li>
  );
}

export function SimilarCells({ result }: { result: AnalysisResult }) {
  const { t, i18n } = useTranslation();
  const s = result.similar;
  if (!s || !s.items.length) return null;
  return (
    <section aria-labelledby="similar" className="rounded-card bg-elevated p-4 sm:p-5">
      <h2 id="similar" className="text-title-3 font-semibold">{t("similar.title")}</h2>
      <p className="mt-1 max-w-[65ch] text-subhead text-ink-2">
        {t("similar.intro", { k: s.k, count: s.n_parasitized, pool: new Intl.NumberFormat(i18n.language === "ar" ? "ar-u-nu-latn" : "en").format(s.pool_size) })}
      </p>
      <ul className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-8">
        {s.items.map((c) => <SimilarTile key={c.filename} c={c} />)}
      </ul>
    </section>
  );
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Downloads({ entry }: { entry: HistoryEntry }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const stem = entry.filename.replace(/\.[^.]+$/, "");
  const run = async (kind: "pdf" | "png" | "json") => {
    setBusy(kind);
    setError(false);
    try {
      if (kind === "json") {
        save(new Blob([JSON.stringify(resultForExport(entry), null, 2)], { type: "application/json" }), `${stem}-plasmolens.json`);
      } else {
        const file = await dataUrlToBlob(entry.image);
        save(kind === "pdf" ? await resultReport(file) : await resultShareCard(file), `${stem}-plasmolens.${kind}`);
      }
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => run("pdf")} disabled={!!busy}><FileText size={18} aria-hidden />{busy === "pdf" ? t("common.working") : t("downloads.pdf")}</Button>
        <Button variant="secondary" onClick={() => run("png")} disabled={!!busy}><ImageIcon size={18} aria-hidden />{busy === "png" ? t("common.working") : t("downloads.card")}</Button>
        <Button variant="secondary" onClick={() => run("json")} disabled={!!busy}><Download size={18} aria-hidden />{t("downloads.json")}</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-subhead text-danger">{t("downloads.error")}</p>}
      <p className="mt-2 text-footnote text-ink-2">{t("downloads.note")}</p>
    </div>
  );
}
