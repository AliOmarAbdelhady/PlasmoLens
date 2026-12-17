import { field } from "@plasmolens/tokens/field";
import { Link, useRouterState } from "@tanstack/react-router";
import { MessageCircle, PanelsTopLeft, BookOpen, History, Images, LayoutGrid, Moon, ScanSearch, Sun } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";
import { tips } from "@/lib/tips";
import { LogoMark } from "./Icons";

const NAV = [
  { to: "/analyse", key: "analyse", icon: ScanSearch },
  { to: "/batch", key: "batch", icon: LayoutGrid },
  { to: "/studio", key: "studio", icon: PanelsTopLeft },
  { to: "/copilot", key: "copilot", icon: MessageCircle },
  { to: "/demo", key: "demo", icon: Images },
  { to: "/history", key: "history", icon: History },
  { to: "/model", key: "model", icon: BookOpen },
] as const;

function useActive() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (to: string) => path === to || (to === "/analyse" && path.startsWith("/result"));
}

function LangToggle({ onShell }: { onShell?: boolean }) {
  const { i18n, t } = useTranslation();
  const next = i18n.language === "ar" ? "en" : "ar";
  return (
    <button type="button" onClick={() => i18n.changeLanguage(next)} lang={next}
      aria-label={t("shell.switchLanguage")}
      className={cn("press min-h-11 rounded-control px-3 text-subhead font-semibold",
        onShell ? "text-on-shell hover:bg-on-shell/10" : "text-ink hover:bg-ink/5")}>
      {next === "ar" ? "العربية" : "English"}
    </button>
  );
}

function ThemeToggle({ onShell }: { onShell?: boolean }) {
  const { t } = useTranslation();
  const { theme, isDark, setTheme } = useTheme();
  const Icon = isDark ? Sun : Moon;
  const next = isDark ? "light" : "dark";
  return (
    <button type="button" onClick={(event) => setTheme(next, event.currentTarget)}
      aria-label={t("shell.theme", { current: t(`shell.themes.${theme}`), next: t(`shell.themes.${next}`) })}
      title={t(`shell.themes.${next}`)}
      className={cn("press grid size-11 place-items-center rounded-control",
        onShell ? "text-on-shell hover:bg-on-shell/10" : "text-ink hover:bg-ink/5")}>
      <Icon size={20} aria-hidden />
    </button>
  );
}

function Brand({ onShell }: { onShell?: boolean }) {
  const { t } = useTranslation();
  return (
    <Link to="/" className={cn("flex min-h-11 items-center gap-2.5 rounded-control font-bold text-body tracking-title",
      onShell ? "text-on-shell" : "text-ink")}>
      <LogoMark size={30} />
      <span>{t("common.appName")}</span>
    </Link>
  );
}

/** Top bar on the ink shell. Nav links show from 768 px; below that the glass tab bar takes over. */
function SiteBar() {
  const { t } = useTranslation();
  const active = useActive();
  return (
    <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 pt-3 sm:px-6">
      <Brand onShell />
      <nav aria-label={t("shell.nav")} className="ms-3 hidden items-center gap-1 lg:flex">
        {NAV.map(({ to, key }) => (
          <Link key={to} to={to} aria-current={active(to) ? "page" : undefined}
            className={cn("press min-h-11 content-center rounded-full px-2.5 text-subhead font-semibold",
              active(to) ? "bg-on-shell/14 text-on-shell" : "text-on-shell-2 hover:text-on-shell")}>
            {t(key === "studio" ? "directory.title" : key === "copilot" ? "copilot.title" : `nav.${key}`)}
          </Link>
        ))}
      </nav>
      <div className="ms-auto flex items-center gap-1">
        <LangToggle onShell />
        <ThemeToggle onShell />
      </div>
    </div>
  );
}

const spring = { type: "spring", bounce: 0, duration: 0.35 } as const;

/** Floating glass bar (chrome only): appears once the ink top bar has scrolled away (≥768 px). */
function FloatingBar({ show }: { show: boolean }) {
  const { t } = useTranslation();
  const active = useActive();
  // Reduce Motion: a plain fade, no blur and no movement (MotionConfig only drops transforms).
  const reduce = useReducedMotion();
  const hidden = reduce ? { opacity: 0 } : { y: -16, opacity: 0, filter: "blur(6px)" };
  const shown = reduce ? { opacity: 1 } : { y: 0, opacity: 1, filter: "blur(0px)" };
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={hidden} animate={shown} exit={hidden} transition={reduce ? { duration: 0.15 } : spring}
          className="pointer-events-none fixed inset-x-0 top-3 z-40 hidden justify-center px-4 lg:flex">
          <div className="pl-glass glass-bar pointer-events-auto flex items-center gap-1 rounded-full py-1 ps-2 pe-1">
            <Brand />
            <span className="mx-2 h-5 w-px bg-rule" aria-hidden />
            <nav aria-label={t("shell.navCompact")} className="flex items-center gap-0.5">
              {NAV.map(({ to, key }) => (
                <Link key={to} to={to} aria-current={active(to) ? "page" : undefined}
                  className={cn("press min-h-11 content-center rounded-full px-3 text-subhead font-semibold",
                    active(to) ? "text-accent" : "text-ink-2 hover:text-ink")}>
                  {t(key === "studio" ? "directory.title" : key === "copilot" ? "copilot.title" : `nav.${key}`)}
                </Link>
              ))}
            </nav>
            <LangToggle />
            <ThemeToggle />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Floating glass tab bar for narrow screens (as in the approved iPhone sketch). */
function TabBar() {
  const { t } = useTranslation();
  const active = useActive();
  return (
    <nav aria-label={t("shell.tabs")}
      className="pl-glass glass-bar fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex h-[62px] items-center justify-around rounded-full lg:hidden">
      {NAV.filter(item => item.key !== "model" && item.key !== "demo").map(({ to, key, icon: Icon }) => (
        <Link key={to} to={to} aria-current={active(to) ? "page" : undefined}
          className={cn("press flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 rounded-full text-caption-2 font-semibold",
            active(to) ? "text-accent" : "text-ink-2")}>
          <Icon size={22} aria-hidden />
          <span>{t(key === "studio" ? "directory.short" : key === "copilot" ? "copilot.title" : `nav.short.${key}`)}</span>
        </Link>
      ))}
    </nav>
  );
}

function Footer() {
  const { t } = useTranslation();
  const [replayed, setReplayed] = useState(false);
  return (
    <footer className="mx-auto max-w-6xl px-4 pt-14 pb-32 sm:px-6 lg:pb-12">
      <p role="note" className="rounded-card border border-rule bg-elevated p-4 text-subhead">
        <strong className="font-semibold">{t("disclaimer.title")}</strong>
        <span className="text-ink-2">{t("disclaimer.body")}</span>
      </p>
      <p className="mt-4 text-footnote text-ink-2">{t("footer.line")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3">
        <button type="button" onClick={() => { tips.reset(); setReplayed(true); window.scrollTo({ top: 0 }); }}
          className="press min-h-11 font-semibold text-footnote text-accent underline">
          {t("tips.replay")}
        </button>
        <span role="status" className="text-footnote text-ink-2">{replayed ? t("tips.replayDone") : ""}</span>
      </div>
    </footer>
  );
}

const scaleMask = `url("data:image/svg+xml,${encodeURIComponent(field)}")`;

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const sentinel = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          :root[data-reveal="theme"]::view-transition-old(root),
          :root[data-reveal="theme"]::view-transition-new(root) {
            animation: none;
            mix-blend-mode: normal;
          }
          :root[data-reveal="theme"]::view-transition-new(root) {
            animation: theme-reveal 460ms cubic-bezier(.22,.68,.2,1) both;
          }
          @keyframes theme-reveal {
            from { clip-path: circle(0 at var(--theme-center)); }
            to { clip-path: circle(var(--theme-radius) at var(--theme-center)); }
          }
        }
      `}</style>
      <div className="optical-field" aria-hidden="true">
        <span style={{maskImage:scaleMask}} />
        <span style={{maskImage:scaleMask}} />
      </div>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-elevated focus:px-4 focus:py-3 focus:text-ink">
        {t("shell.skip")}
      </a>
      <header className="bg-shell">
        <SiteBar />
        <div ref={sentinel} className="h-px" aria-hidden />
      </header>
      <FloatingBar show={scrolled} />
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      <Footer />
      <TabBar />
    </>
  );
}

/** Continues the ink shell under the top bar with the page's large title (the sketch's header). */
export function PageHeader({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="bg-shell text-on-shell">
      <div className="mx-auto max-w-6xl px-4 pt-8 pb-12 sm:px-6">
        <h1 className="text-large-title font-bold tracking-title text-balance">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[65ch] text-subhead text-on-shell-2">{sub}</p>}
        {children}
      </div>
    </div>
  );
}
