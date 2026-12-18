import { getModelInfo } from "@plasmolens/api-client";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ProblemMessage } from "@/components/ProblemMessage";
import { PageHeader } from "@/components/Shell";
import { cn } from "@/lib/cn";
import { num, pct, versionParams } from "@plasmolens/domain";

const STEPS = ["original", "enhanced", "cell_mask", "eroded_mask", "purple_mask", "opened_mask", "edges", "components"] as const;

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="text-title-2 font-semibold">{children}</h2>;
}

function Model() {
  const { t, i18n } = useTranslation();
  const l = i18n.language;
  const q = useQuery({ queryKey: ["model"], queryFn: getModelInfo });
  const [filter, setFilter] = useState("");
  const features = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (q.data?.features ?? []).filter((x) => !f || `${x.name} ${x.meaning} ${x.why}`.toLowerCase().includes(f));
  }, [q.data, filter]);
  const d = q.data;
  return (
    <>
      <PageHeader title={t("model.title")} sub={t("model.sub")} />
      <div className="mx-auto -mt-6 max-w-4xl space-y-6 px-4 sm:px-6">
        {q.isError && <ProblemMessage error={q.error} />}
        {q.isPending && <div role="status" className="h-40 animate-pulse rounded-card bg-elevated motion-reduce:animate-none" aria-label={t("common.loading")} />}

        <section aria-labelledby="pipeline" className="rounded-card bg-elevated p-5 sm:p-6">
          <H2 id="pipeline">{t("model.pipelineTitle")}</H2>
          <p className="mt-1 max-w-[65ch] text-subhead text-ink-2">{t("model.pipelineIntro")}</p>
          <ol className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {STEPS.map((k, i) => (
              <li key={k} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-shell text-footnote font-semibold text-on-shell">{i + 1}</span>
                <span>
                  <span className="block text-body font-semibold">{t(`steps.${k}.name`)}</span>
                  <span className="block text-subhead text-ink-2">{t(`steps.${k}.what`)}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-subhead">{t("model.thenFeatures")}</p>
        </section>

        {d && (
          <>
            <section aria-labelledby="results" className="rounded-card bg-elevated p-5 sm:p-6">
              <H2 id="results">{t("model.resultsTitle")}</H2>
              <p className="mt-2 max-w-[65ch] text-body">
                {t("model.resultsSentence", {
                  n: num(d.test.n_test, l), patients: num(d.test.n_test_patients, l), acc: pct(d.test.accuracy, l, 1),
                  lo: pct(d.test.accuracy_95ci_patient_bootstrap[0], l, 1), hi: pct(d.test.accuracy_95ci_patient_bootstrap[1], l, 1),
                })}
              </p>
              <div className="mt-4 grid gap-6 sm:grid-cols-2">
                <dl className="grid grid-cols-2 gap-3 text-subhead">
                  {([["sensitivity", d.test.sensitivity], ["specificity", d.test.specificity], ["precision", d.test.precision], ["cv", d.test.cv_accuracy_train]] as const).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-ink-2">{t(`model.metric.${k}`)}</dt>
                      <dd className="text-title-2 font-semibold">{pct(v, l, 1)}</dd>
                    </div>
                  ))}
                </dl>
                <table className="w-full text-subhead">
                  <caption className="mb-2 text-start text-footnote text-ink-2">{t("model.cmCaption")}</caption>
                  <thead><tr><td /><th scope="col" className="p-2 text-footnote font-semibold text-ink-2">{t("model.cm.predP")}</th><th scope="col" className="p-2 text-footnote font-semibold text-ink-2">{t("model.cm.predU")}</th></tr></thead>
                  <tbody>
                    <tr><th scope="row" className="p-2 text-start text-footnote font-semibold text-ink-2">{t("model.cm.trueP")}</th>
                      <td className="rounded-s-md bg-para/12 p-2 text-center font-semibold">{num(d.test.confusion_matrix.tp, l)}</td><td className="p-2 text-center">{num(d.test.confusion_matrix.fn, l)}</td></tr>
                    <tr><th scope="row" className="p-2 text-start text-footnote font-semibold text-ink-2">{t("model.cm.trueU")}</th>
                      <td className="p-2 text-center">{num(d.test.confusion_matrix.fp, l)}</td><td className="rounded-e-md bg-uninf/12 p-2 text-center font-semibold">{num(d.test.confusion_matrix.tn, l)}</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-4 max-w-[65ch] text-subhead text-ink-2">{t("model.failures", { n: num(d.test.n_misclassified, l) })}</p>
              <Link to="/failures" className="press mt-3 inline-flex min-h-11 items-center rounded-control bg-accent px-4 text-subhead font-semibold text-on-accent">
                {t("failures.see")}
              </Link>
            </section>

            <section aria-labelledby="compare" className="rounded-card bg-elevated p-5 sm:p-6">
              <H2 id="compare">{t("model.compareTitle")}</H2>
              <p className="mt-1 max-w-[65ch] text-subhead text-ink-2">{t("model.compareIntro", { p: num(d.model.best_other.p_value, l, 2) })}</p>
              <table className="mt-3 w-full text-subhead">
                <thead className="text-footnote text-ink-2"><tr className="border-b-[0.5px] border-rule">
                  <th scope="col" className="py-2 text-start font-semibold">{t("model.col.model")}</th>
                  <th scope="col" className="py-2 text-end font-semibold">{t("model.col.cv")}</th></tr></thead>
                <tbody className="divide-y-[0.5px] divide-rule">
                  {d.comparison.map((c) => (
                    <tr key={c.model} className={cn(c.model === d.model.model && "font-semibold")}>
                      <td className="py-2"><bdi lang="en">{c.model}</bdi>{c.model === d.model.model && <span className="ms-2 text-footnote text-accent">{t("model.chosen")}</span>}</td>
                      <td className="py-2 text-end">{pct(c.cv_accuracy, l, 1)} <span className="text-ink-2">± {pct(c.cv_std, l, 1)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section aria-labelledby="families" className="rounded-card bg-elevated p-5 sm:p-6">
              <H2 id="families">{t("model.familiesTitle")}</H2>
              <p className="mt-1 max-w-[65ch] text-subhead text-ink-2">{t("model.familiesIntro")}</p>
              <ul className="mt-3 space-y-2.5">
                {d.family_importance.map((f) => (
                  <li key={f.family} className="grid grid-cols-[minmax(0,14rem)_1fr_auto] items-center gap-3 text-subhead">
                    <span><bdi lang="en">{f.family}</bdi></span>
                    <span className="h-2 rounded-full bg-[var(--pl-bar-track)]"><span className="block h-2 rounded-full bg-accent" style={{ width: `${(f.importance / d.family_importance[0].importance) * 100}%` }} /></span>
                    <span className="text-ink-2">{pct(f.importance, l, 2)}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="features" className="rounded-card bg-elevated p-5 sm:p-6">
              <H2 id="features">{t("model.featuresTitle", { n: d.features.length })}</H2>
              <label className="mt-3 block text-subhead">
                <span className="text-ink-2">{t("model.filter")}</span>
                <input value={filter} onChange={(e) => setFilter(e.target.value)} type="search"
                  className="mt-1 block min-h-11 w-full rounded-control border border-rule bg-ground px-3 text-ink placeholder:text-ink-2" placeholder={t("model.filterPlaceholder")} />
              </label>
              <ul tabIndex={0} aria-label={t("model.featuresTitle", { n: d.features.length })} className="mt-3 max-h-[480px] divide-y-[0.5px] divide-rule overflow-y-auto rounded-md" lang="en" dir="ltr">
                {features.map((f) => (
                  <li key={f.name} className="py-2.5">
                    <p className="font-mono text-footnote font-semibold">{f.name}</p>
                    <p className="text-subhead">{f.meaning}</p>
                    <p className="text-footnote text-ink-2">{f.why}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="limits" className="rounded-card bg-elevated p-5 sm:p-6">
              <H2 id="limits">{t("model.limitsTitle")}</H2>
              <ul lang="en" dir="ltr" className="mt-3 list-disc space-y-1.5 ps-5 text-subhead">
                {d.limitations.map((x) => <li key={x}>{x}</li>)}
              </ul>
              <p className="mt-4 font-mono text-caption break-all text-ink-2">
                {t("model.versionLine", versionParams({ model: d.model.sha256, pipeline: d.pipeline.hash, features: d.model.features_config_hash, sklearn: d.model.versions.sklearn }))}
              </p>
            </section>
          </>
        )}
      </div>
    </>
  );
}

export const Route = createFileRoute("/model")({ component: Model });
