import { analyseBatch, exportBatch, type BatchResult } from "@plasmolens/api-client";
import { useMutation } from "@tanstack/react-query";
import { startReview } from "@/components/lab/reviewSession";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CoachMarks } from "@/components/CoachMarks";
import { Dropzone } from "@/components/Dropzone";
import { Caution, VerdictIcon } from "@/components/Icons";
import { ProblemMessage } from "@/components/ProblemMessage";
import { PageHeader } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { loadDemoFile, loadDemoManifest } from "@/lib/analyse";
import { cn } from "@/lib/cn";
import { num, pct } from "@plasmolens/domain";

const MAX_FILES = 100; // API default BATCH_MAX_FILES

function Summary({ data }: { data: BatchResult }) {
  const { t, i18n } = useTranslation();
  const s = data.summary;
  const l = i18n.language;
  const p1 = (x: number) => `${num(x, l, 1)}%`;
  return (
    <section aria-labelledby="summary" className="rounded-card bg-elevated p-4 sm:p-6">
      <h2 id="summary" className="text-title-3 font-semibold">{t("batch.summaryTitle")}</h2>
      <p className="mt-3 text-large-title font-bold">
        {t("batch.parasitemia", { v: p1(s.parasitemia_pct) })}
      </p>
      <p className="mt-1 text-subhead text-ink-2">
        {t("batch.ci", { lo: p1(s.parasitemia_ci95_pct[0]), hi: p1(s.parasitemia_ci95_pct[1]) })}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-subhead sm:grid-cols-4">
        {([["analysed", s.n_cells], ["Parasitized", s.n_parasitized], ["Uninfected", s.n_uninfected], ["flagged", s.n_borderline + s.n_unreliable]] as const).map(([k, v]) => (
          <div key={k}>
            <dt className="text-ink-2">{k === "Parasitized" || k === "Uninfected" ? t(`decision.${k}`) : t(`batch.${k}`)}</dt>
            <dd className="text-title-2 font-semibold">{num(v, l)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 max-w-[65ch] text-subhead">
        {t("batch.corrected", { v: p1(s.corrected_parasitemia_pct), lo: p1(s.corrected_ci95_pct[0]), hi: p1(s.corrected_ci95_pct[1]),
          sens: pct(s.sensitivity, l, 1), spec: pct(s.specificity, l, 1) })}
      </p>
      {s.notes.length > 0 && (
        <ul className="mt-3 space-y-1 text-footnote text-ink-2">
          {s.notes.map((n) => <li key={n.code} className="flex gap-1.5"><Caution size={16} className="mt-px shrink-0 text-warn" />{t(`batch.notes.${n.code}`, { defaultValue: n.text, ...n.params })}</li>)}
        </ul>
      )}
    </section>
  );
}

function Batch() {
  const { t, i18n } = useTranslation();
  const [files, setFiles] = useState<File[]>([]);
  const [tooMany, setTooMany] = useState(false);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const run = useMutation({
    mutationFn: (fs: File[]) => analyseBatch(fs),
    onSuccess: (batch, photos) => startReview(batch, photos),
  });
  const exp = useMutation({
    mutationFn: async (format: "csv" | "json" | "pdf") => {
      const blob = await exportBatch(files, format);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `plasmolens-batch.${format}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
  });
  const choose = (fs: File[]) => {
    setTooMany(fs.length > MAX_FILES);
    const picked = fs.slice(0, MAX_FILES);
    setFiles(picked);
    run.mutate(picked);
  };
  const useDemo = async () => {
    const items = await loadDemoManifest();
    choose(await Promise.all(items.map(async (it) => new File([await loadDemoFile(it)], it.file, { type: "image/png" }))));
  };
  const data = run.data;
  return (
    <>
      <PageHeader title={t("batch.title")} sub={t("batch.sub")} />
      <div className="mx-auto -mt-6 max-w-6xl space-y-4 px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div data-tip="batch-pick" className="min-w-0">
            <Dropzone multiple disabled={run.isPending} label={t("batch.drop")} hint={t("batch.hint", { max: MAX_FILES })} onFiles={choose} />
          </div>
          <div className="rounded-card bg-elevated p-5 text-subhead">
            <p className="font-semibold">{t("batch.demoTitle")}</p>
            <p className="mt-1 text-ink-2">{t("batch.demoBody")}</p>
            <Button variant="secondary" className="mt-4" onClick={useDemo} disabled={run.isPending}>{t("batch.useDemo")}</Button>
          </div>
        </div>
        {tooMany && <p role="alert" className="text-subhead text-warn">{t("batch.tooMany", { max: MAX_FILES })}</p>}
        {run.isPending && (
          <p role="status" className="flex items-center gap-3 rounded-card bg-elevated p-4 text-subhead">
            <span className="size-4 animate-spin rounded-full border-2 border-accent border-t-transparent motion-reduce:animate-none" aria-hidden />
            {t("batch.working", { n: files.length })}
          </p>
        )}
        {run.isError && <ProblemMessage error={run.error} />}
        {data && (
          <>
            <Summary data={data} />
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild>
                <Link to="/studio" search={{ tool: "queue" }}>{t("lab.queue")}</Link>
              </Button>
              {(["csv", "json", "pdf"] as const).map((f) => (
                <Button key={f} variant="secondary" disabled={exp.isPending} onClick={() => exp.mutate(f)}>
                  <Download size={18} aria-hidden />{t(`batch.export.${f}`)}
                </Button>
              ))}
              {exp.isError && <span role="alert" className="text-subhead text-danger">{t("downloads.error")}</span>}
            </div>
            <div className="overflow-x-auto rounded-card bg-elevated">
              <table className="w-full min-w-[560px] text-start text-subhead">
                <caption className="sr-only">{t("batch.tableCaption")}</caption>
                <thead className="text-footnote text-ink-2">
                  <tr className="border-b-[0.5px] border-rule">
                    <th scope="col" className="p-3 text-start font-semibold">{t("batch.col.cell")}</th>
                    <th scope="col" className="p-3 text-start font-semibold">{t("batch.col.decision")}</th>
                    <th scope="col" className="p-3 text-end font-semibold">{t("batch.col.p")}</th>
                    <th scope="col" className="p-3 text-start font-semibold">{t("batch.col.notes")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y-[0.5px] divide-rule">
                  {data.items.map((it) => {
                    const r = it.result;
                    return (
                      <tr key={it.index}>
                        <td className="p-3">
                          <div className="flex items-center gap-3">
                            <span className="specimen grid size-11 shrink-0 place-items-center overflow-hidden rounded-small">
                              {urls[it.index] && <img src={urls[it.index]} alt="" className="max-h-full max-w-full" />}
                            </span>
                            <bdi lang="en" className="max-w-[28ch] truncate text-footnote">{it.filename}</bdi>
                          </div>
                        </td>
                        <td className="p-3">
                          {r ? (
                            <span className={cn("flex items-center gap-1.5 font-semibold", r.decision === "Parasitized" ? "text-para" : "text-uninf")}>
                              <VerdictIcon decision={r.decision} size={18} />{t(`decision.${r.decision}`)}
                            </span>
                          ) : <span className="text-danger">{t(`errors.${it.error?.code}.title`, { defaultValue: it.error?.title ?? "" })}</span>}
                        </td>
                        <td className="p-3 text-end">{r ? pct(r.probability_parasitized, i18n.language) : "–"}</td>
                        <td className="p-3 text-footnote text-ink-2">
                          {r?.borderline && <span className="me-2 inline-flex items-center gap-1 text-warn"><Caution size={14} />{t("batch.borderline")}</span>}
                          {r && !r.reliable && <span className="inline-flex items-center gap-1 text-warn"><Caution size={14} />{t("batch.unreliable")}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <CoachMarks tour="batch" items={[{ target: "batch-pick", title: t("tips.batch.pick.title"), body: t("tips.batch.pick.body") }]} />
    </>
  );
}

export const Route = createFileRoute("/batch")({ component: Batch });
