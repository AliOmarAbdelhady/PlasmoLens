import { analyse } from "@plasmolens/api-client";
import { num, pct, when, type HistoryEntry } from "@plasmolens/domain";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ProblemMessage } from "@/components/ProblemMessage";
import { Button } from "@/components/ui/button";
import { dataUrlToBlob } from "@/lib/history";
import { annotate, currentReview, matches, needsReview, passport, ranked, type Annotation } from "./reviewSession";

const panel = "min-w-0 space-y-4 rounded-card bg-elevated p-4 sm:p-6";

function Export({ data, name, label }: { data: unknown; name: string; label: string }) {
  function save() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    link.download = name + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <Button variant="secondary" onClick={save} className="whitespace-normal">
    <Download size={18} aria-hidden />{label}
  </Button>;
}

// https://react.dev/reference/react/useEffect — release resources on prop changes and unmount.
// https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static — dispose preview URLs.
function Preview({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={ref} className="specimen aspect-square w-full rounded-well object-contain" alt="" />;
}

function Queue() {
  const { t, i18n } = useTranslation();
  const session = currentReview();
  const [flagged, filter] = useState(() => !!session?.batch.items.some(needsReview));
  const [index, select] = useState(0);
  const [notes, setNotes] = useState(session?.annotations ?? {});
  if (!session) return <div className={panel}>
    <p>{t("lab.empty")}</p>
    <Button asChild><Link to="/batch">{t("titles.batch")}</Link></Button>
  </div>;
  const rows = ranked(session.batch.items).filter(item => !flagged || needsReview(item));
  const item = rows[index];
  const result = item?.result;
  const mark = notes[item?.index] ?? {};
  const change = (value: Annotation) => setNotes(annotate(item.index, value));
  return <section className={panel}>
    <div className="flex flex-wrap items-center gap-2">
      {[true, false].map(mode => <Button key={String(mode)} aria-pressed={mode === flagged}
        variant={mode === flagged ? "primary" : "secondary"} onClick={() => { filter(mode); select(0); }}>
        {t(mode ? "lab.flagged" : "lab.all")}
      </Button>)}
      <span role="status" className="ms-auto text-subhead text-ink-2">
        {t("lab.pending", { count: rows.filter(row => !notes[row.index]?.done).length })}
      </span>
    </div>
    <p className="text-subhead text-ink-2">{t("lab.priority")}</p>
    {item && <div className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="mx-auto w-full max-w-72">
        {result && session.photos[item.index] ? <Preview file={session.photos[item.index]} /> :
          <p className="text-danger">{t("errors." + item.error?.code + ".title", { defaultValue: item.error?.title ?? "" })}</p>}
      </div>
      <div className="min-w-0 space-y-3">
        <div aria-live="polite" className="space-y-1">
          <p className="text-footnote text-ink-2"><bdi>{index+1} / {rows.length}</bdi> · <bdi className="break-all">{item.filename}</bdi></p>
          {result && <>
            <h3 className="text-title-2 font-bold">{t("decision." + result.decision)}</h3>
            <p>{t("lab.score")} · {pct(result.probability_parasitized, i18n.language, 1)}</p>
            {!result.reliable && <p className="text-warn">{t("batch.unreliable")}</p>}
            {result.borderline && <p className="text-warn">{t("batch.borderline")}</p>}
          </>}
        </div>
        <label className="block text-subhead font-semibold">{t("lab.note")}
          <textarea className="mt-1 block w-full rounded-control border border-rule bg-transparent p-3 font-normal"
            rows={3} maxLength={500} value={mark.note ?? ""} onChange={e => change({ note: e.target.value })} />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!index} onClick={() => select(index-1)}>{t("lab.prev")}</Button>
          <Button onClick={() => { change({ done: !mark.done }); if (!mark.done && index+1<rows.length) select(index+1); }}>
            {t(mark.done ? "lab.undo" : "lab.done")}
          </Button>
          <Button variant="secondary" disabled={index+1===rows.length} onClick={() => select(index+1)}>{t("lab.next")}</Button>
        </div>
      </div>
    </div>}
    <Export label={t("lab.report")} name="batch-review" data={session.batch.items.map(it => ({
      index: it.index, filename: it.filename, decision: it.result?.decision, error: it.error?.code,
      flagged: needsReview(it), reviewed: !!notes[it.index]?.done, note: notes[it.index]?.note ?? "",
    }))} />
  </section>;
}

function Passport({ entry }: { entry: HistoryEntry }) {
  const { t, i18n } = useTranslation();
  const r = entry.result;
  const verify = useMutation({ mutationFn: async () => matches(r, await analyse(await dataUrlToBlob(entry.image))) });
  return <section className={panel}>
    <p className="text-subhead text-ink-2">{when(entry.createdAt, i18n.language)} · <bdi className="break-all">{entry.id}</bdi></p>
    <dl className="grid min-w-0 gap-4 sm:grid-cols-2">
      {Object.entries({ score: pct(r.probability_parasitized, i18n.language, 2), threshold: String(r.threshold),
        hash: r.model_sha256, pipeline: r.pipeline_hash }).map(([key, value]) =>
        <div key={key} className="min-w-0">
          <dt className="text-footnote text-ink-2">{t("lab." + key)}</dt>
          <dd className="break-all font-mono text-subhead"><bdi>{value}</bdi></dd>
        </div>)}
    </dl>
    <p className="text-subhead text-ink-2">{t("lab.rerun")}</p>
    <div className="flex flex-wrap gap-3">
      <Button className="whitespace-normal" disabled={verify.isPending} onClick={() => verify.mutate()}>
        {t(verify.isPending ? "common.working" : "lab.verify")}
      </Button>
      <Export data={passport(entry)} name={"passport-" + entry.id} label={t("lab.record")} />
    </div>
    {verify.isSuccess && <p role="status" className={verify.data ? "text-accent" : "text-warn"}>
      {t(verify.data ? "lab.match" : "lab.mismatch")}
    </p>}
    {verify.isError && <ProblemMessage error={verify.error} />}
  </section>;
}

// Grouped training validation, ml/outputs/results/drop_family_importance.csv, in percentage points.
const drops = { spots: 0.04615, shape: 0.01351, colour: 0.03245, darkness: 0.00966, hist: 0.25532, texture: 0.08237 };
function Discovery() {
  const { t, i18n } = useTranslation();
  const [picked, select] = useState("");
  const format = (n: number) => num(n, i18n.language, 3);
  return <section className={panel}>
    <h2 className="text-title-2 font-semibold">{t("lab.ablation")}</h2>
    <p>{t("lab.guess")}</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {Object.keys(drops).map(key => <Button key={key} aria-pressed={picked===key} onClick={() => select(key)}
        className="whitespace-normal px-2" variant={picked===key ? "primary" : "secondary"}>{t("lab."+key)}</Button>)}
    </div>
    <p className="text-subhead text-ink-2">{t("lab.baseline", { value: format(95.997) })}</p>
    {picked && <>
      <p role="status" className="font-semibold">{t("lab."+picked)} · {t("lab.drop", { value: format(drops[picked as keyof typeof drops]) })}</p>
      <ol className="space-y-3">
        {Object.entries(drops).sort((a,b) => b[1]-a[1]).map(([key, n]) => <li key={key}>
          <div className="mb-1 flex justify-between gap-2 text-subhead">
            <span className={picked===key ? "font-bold" : ""}>{t("lab."+key)}</span>
            <bdi className="font-mono">{format(n)}</bdi>
          </div>
          <div className="h-2 rounded-full bg-rule"><div className={picked===key ? "h-full rounded-full bg-para" : "h-full rounded-full bg-accent"}
            style={{ width: n/drops.hist*100 + "%" }} /></div>
        </li>)}
      </ol>
      <p className="text-footnote text-ink-2">{t("lab.caveat")}</p>
    </>}
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="secondary"><Link to="/model" hash="results">{t("lab.results")}</Link></Button>
      <Button asChild variant="secondary"><Link to="/model" hash="compare">{t("lab.models")}</Link></Button>
    </div>
  </section>;
}

export default function Review({ tool, entry }: { tool: string; entry?: HistoryEntry }) {
  if (tool === "discovery") return <Discovery />;
  if (tool === "queue") return <Queue />;
  return entry ? <Passport key={entry.id} entry={entry} /> : null;
}
