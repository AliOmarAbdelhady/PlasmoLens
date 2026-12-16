import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CoachMarks } from "@/components/CoachMarks";
import { Downloads, Evidence, QualityWarnings, SimilarCells, StepRail, VerdictPlate } from "@/components/result/Result";
import { PageHeader } from "@/components/Shell";
import { versionParams, when } from "@plasmolens/domain";
import { useHistory } from "@/lib/useHistory";

function Result() {
  const { id } = Route.useParams();
  const { t, i18n } = useTranslation();
  const entry = useHistory().find((e) => e.id === id);
  if (!entry) {
    return (
      <>
        <PageHeader title={t("result.missingTitle")} sub={t("result.missingBody")} />
        <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <Link to="/analyse" className="font-semibold text-accent underline">{t("result.analyseAnother")}</Link>
        </div>
      </>
    );
  }
  const r = entry.result;
  return (
    <>
      <PageHeader title={t("result.title")}
        sub={<><bdi lang="en" className="break-words [overflow-wrap:anywhere]">{entry.filename}</bdi> · {entry.truth ? t("result.trainingCell") : t("result.yourImage")} · {when(entry.createdAt, i18n.language)}</>} />
      <div className="mx-auto -mt-6 max-w-6xl space-y-6 px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="min-w-0 space-y-4">
            <div data-tip="verdict"><VerdictPlate entry={entry} /></div>
            <Link to="/studio" search={{id}} className="flex min-h-12 items-center justify-center rounded-control bg-accent px-4 font-semibold text-on-accent">{t("directory.title")}</Link>
            <QualityWarnings result={r} />
          </div>
          <section aria-labelledby="steps" className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 pt-2 pb-2 lg:pt-10">
              <h2 id="steps" className="text-title-3 font-semibold">{t("steps.title")}</h2>
            </div>
            {r.steps ? <div data-tip="steps"><StepRail steps={r.steps} /></div> : <p className="text-ink-2">{t("steps.none")}</p>}
            <p className="mt-2 max-w-[65ch] text-footnote text-ink-2">{t("steps.hint")}</p>
            <div className="mt-6"><Downloads entry={entry} /></div>
          </section>
        </div>
        <Evidence result={r} />
        <SimilarCells result={r} />
        <p className="font-mono text-caption text-ink-2">
          {t("result.versionLine", versionParams({ model: r.model_sha256.slice(0, 12), pipeline: r.pipeline_hash }))}
        </p>
        <div className="flex flex-wrap gap-4">
          <Link to="/analyse" className="press inline-flex min-h-11 items-center font-semibold text-accent underline">{t("result.analyseAnother")}</Link>
          <Link to="/history" className="press inline-flex min-h-11 items-center font-semibold text-accent underline">{t("result.toHistory")}</Link>
        </div>
      </div>
      <CoachMarks tour="result" items={[
        { target: "verdict", title: t("tips.result.verdict.title"), body: t("tips.result.verdict.body") },
        ...(r.steps ? [{ target: "steps", title: t("tips.result.steps.title"), body: t("tips.result.steps.body") }] : []),
      ]} />
    </>
  );
}

export const Route = createFileRoute("/result/$id")({ component: Result });
