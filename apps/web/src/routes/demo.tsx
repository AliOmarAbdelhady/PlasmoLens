import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { VerdictIcon } from "@/components/Icons";
import { ProblemMessage } from "@/components/ProblemMessage";
import { PageHeader } from "@/components/Shell";
import { useAnalyse, loadDemoFile, loadDemoManifest } from "@/lib/analyse";
import { cn } from "@/lib/cn";

function Demo() {
  const { t } = useTranslation();
  const manifest = useQuery({ queryKey: ["demo-manifest"], queryFn: loadDemoManifest, staleTime: Infinity });
  const m = useAnalyse();
  const items = manifest.data ?? [];
  return (
    <>
      <PageHeader title={t("demo.title")} sub={t("demo.sub")} />
      <div className="mx-auto -mt-6 max-w-6xl space-y-4 px-4 sm:px-6">
        {m.isError && <ProblemMessage error={m.error} />}
        {manifest.isSuccess && !items.length && (
          <p className="rounded-card bg-elevated p-5 text-ink-2">{t("demo.empty")}</p>
        )}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {items.map((it) => {
            const pending = m.isPending && m.variables?.filename === it.file;
            return (
              <li key={it.file}>
                <button type="button" disabled={m.isPending}
                  onClick={async () => m.mutate({ file: await loadDemoFile(it), filename: it.file, truth: it.label })}
                  className={cn("press group block w-full rounded-card bg-elevated p-2.5 text-start shadow-tile disabled:cursor-wait",
                    pending && "ring-2 ring-accent")}
                  aria-label={t("demo.analyseOne", { label: t(`decision.${it.label}`), patient: it.patient_id })}>
                  <span className="specimen grid aspect-square place-items-center overflow-hidden rounded-well">
                    <img src={`/demo/${it.file}`} alt="" className="max-h-full max-w-full" loading="lazy" />
                  </span>
                  <span className={cn("mt-2 flex items-center gap-1.5 text-subhead font-semibold",
                    it.label === "Parasitized" ? "text-para" : "text-uninf")}>
                    <VerdictIcon decision={it.label} size={16} />{t(`decision.${it.label}`)}
                  </span>
                  <span className="block text-caption text-ink-2">
                    {pending ? t("common.working") : t("demo.patient", { id: it.patient_id })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="max-w-[65ch] text-footnote text-ink-2">{t("demo.note")}{" "}
          <Link to="/failures" className="font-semibold text-accent underline-offset-2 hover:underline">{t("failures.title")}</Link>
        </p>
      </div>
    </>
  );
}

export const Route = createFileRoute("/demo")({ component: Demo });
