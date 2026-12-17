// https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA23 — announce ordered chat updates.
// https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/log_role
// A named log lets readers review the conversation without moving keyboard focus.
import { ar, askGuide, en, findTopics, nameFor, type GuideTurn, type Topic } from "@plasmolens/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUp, RotateCcw, Search, MessageCircle, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/Shell";
import { ToolLink } from "@/components/lab/Catalog";
import { Button } from "@/components/ui/button";

const common: Topic[] = ["microscope", "replay", "live", "heatmap", "competition", "settings"];

// Keep completed exchanges when a visitor opens a tool and returns. A reload clears the page session.
const session = ["copilot-chat"] as const;

function FeatureFinder() {
  const { t } = useTranslation();
  const [query, set] = useState("");
  const results = useRef<HTMLDivElement>(null);
  const items = query.trim() ? findTopics(query).slice(0, 6) : [];
  return (
    <aside className="min-w-0 space-y-3 rounded-card border border-rule bg-elevated p-4">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          results.current?.querySelector<HTMLAnchorElement>("[data-tool]")?.click();
        }}
      >
        <label htmlFor="tool-search" className="text-title-3 font-semibold">
          {t("copilot.launch")}
        </label>
        <div className="mt-3 flex items-center gap-2 rounded-control bg-ground px-3 focus-within:ring-2 focus-within:ring-accent">
          <Search size={18} aria-hidden className="shrink-0 text-accent" />
          <input
            id="tool-search"
            type="search"
            dir="auto"
            className="min-h-12 min-w-0 flex-1 bg-transparent text-subhead placeholder:text-ink-2"
            value={query}
            autoComplete="off"
            maxLength={180}
            onChange={(e) => set(e.target.value)}
            placeholder={t("copilot.placeholder")}
          />
        </div>
        <p className="mt-2 text-footnote text-ink-2">{t("copilot.local")}</p>
      </form>
      <div ref={results}>
        {query.trim() && (
          <p role="status" className="text-subhead font-semibold">
            {t(items.length ? "copilot.results" : "copilot.noMatch")}
          </p>
        )}
        {items.map((topic) => (
          <ToolLink topic={topic} guide key={topic} />
        ))}
      </div>
      <Link
        to="/studio"
        className="flex min-h-11 items-center gap-2 border-t border-rule pt-2 font-semibold text-accent"
      >
        {t("copilot.browse")}
        <ArrowRight size={17} className="rtl:rotate-180" aria-hidden />
      </Link>
    </aside>
  );
}

function Chat() {
  const { t, i18n } = useTranslation();
  const cache = useQueryClient();
  const [turns, setTurns] = useState<GuideTurn[]>(() => (cache.getQueryData<GuideTurn[]>(session) ?? []));
  const [draft, edit] = useState("");
  const [pending, setPending] = useState(false);
  const [error, fail] = useState<"chat.error" | "chat.privateText">();
  const active = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const strings = i18n.language === "ar" ? ar : en;

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    const list = log.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [turns, pending]);

  async function send(value: string) {
    const content = value.trim();
    if (!content || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const messages: GuideTurn[] = [...turns, { role: "user", content }];
    fail(undefined);
    setTurns(messages);
    edit("");
    setPending(true);
    input.current?.focus({ preventScroll: true });
    try {
      const reply = await askGuide(location.origin, i18n.language, messages, controller.signal);
      if (controller.signal.aborted) return;
      if (reply.source === "local" && reply.content === strings.chat.privateText) {
        fail("chat.privateText");
        setTurns(turns);
        return;
      }
      const updated = [...messages, reply];
      cache.setQueryData(session, updated);
      setTurns(updated);
    } catch {
      if (controller.signal.aborted) return;
      fail("chat.error");
      setTurns(turns);
      edit(content);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setPending(false);
      }
    }
  }

  function stop(reset: boolean) {
    active.current?.abort();
    active.current = null;
    if (reset) cache.removeQueries({ queryKey: session, exact: true });
    edit(!reset && pending ? (turns.at(-1)?.content ?? "") : "");
    setPending(false);
    fail(undefined);
    setTurns(reset ? [] : turns.slice(0, pending ? -1 : turns.length));
    input.current?.focus();
  }

  return (
    <section className="min-w-0 space-y-4 rounded-card border border-rule bg-elevated p-4 shadow-tile sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title-3 font-semibold">{t("copilot.prompt")}</h2>
        {turns.length > 0 && (
          <Button variant="ghost" onClick={() => stop(true)}>
            <RotateCcw size={16} aria-hidden />
            {t("chat.reset")}
          </Button>
        )}
      </div>
      <div
        ref={log}
        role="log"
        aria-label={t("copilot.title")}
        tabIndex={0}
        className="max-h-[46dvh] space-y-4 overflow-y-auto overscroll-contain rounded-well p-1"
      >
        <p className="text-ink-2">{t("chat.welcome")}</p>
        {turns.map((turn, i) =>
          turn.role === "user" ? (
            <div
              key={i}
              className="ms-auto w-fit max-w-[90%] rounded-slide rounded-ee-small bg-accent px-4 py-3 text-on-accent"
            >
              <p dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {turn.content}
              </p>
            </div>
          ) : (
            <div key={i} className="space-y-2">
              <div className="flex items-center gap-2 text-footnote font-semibold text-accent">
                <MessageCircle size={16} aria-hidden />
                {t("copilot.title")} · {t(turn.source === "groq" ? "chat.groq" : "chat.local")}
              </div>
              <p dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {turn.content}
              </p>
              {!!turn.topics?.length && (
                <div className="divide-y divide-rule rounded-well bg-ground">
                  {[...new Set(turn.topics)].map((topic) => (
                    <ToolLink key={topic} topic={topic} guide />
                  ))}
                </div>
              )}
            </div>
          ),
        )}
        {pending && <p className="text-subhead text-ink-2">{t("chat.thinking")}</p>}
      </div>
      <p className="text-footnote text-ink-2" id="chat-notice">
        {t("chat.privacy")}
      </p>
      {!turns.length && (
        <div className="flex flex-wrap gap-2">
          {common.map((topic) => (
            <Button
              key={topic}
              variant="secondary"
              className="whitespace-normal text-footnote"
              onClick={() => void send(nameFor(topic, strings))}
            >
              {nameFor(topic, strings)}
            </Button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="text-warn">
          {t(error)}
        </p>
      )}
      <form
        className="flex flex-wrap items-end gap-2 rounded-well border border-rule bg-ground p-2 focus-within:ring-2 focus-within:ring-accent"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <textarea
          ref={input}
          rows={2}
          dir="auto"
          maxLength={600}
          value={draft}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send(draft);
            }
          }}
          className="min-h-12 min-w-0 flex-1 resize-y bg-transparent p-2 placeholder:text-ink-2"
          aria-label={t("chat.placeholder")}
          aria-describedby="chat-notice"
          placeholder={t("chat.placeholder")}
          readOnly={pending}
        />
        {pending ? (
          <Button key="cancel" type="button" variant="secondary" onClick={() => stop(false)}>
            <Square size={15} aria-hidden />
            {t("chat.cancel")}
          </Button>
        ) : (
          <Button type="submit" disabled={!draft.trim()}>
            <ArrowUp size={17} aria-hidden />
            {t("chat.send")}
          </Button>
        )}
      </form>
    </section>
  );
}

function Copilot() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <MessageCircle aria-hidden />
            {t("copilot.title")}
          </span>
        }
        sub={t("chat.help")}
      />
      <div className="mx-auto -mt-6 grid max-w-6xl items-start gap-5 px-4 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Chat />
        <FeatureFinder />
      </div>
    </>
  );
}
export const Route = createFileRoute("/copilot")({ component: Copilot });
