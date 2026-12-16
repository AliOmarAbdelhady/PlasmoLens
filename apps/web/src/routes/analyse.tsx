import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CoachMarks } from "@/components/CoachMarks";
import { Dropzone } from "@/components/Dropzone";
import { PageHeader } from "@/components/Shell";
import { ProblemMessage } from "@/components/ProblemMessage";
import { useAnalyse } from "@/lib/analyse";

function Analyse() {
  const { t } = useTranslation();
  const m = useAnalyse();
  return (
    <>
      <PageHeader title={t("analyse.title")} sub={t("analyse.sub")} />
      <div className="mx-auto -mt-6 max-w-3xl space-y-4 px-4 sm:px-6">
        <div data-tip="pick">
          <Dropzone disabled={m.isPending} label={t("analyse.drop")} hint={t("analyse.hint")}
            onFiles={([f]) => m.mutate({ file: f, filename: f.name })} />
        </div>
        {m.isPending && (
          <p role="status" className="flex items-center gap-3 rounded-card bg-elevated p-4 text-subhead">
            <span className="size-4 animate-spin rounded-full border-2 border-accent border-t-transparent motion-reduce:animate-none" aria-hidden />
            {t("analyse.working", { name: m.variables?.filename })}
          </p>
        )}
        {m.isError && <ProblemMessage error={m.error} />}
        <div data-tip="demo" className="rounded-card bg-elevated p-4 text-subhead sm:p-5">
          <p className="font-semibold">{t("analyse.noImageTitle")}</p>
          <p className="mt-1 text-ink-2">{t("analyse.noImageBody")}</p>
          <Link to="/demo" className="press mt-3 inline-flex min-h-11 items-center font-semibold text-accent underline">{t("analyse.toDemo")}</Link>
        </div>
        <p className="text-footnote text-ink-2">{t("analyse.privacy")}</p>
      </div>
      <CoachMarks tour="analyse" items={[
        { target: "pick", title: t("tips.analyse.pick.title"), body: t("tips.analyse.pick.body") },
        { target: "demo", title: t("tips.analyse.demo.title"), body: t("tips.analyse.demo.body") },
      ]} />
    </>
  );
}

export const Route = createFileRoute("/analyse")({ component: Analyse });
