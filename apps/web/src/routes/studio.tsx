// https://tanstack.com/router/latest/docs/framework/react/guide/search-params — validate shared links.
// https://react.dev/learn/preserving-and-resetting-state — key tools by cell and mode.

import { type Topic } from "@plasmolens/i18n";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Monitor, Moon, Sparkles, Sun } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { groups, cellTools, ToolLink } from "@/components/lab/Catalog";

import { history, type HistoryEntry } from "@/lib/history";
import { useHistory } from "@/lib/useHistory";
import { useTheme } from "@/lib/theme";
import { tips } from "@/lib/tips";

const Inspect = lazy(() => import("@/components/lab/Inspect"));
const Learn = lazy(() => import("@/components/lab/Learn"));
const Review = lazy(() => import("@/components/lab/Review"));

function Settings() {
  const { t, i18n } = useTranslation();
  const { theme, isDark, persisted, setTheme } = useTheme();
  const Appearance = isDark ? Moon : Sun;
  const [reset, setReset] = useState(false);
  return (
    <div className="space-y-4 rounded-card border border-rule bg-elevated p-5">
      <div className="space-y-3 border-b border-rule pb-4">
        <div className="flex items-center gap-3">
          <Appearance aria-hidden className="text-accent" size={22} />
          <span className="flex-1 font-semibold" id="dark-mode-label">{t("mobile.dark")}</span>
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            aria-labelledby="dark-mode-label"
            onClick={(event) => setTheme(isDark ? "light" : "dark", event.currentTarget)}
            className="group grid min-h-11 place-items-center rounded-full"
          >
            <span className="flex w-14 rounded-full bg-ink-2 p-1 group-aria-checked:bg-accent">
              <span className="size-6 rounded-full bg-elevated shadow-tile motion-safe:transition-transform group-aria-checked:translate-x-6 rtl:group-aria-checked:-translate-x-6" />
            </span>
          </button>
        </div>
        <Button
          variant={theme === "system" ? "primary" : "secondary"}
          aria-pressed={theme === "system"}
          className="whitespace-normal"
          onClick={(event) => setTheme(theme !== "system" ? "system" : isDark ? "dark" : "light", event.currentTarget)}
        >
          <Monitor aria-hidden size={18} />
          {t("mobile.system")}
        </Button>
        {!persisted && <p role="status" className="text-footnote text-warn">{t("mobile.unsaved")}</p>}
      </div>
      <Button variant="secondary" onClick={() => void i18n.changeLanguage(i18n.language === "ar" ? "en" : "ar")}>
        {i18n.language === "ar" ? "English" : "العربية"}
      </Button>
      <div>
        <Button
          variant="ghost"
          onClick={() => {
            tips.reset();
            setReset(true);
          }}
        >
          {t("tips.replay")}
        </Button>
        {reset && <p role="status">{t("tips.replayDone")}</p>}
      </div>
    </div>
  );
}
const sections = {
  ...groups,
  start: ["analyse", "batch", "demo"],
  more: ["history", "info", "settings"],
} as const;
function Catalog({ id }: { id?: string }) {
  const { t } = useTranslation();
  const [category, setCategory] = useState("all");
  const label = (key: string) => t((key in groups ? "lab." : "directory.") + key);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-rule bg-elevated px-4 py-3">
        <label htmlFor="studio-category" className="text-subhead font-semibold">
          {t("directory.filter")}
        </label>
        <select
          id="studio-category"
          className="min-h-11 rounded-control border border-rule bg-ground px-4 font-semibold text-ink"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {["all", ...Object.keys(sections)].map((k) => (
            <option value={k} key={k}>
              {label(k)}
            </option>
          ))}
        </select>
      </div>
      <div className={category === "all" ? "grid gap-5 md:grid-cols-2" : "mx-auto max-w-3xl"}>
        {Object.entries(sections)
          .filter(([key]) => category === "all" || category === key)
          .map(([key, tools]) => (
            <section key={key} className="rounded-card border border-rule bg-elevated p-2 sm:p-3">
              <h2 className="mx-3 border-b border-rule py-3 text-title-3 font-semibold">{label(key)}</h2>
              {key === "start" && (
                <Link
                  to="/copilot"
                  data-tool="copilot"
                  className="press flex items-center gap-3 rounded-control p-3 hover:bg-accent/5"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-well bg-accent/10 text-accent">
                    <Sparkles aria-hidden size={22} />
                  </span>
                  <span>
                    <strong className="block font-semibold">{t("copilot.title")}</strong>
                    <span className="block text-footnote text-ink-2">{t("directory.guide")}</span>
                  </span>
                </Link>
              )}
              {tools.map((topic) => (
                <ToolLink key={topic} topic={topic} id={id} guide={key === "start" || key === "more"} />
              ))}
            </section>
          ))}
      </div>
    </>
  );
}
function Pick({ tool, entries }: { tool: Topic; entries: HistoryEntry[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [limit, more] = useState(5);
  const sample = useMutation({
    mutationFn: async () => {
      const { example } = await import("@/components/lab/Playback");
      const entry = await example("Parasitized");
      history.add(entry);
      return entry.id;
    },
    onSuccess: (id) => navigate({ to: "/studio", search: { tool, id } }),
  });
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-card border border-rule bg-elevated p-5">
      <div className="flex flex-wrap gap-3">
        <Button disabled={sample.isPending} onClick={() => sample.mutate()}>
          {t(sample.isPending ? "common.working" : "lab.sample")}
        </Button>
        <Button variant="secondary" asChild>
          <Link to="/analyse">{t("home.ctaAnalyse")}</Link>
        </Button>
      </div>
      {sample.isError && <p role="alert">{t("mobile.demoUnavailable")}</p>}
      {entries.length > 0 && (
        <>
          <h2 className="font-semibold">{t("lab.pick")}</h2>
          <div className="divide-y divide-rule">
            {entries.slice(0, limit).map((e) => (
              <Link
                key={e.id}
                to="/studio"
                search={{ tool, id: e.id }}
                className="flex items-center gap-3 py-3 hover:text-accent"
              >
                <img className="size-12 rounded-well bg-specimen object-contain" alt="" src={e.image} />
                <bdi className="min-w-0 truncate">{e.filename}</bdi>
              </Link>
            ))}
          </div>
          {entries.length > limit && (
            <Button variant="ghost" onClick={() => more(limit + 5)}>
              {t("lab.next")}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
function Panel({ tool, entry }: { tool: string; entry?: HistoryEntry }) {
  if (tool === "settings") return <Settings />;
  if (["passport", "queue", "discovery"].includes(tool)) return <Review tool={tool} entry={entry} />;
  if (["challenge", "academy", "competition", "replay"].includes(tool)) return <Learn tool={tool} entry={entry} />;
  return entry ? <Inspect tool={tool} entry={entry} /> : null;
}
function Studio() {
  const { t } = useTranslation();
  const { tool, id } = Route.useSearch();
  const entries = useHistory();
  const entry = entries.find((x) => x.id === id);
  const needs = tool && cellTools.has(tool);
  return (
    <>
      <PageHeader
        title={t(!tool ? "directory.title" : tool === "settings" ? "mobile.settings" : "lab." + tool)}
        sub={t(tool ? "copilot.guide." + tool : "lab.intro")}
      >
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {tool && (
            <Button asChild variant="onShellQuiet">
              <Link to="/studio" search={{ id }}>
                <ArrowLeft size={16} aria-hidden className="rtl:rotate-180" />
                {t("directory.title")}
              </Link>
            </Button>
          )}
          <Button asChild variant="onShell">
            <Link to="/copilot">
              <Sparkles size={17} aria-hidden />
              {t("chat.launch")}
            </Link>
          </Button>
          {!tool && (
            <Button asChild variant="onShellQuiet">
              <Link to="/live">{t("live.title")}</Link>
            </Button>
          )}
        </div>
      </PageHeader>
      <div className="mx-auto -mt-4 max-w-6xl px-4 sm:px-6">
        {entry && (!tool || needs) && (
          <div className="mb-4 flex items-center gap-3 rounded-card border border-rule bg-elevated p-3">
            <img src={entry.image} alt="" className="size-12 rounded-well bg-specimen object-contain" />
            <Link to="/result/$id" params={{ id: entry.id }} className="min-w-0 flex-1 truncate font-semibold">
              <bdi>{entry.filename}</bdi>
            </Link>
            <Button asChild variant="ghost">
              <Link to="/studio" search={{ tool }}>
                {t("lab.switch")}
              </Link>
            </Button>
          </div>
        )}
        {!tool ? (
          <Catalog id={id} />
        ) : needs && !entry ? (
          <Pick key={tool} tool={tool} entries={entries} />
        ) : (
          <Suspense fallback={<p role="status">{t("common.loading")}</p>}>
            <Panel key={tool + id} tool={tool} entry={entry} />
          </Suspense>
        )}
      </div>
    </>
  );
}
const valid = new Set<string>([...Object.values(groups).flat(), "settings"]);
export const Route = createFileRoute("/studio")({
  validateSearch: (s: Record<string, unknown>): { tool?: Topic; id?: string } => ({
    tool: typeof s.tool === "string" && valid.has(s.tool) ? (s.tool as Topic) : undefined,
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.tool === "live" || search.tool === "booth")
      throw redirect({ to: search.tool === "live" ? "/live" : "/booth" });
  },
  component: Studio,
});
