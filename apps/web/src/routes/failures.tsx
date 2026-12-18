import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Caution, VerdictIcon } from "@/components/Icons";
import { PageHeader } from "@/components/Shell";
import { StepRail } from "@/components/result/Result";
import { failureUrl, loadFailures, type FailureItem } from "@/lib/analyse";
import { cn } from "@/lib/cn";
import { failureConfidence, featureValue, num, pct, sortFailures } from "@plasmolens/domain";

const tone = (label: string) => (label === "Parasitized" ? "text-para" : "text-uninf");

function Summary({ it }: { it: FailureItem }) {
  const { t, i18n } = useTranslation();
  return (
    <span>
      {t("failures.summary", {
        truth: t(`decision.${it.truth}`), predicted: t(`decision.${it.predicted}`),
        conf: pct(failureConfidence(it), i18n.language),
      })}
    </span>
  );
}

function Card({ it }: { it: FailureItem }) {
  const { t } = useTranslation();
  const type = t(`failures.types.${it.type}.name`);
  return (
    <li>
      <Link to="/failures" search={{ cell: it.file }}
        className="press group flex h-full gap-3 rounded-card bg-elevated p-3 shadow-tile"
        aria-label={t("failures.open", { type, patient: it.patient_id })}>
        <span className="specimen grid size-24 shrink-0 place-items-center overflow-hidden rounded-well">
          <img src={failureUrl(it.file)} alt="" className="max-h-full max-w-full" loading="lazy" />
        </span>
        <span className="min-w-0 space-y-1">
          <span className="block text-subhead font-semibold">{type}</span>
          <span className={cn("flex items-center gap-1.5 text-footnote font-semibold", tone(it.predicted))}>
            <VerdictIcon decision={it.predicted} size={14} />{t("failures.predicted")}: {t(`decision.${it.predicted}`)}
          </span>
          <span className="block text-footnote text-ink-2">
            {t("failures.truth")}: {t(`decision.${it.truth}`)} · {t("failures.patient", { id: it.patient_id })}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Detail({ it }: { it: FailureItem }) {
  const { t, i18n } = useTranslation();
  const l = i18n.language;
  return (
    <article className="space-y-4" aria-labelledby="failure-title">
      <section className="grid gap-5 rounded-card bg-elevated p-5 sm:grid-cols-[12rem_1fr] sm:p-6">
        <Link to="/failures" search={{}} className="press -my-2 inline-flex min-h-11 w-fit items-center gap-1 text-subhead font-semibold text-accent sm:col-span-2">
          <ChevronLeft size={18} className="rtl:rotate-180" aria-hidden />{t("failures.back")}
        </Link>
        <span className="specimen grid aspect-square w-full max-w-56 place-items-center overflow-hidden rounded-well">
          <img src={failureUrl(it.file)} alt={t("failures.patient", { id: it.patient_id })} className="max-h-full max-w-full" />
        </span>
        <div className="space-y-2">
          <p className="text-footnote text-ink-2">{t("failures.typeTitle")}</p>
          <h2 id="failure-title" className="text-title-2 font-semibold">{t(`failures.types.${it.type}.name`)}</h2>
          <p className="max-w-[65ch] text-subhead text-ink-2">{t(`failures.types.${it.type}.what`)}</p>
          <p className={cn("flex items-center gap-2 text-body font-semibold", tone(it.predicted))}>
            <VerdictIcon decision={it.predicted} size={20} />
            <Summary it={it} />
          </p>
          <p className="text-footnote text-ink-2">{t("failures.patient", { id: it.patient_id })} · <bdi lang="en" className="font-mono">{it.file}</bdi></p>
          {it.label_recheck && (
            <p className="flex items-start gap-1.5 text-subhead font-semibold text-warn">
              <Caution size={18} className="mt-0.5 shrink-0" />{t("failures.recheck")}
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="failure-steps" className="space-y-3">
        <h2 id="failure-steps" className="text-title-3 font-semibold">{t("failures.stepsTitle")}</h2>
        <StepRail steps={it.steps.map((s) => ({ key: s.key, title: s.title, url: failureUrl(s.file) }))} />
      </section>

      {it.misleading.length > 0 && (
        <section aria-labelledby="failure-misleading" className="rounded-card bg-elevated p-5 sm:p-6">
          <h2 id="failure-misleading" className="text-title-3 font-semibold">{t("failures.misleadingTitle")}</h2>
          <p className="mt-1 max-w-[65ch] text-subhead text-ink-2">
            {t("failures.misleadingIntro", { truth: t(`decision.${it.truth}`), predicted: t(`decision.${it.predicted}`) })}
          </p>
          <ul className="mt-3 divide-y-[0.5px] divide-rule">
            {it.misleading.map((m) => (
              <li key={m.feature} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-subhead">
                <span><bdi lang="en" className="font-mono font-semibold">{m.feature}</bdi> = {featureValue(m.feature, m.value, l)}</span>
                <span className="text-footnote text-ink-2">
                  {t("failures.typical", { label: t(`decision.${it.truth}`), value: featureValue(m.feature, m.median_true, l) })}
                  {" · "}
                  <span className={tone(it.predicted)}>{t("failures.typical", { label: t(`decision.${it.predicted}`), value: featureValue(m.feature, m.median_pred, l) })}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="failure-reason" className="rounded-card bg-elevated p-5 sm:p-6">
        <h2 id="failure-reason" className="text-title-3 font-semibold">{t("failures.reasonTitle")}</h2>
        {t("failures.reasonEnglish") && <p className="mt-2 text-footnote text-ink-2">{t("failures.reasonEnglish")}</p>}
        <p lang="en" dir="ltr" className="mt-2 max-w-[70ch] text-subhead">{it.reason}</p>
      </section>
      <p className="max-w-[65ch] text-footnote text-ink-2">{t("failures.note")}</p>
    </article>
  );
}

function Failures() {
  const { t, i18n } = useTranslation();
  const { cell } = Route.useSearch();
  const q = useQuery({ queryKey: ["failures"], queryFn: loadFailures, staleTime: Infinity });
  const items = sortFailures(q.data?.items ?? []);
  const open = items.find((x) => x.file === cell);
  return (
    <>
      <PageHeader title={t("failures.title")}
        sub={q.data ? t("failures.sub", { shown: num(items.length, i18n.language), n: num(q.data.n_misclassified, i18n.language) }) : undefined} />
      <div className="mx-auto -mt-6 max-w-6xl space-y-4 px-4 sm:px-6">
        {q.isPending && <div role="status" className="h-40 animate-pulse rounded-card bg-elevated motion-reduce:animate-none" aria-label={t("common.loading")} />}
        {(q.isError || (q.isSuccess && !items.length)) && (
          <p className="rounded-card bg-elevated p-5 text-ink-2">{t("failures.empty")}</p>
        )}
        {open ? <Detail it={open} /> : items.length > 0 && (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((it) => <Card key={it.file} it={it} />)}
            </ul>
            <p className="max-w-[65ch] text-footnote text-ink-2">{t("failures.note")}</p>
          </>
        )}
      </div>
    </>
  );
}

export const Route = createFileRoute("/failures")({
  component: Failures,
  validateSearch: (s: Record<string, unknown>): { cell?: string } =>
    typeof s.cell === "string" ? { cell: s.cell } : {},
});
