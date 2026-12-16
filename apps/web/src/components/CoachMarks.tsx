/**
 * Coach marks: a short, skippable set of tips for one screen, each placed next to the part of the
 * page it explains (Apple HIG › Onboarding: context-specific tips near the area they describe;
 * NN/g "Instructional overlays and coach marks": short, few, easy to dismiss).
 * The card is a modal dialog (WAI-ARIA APG dialog pattern): focus moves in, Tab stays inside,
 * Escape closes, focus returns. Targets are marked with data-tip="<id>".
 */
import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { tips, useTips } from "@/lib/tips";

export interface Tip { target: string; title: string; body: string }
interface Box { x: number; y: number; w: number; h: number }

const PAD = 8; // space around the highlighted element
const GAP = 12; // between the highlight and the card
const EDGE = 12; // minimum distance from the viewport edge
const FIND_MS = 5000; // give up on a target that never appears
const TOP_CLEAR = 80; // room for the floating top bar when a tall target scrolls to the top
const SETTLE_MS = 600; // follow the target every frame only while scrolling / entrance animations run
const spring = { type: "spring", bounce: 0, duration: 0.35 } as const;

function findTarget(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-tip="${id}"]`);
}

function same(a: Box | null, b: Box | null) {
  return !!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

/** Wait for every target of the tour to exist (results render after data arrives). */
function useTargetsReady(ids: string[], enabled: boolean) {
  const [ready, setReady] = useState(false);
  const key = ids.join(" ");
  useEffect(() => {
    if (!enabled) return;
    const check = () => key.split(" ").every((id) => findTarget(id));
    const mo = new MutationObserver(() => { if (check()) { setReady(true); mo.disconnect(); } });
    const raf = requestAnimationFrame(() => {
      if (check()) setReady(true);
      else mo.observe(document.body, { childList: true, subtree: true });
    });
    const timer = window.setTimeout(() => mo.disconnect(), FIND_MS);
    return () => { cancelAnimationFrame(raf); mo.disconnect(); window.clearTimeout(timer); setReady(false); };
  }, [key, enabled]);
  return ready;
}

export function CoachMarks({ tour, items }: { tour: string; items: Tip[] }) {
  const { t } = useTranslation();
  const state = useTips();
  const show = tips.shouldShow(tour, state) && items.length > 0;
  const ready = useTargetsReady(items.map((i) => i.target), show);
  const [step, setStep] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState({ w: 0, h: 0 });
  const [moving, setMoving] = useState(false);
  const reduce = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const stepped = useRef(false); // spring the highlight only between tips, not on first appearance
  const open = show && ready;
  const tip = items[Math.min(step, items.length - 1)];

  // Follow the target: every frame while it settles (smooth scroll, entrance animations), then only
  // on scroll, resize and size changes.
  useEffect(() => {
    if (!open) return;
    const el = findTarget(tip.target);
    if (!el) return;
    // Tall targets (the verdict plate on a phone) scroll to the top so the card fits below them.
    const r0 = el.getBoundingClientRect();
    const behavior = reduce ? "auto" : "smooth";
    if (r0.height > window.innerHeight * 0.5) window.scrollTo({ top: window.scrollY + r0.top - TOP_CLEAR, behavior });
    else el.scrollIntoView({ block: "center", behavior });
    const update = () => {
      const r = el.getBoundingClientRect();
      const next = { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 };
      setBox((prev) => (same(prev, next) ? prev : next));
    };
    let raf = 0;
    let first = true;
    const until = performance.now() + SETTLE_MS;
    const tick = () => {
      if (first) { first = false; if (stepped.current) setMoving(true); }
      update();
      if (performance.now() < until) raf = requestAnimationFrame(tick);
      else setMoving(false);
    };
    raf = requestAnimationFrame(tick);
    const ro = new ResizeObserver(update);
    ro.observe(el);
    ro.observe(document.body);
    window.addEventListener("scroll", update, { passive: true, capture: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, [open, tip.target, reduce]);

  // Measure the card (its height depends on the text and the language) to place it.
  const measureCard = useCallback((el: HTMLDivElement | null) => {
    cardRef.current = el;
    if (!el) return;
    const ro = new ResizeObserver(() => setCard((c) => (c.w === el.offsetWidth && c.h === el.offsetHeight ? c : { w: el.offsetWidth, h: el.offsetHeight })));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const finish = useCallback(() => { tips.markSeen(tour); stepped.current = false; setStep(0); }, [tour]);
  const skipAll = useCallback(() => { tips.turnOff(); stepped.current = false; setStep(0); }, []);
  const goTo = (n: number) => { stepped.current = true; setStep(n); };
  const last = step >= items.length - 1;
  // The card is laid out hidden once to learn its size, then shown in place (no fly-in from 0×0).
  const measured = card.w > 0;
  const visible = open && !!box && measured;

  // Focus in on open, back to where it was on close; Escape closes even if focus left the card.
  useEffect(() => {
    if (!visible) return;
    returnTo.current = document.activeElement as HTMLElement | null;
    const onEsc = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); finish(); } };
    document.addEventListener("keydown", onEsc);
    return () => { document.removeEventListener("keydown", onEsc); returnTo.current?.focus?.({ preventScroll: true }); };
  }, [visible, finish]);
  useEffect(() => { if (visible) primaryRef.current?.focus({ preventScroll: true }); }, [visible, step]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab") return;
    const f = cardRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)");
    if (!f?.length) return;
    const first = f[0], end = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); end.focus(); }
    else if (!e.shiftKey && document.activeElement === end) { e.preventDefault(); first.focus(); }
  };

  if (!open || !box) return null;

  // Card below the target if it fits, else above, else pinned inside the viewport.
  const vw = window.innerWidth, vh = window.innerHeight;
  // Show only the part of a tall target that leaves room for the card below it.
  const room = vh - card.h - GAP - EDGE * 2;
  const hole = box.h > room && room > 0 ? { ...box, h: Math.max(vh - EDGE - card.h - GAP - box.y, room / 2) } : box;
  const below = hole.y + hole.h + GAP;
  const above = hole.y - GAP - card.h;
  const top = below + card.h <= vh - EDGE ? below : above >= EDGE ? above : Math.max(EDGE, vh - card.h - EDGE);
  const left = Math.min(Math.max(EDGE, hole.x + hole.w / 2 - card.w / 2), Math.max(EDGE, vw - card.w - EDGE));
  const move = reduce || !moving ? { duration: 0 } : spring;

  return createPortal(
    <div className="fixed inset-0 z-50" data-coach-marks={tour} style={measured ? undefined : { visibility: "hidden" }}>
      <div className="absolute inset-0" aria-hidden />
      <motion.div aria-hidden className="coach-hole absolute rounded-card"
        initial={false} animate={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }} transition={move} />
      <motion.div key={measured ? "shown" : "measuring"} ref={measureCard} role="dialog" aria-modal="true" aria-labelledby="coach-title" aria-describedby="coach-body"
        onKeyDown={onKeyDown}
        initial={reduce ? { opacity: 0, left, top } : { opacity: 0, scale: 0.96, left, top }} animate={{ opacity: 1, scale: 1, left, top }}
        transition={reduce ? { duration: 0.15 } : { ...spring, left: move, top: move }}
        className="coach-card absolute w-[min(22rem,calc(100vw-24px))] rounded-card bg-elevated p-4 text-ink shadow-dialog ring-1 ring-rule">
        {items.length > 1 && <p className="text-footnote text-ink-2">{t("tips.progress", { n: step + 1, total: items.length })}</p>}
        <h2 id="coach-title" className="text-body font-semibold">{tip.title}</h2>
        <p id="coach-body" className="mt-1 text-subhead text-ink-2">{tip.body}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="ghost" className="-ms-3" onClick={skipAll}>{t("tips.skip")}</Button>
          <span className="ms-auto" />
          {step > 0 && <Button variant="secondary" onClick={() => goTo(step - 1)}>{t("tips.back")}</Button>}
          <Button ref={primaryRef} onClick={() => (last ? finish() : goTo(step + 1))}>
            {last ? t("tips.done") : t("tips.next")}
          </Button>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
