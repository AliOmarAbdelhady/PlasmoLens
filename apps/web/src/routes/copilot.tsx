// https://react.dev/learn/rendering-lists — stable keys for filtered results.
// https://react.dev/learn/sharing-state-between-components — one query drives all matches.
import { findTopics, type Topic } from "@plasmolens/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Search, Sparkles } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/Shell";
import { ToolLink } from "@/components/lab/Catalog";

const common: Topic[] = ["microscope", "replay", "live", "heatmap", "competition", "settings"];
function Copilot() {
  const { t } = useTranslation();
  const [query, set] = useState("");
  const searching = !!query.trim();
  const items = searching ? findTopics(query).slice(0, 6) : common;
  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <Sparkles aria-hidden />
            {t("copilot.title")}
          </span>
        }
        sub={t("copilot.prompt")}
      />
      <div className="mx-auto -mt-6 max-w-4xl space-y-5 px-4 sm:px-6">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (items.length && searching) document.querySelector<HTMLAnchorElement>("[data-tool]")?.click();
          }}
        >
          <label className="flex min-h-16 items-center gap-3 rounded-card border border-rule bg-elevated px-5 shadow-sm focus-within:ring-2 focus-within:ring-accent">
            <Search size={22} aria-hidden className="text-accent" />
            <input
              type="search"
              dir="auto"
              className="min-h-12 min-w-0 flex-1 bg-transparent placeholder:text-ink-2"
              value={query}
              autoComplete="off"
              maxLength={180}
              onChange={(e) => set(e.target.value)}
              placeholder={t("copilot.placeholder")}
              aria-label={t("copilot.prompt")}
            />
          </label>
          <p className="mt-2 px-2 text-footnote text-ink-2">{t("copilot.local")}</p>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2 className="text-title-3 font-semibold" aria-live="polite">
            {t(searching ? "copilot.results" : "copilot.common")}
          </h2>
          <Link to="/studio" className="flex min-h-11 items-center gap-2 font-semibold text-accent">
            {t("copilot.browse")}
            <ArrowRight size={17} className="rtl:rotate-180" aria-hidden />
          </Link>
        </div>
        {items.length ? (
          <div className="grid gap-1 rounded-card border border-rule bg-elevated p-2 md:grid-cols-2">
            {items.map((topic) => (
              <ToolLink topic={topic} guide key={topic} />
            ))}
          </div>
        ) : (
          <p role="status">{t("copilot.noMatch")}</p>
        )}
      </div>
    </>
  );
}
export const Route = createFileRoute("/copilot")({ component: Copilot });
