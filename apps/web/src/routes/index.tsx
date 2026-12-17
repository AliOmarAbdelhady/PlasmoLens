import { getModelInfo } from "@plasmolens/api-client";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, PanelsTopLeft, MessageCircle } from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { loadDemoManifest } from "@/lib/analyse";
import { num, pct } from "@plasmolens/domain";

const STEPS = ["original", "enhanced", "cell_mask", "eroded_mask", "purple_mask", "opened_mask", "edges", "components"] as const;

/** The brand signature: a glass microscope slide with a frosted label and a real (training) cell. */
function Slide({ src }: { src?: string }) {
  const { t } = useTranslation();
  return (
    <motion.figure initial={{ y: 16, opacity: 0, rotate: -2 }} animate={{ y: 0, opacity: 1, rotate: -2 }}
      transition={{ type: "spring", bounce: 0, duration: 0.7, delay: 0.1 }}
      className="relative mx-auto w-full max-w-[520px]" dir="ltr">
      <div className="relative flex aspect-[3/1] items-stretch overflow-hidden rounded-slide bg-slide-glass/90 shadow-slide ring-1 ring-slide-label/50">
        <div className="frost-label flex w-[34%] flex-col justify-between border-e border-slide-edge p-3 text-slide-ink [--pl-elevated:var(--color-slide-label)] [--pl-text:var(--color-slide-ink)]">
          <span className="text-subhead font-bold">{t("common.appName")}</span>
          <span className="text-caption-2 text-slide-ink-2">{t("home.slideLabel")}</span>
        </div>
        <div className="grid flex-1 place-items-center">
          <div className="specimen grid aspect-square h-[78%] place-items-center overflow-hidden rounded-full ring-4 ring-slide-label/40">
            {src && <img src={src} alt={t("home.slideAlt")} className="max-h-[72%] max-w-[72%]" />}
          </div>
        </div>
      </div>
    </motion.figure>
  );
}

function Home() {
  const { t, i18n } = useTranslation();
  const l = i18n.language;
  const demo = useQuery({ queryKey: ["demo-manifest"], queryFn: loadDemoManifest, staleTime: Infinity });
  const model = useQuery({ queryKey: ["model"], queryFn: getModelInfo });
  const cell = demo.data?.find((d) => d.label === "Parasitized");
  const m = model.data;
  return (
    <>
      <div className="bg-shell text-on-shell">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-12 pb-20 sm:px-6 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:pt-16 md:pb-24">
          <div>
            <h1 className="max-w-[18ch] text-display-sm font-bold tracking-display text-balance sm:text-display">
              {t("home.title")}
            </h1>
            <p className="mt-4 max-w-[52ch] text-body leading-6 text-on-shell-2">{t("home.sub")}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild variant="onShell" size="lg"><Link to="/analyse">{t("home.ctaAnalyse")}</Link></Button>
              <Button asChild variant="onShellQuiet" size="lg"><Link to="/demo">{t("home.ctaDemo")}</Link></Button>
              <Button asChild variant="onShellQuiet" size="lg"><Link to="/studio"><PanelsTopLeft size={19} aria-hidden/>{t("directory.title")}</Link></Button>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 text-subhead font-semibold">
              <Link to="/copilot" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-on-shell/10 px-4 ring-1 ring-on-shell/25 hover:bg-on-shell/20"><MessageCircle size={18} aria-hidden/>{t("chat.launch")}</Link>
              <Link to="/live" className="inline-flex min-h-11 items-center hover:underline">{t("lab.live")}</Link>
              <Link to="/booth" className="inline-flex min-h-11 items-center hover:underline">{t("booth.link")}</Link>
            </div>
          </div>
          <Slide src={cell ? `/demo/${cell.file}` : undefined} />
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-16 px-4 pt-14 sm:px-6">
        <section aria-labelledby="how">
          <h2 id="how" className="text-title-1 font-bold tracking-title">{t("home.howTitle")}</h2>
          <p className="mt-2 max-w-[65ch] text-body leading-6 text-ink-2">{t("home.howBody")}</p>
          <ol className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-card bg-rule sm:grid-cols-4">
            {STEPS.map((k, i) => (
              <li key={k} className="bg-elevated p-4">
                <span className="text-footnote font-semibold text-accent">{num(i + 1, l)}</span>
                <p className="mt-1 text-body font-semibold">{t(`steps.${k}.name`)}</p>
                <p className="mt-1 text-footnote text-ink-2">{t(`steps.${k}.what`)}</p>
              </li>
            ))}
          </ol>
          <Link to="/model" className="press mt-4 inline-flex min-h-11 items-center gap-1.5 font-semibold text-accent">
            {t("home.howLink")}<ArrowRight size={18} className="rtl:rotate-180" aria-hidden />
          </Link>
        </section>

        <section aria-labelledby="honest" className="grid gap-8 md:grid-cols-2">
          <div>
            <h2 id="honest" className="text-title-1 font-bold tracking-title">{t("home.honestTitle")}</h2>
            <p className="mt-3 max-w-[60ch] text-body leading-6">
              {m ? t("home.honestBody", {
                n: num(m.test.n_test, l), patients: num(m.test.n_test_patients, l), acc: pct(m.test.accuracy, l, 1),
                lo: pct(m.test.accuracy_95ci_patient_bootstrap[0], l, 1), hi: pct(m.test.accuracy_95ci_patient_bootstrap[1], l, 1),
                miss: num(m.test.n_misclassified, l),
              }) : t("home.honestFallback")}
            </p>
          </div>
          <div>
            <h2 className="text-title-1 font-bold tracking-title">{t("home.notTitle")}</h2>
            <ul className="mt-3 list-disc space-y-2 ps-5 text-body leading-6 marker:text-ink-2">
              <li>{t("home.not1")}</li>
              <li>{t("home.not2")}</li>
              <li>{t("home.not3")}</li>
            </ul>
          </div>
        </section>
      </div>
    </>
  );
}

export const Route = createFileRoute("/")({ component: Home });
