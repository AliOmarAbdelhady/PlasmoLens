/**
 * Coach marks: a few short, skippable tips for one screen, each placed next to the part of the
 * screen it explains (Apple HIG › Onboarding: context-specific tips near the area they describe;
 * NN/g "Instructional overlays and coach marks": short, few, easy to dismiss).
 * Shown in a transparent Modal so VoiceOver / TalkBack stay inside it; Android Back closes it.
 * Targets register with useTipTarget(id) and must not be collapsed (collapsable={false}).
 */
import { useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, ScrollView, View, useWindowDimensions, type HostInstance, type ScrollViewInstance } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { hapticTap } from "@/lib/haptics";
import { space, useTheme } from "@/lib/theme";
import { tips, useTips } from "@/lib/tips";
import { Button, Txt, useScreenScroll } from "./ui";

export interface Tip { target: string; title: string; body: string }
interface Box { x: number; y: number; w: number; h: number }

/**
 * The tip targets of one screen instance (two stacked Result screens never share targets):
 * `const tipTargets = useTipTargets()`, `<View ref={tipTargets.ref("pick")} collapsable={false}>`,
 * `<CoachMarks targets={tipTargets} … />`.
 */
export interface TipTargets { ref: (id: string) => (node: HostInstance | null) => void; get: (id: string) => HostInstance | null }
export function useTipTargets(): TipTargets {
  const [scope] = useState(() => {
    const nodes = new Map<string, HostInstance>();
    const setters = new Map<string, (node: HostInstance | null) => void>();
    return {
      ref: (id: string) => {
        let set = setters.get(id);
        if (!set) {
          set = (node) => { if (node) nodes.set(id, node); else nodes.delete(id); };
          setters.set(id, set);
        }
        return set;
      },
      get: (id: string) => nodes.get(id) ?? null,
    };
  });
  return scope;
}

const PAD = space.sm; // around the highlighted view
const SETTLE_MS = 450; // layout, entrance springs and scrolling settle before measuring
const REDUCED_SETTLE_MS = 50; // Reduce Motion: the scroll jumps, so only wait for one layout pass
const FIND_MS = 5000; // give up on a target that never appears
const CARD_MAX = 380;
const RING = space.xxs;

function measure(v: HostInstance | null | undefined): Promise<Box | null> {
  return new Promise((resolve) => {
    if (!v) return resolve(null);
    v.measureInWindow((x: number, y: number, w: number, h: number) => resolve(w > 0 && h > 0 ? { x, y, w, h } : null));
  });
}

/** Current scroll offset, from where the content view sits inside the scroll view (includes the iOS inset). */
async function scrollOffset(sv: ScrollViewInstance): Promise<{ now: number; max: number } | null> {
  const [outer, inner] = await Promise.all([measure(sv), measure(sv.getInnerViewRef())]);
  // max leaves out the bottom inset (tab bar), so it never scrolls past the end.
  return outer && inner ? { now: outer.y - inner.y, max: Math.max(0, inner.h - outer.h) } : null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Fills one corner of the hole outside a quarter circle, so the cut-out is rounded like the cards. */
function Corner({ corner, hole, r, color }: { corner: "tl" | "tr" | "bl" | "br"; hole: Box; r: number; color: string }) {
  const right = corner === "tr" || corner === "br";
  const lower = corner === "bl" || corner === "br";
  const ring = r * 2; // border thick enough to fill the corner square
  return (
    <View style={{ position: "absolute", overflow: "hidden", width: r, height: r,
      left: right ? hole.x + hole.w - r : hole.x, top: lower ? hole.y + hole.h - r : hole.y }}>
      <View style={{ position: "absolute", width: (r + ring) * 2, height: (r + ring) * 2, borderRadius: r + ring,
        borderWidth: ring, borderColor: color, left: (right ? 0 : r) - r - ring, top: (lower ? 0 : r) - r - ring }} />
    </View>
  );
}

export function CoachMarks({ tour, items, targets }: { tour: string; items: Tip[]; targets: TipTargets }) {
  const { t } = useTranslation();
  const th = useTheme();
  const state = useTips();
  const focused = useIsFocused();
  const screen = useScreenScroll();
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width: vw, height: vh } = useWindowDimensions();
  // Development builds only: ?tip=N opens tip N (scripted Simulator screenshots have no taps).
  const { tip: devTip } = useLocalSearchParams<{ tip?: string }>();
  const [step, setStep] = useState(() => (__DEV__ && devTip ? Math.max(0, Math.min(items.length - 1, Number(devTip) - 1 || 0)) : 0));
  const [box, setBox] = useState<Box | null>(null);
  const [cardH, setCardH] = useState(0);
  const textScroll = useRef<ScrollViewInstance>(null); // flashes its indicator when long text scrolls (largest text sizes)
  const want = focused && tips.shouldShow(tour, state) && items.length > 0;
  const tip = items[Math.min(step, items.length - 1)];

  // Find the target, scroll it into view, then measure it in window coordinates.
  useEffect(() => {
    if (!want) return;
    let live = true;
    void (async () => {
      const start = Date.now();
      await wait(SETTLE_MS);
      let b = await measure(targets.get(tip.target));
      while (live && !b && Date.now() - start < FIND_MS) {
        await wait(SETTLE_MS);
        b = await measure(targets.get(tip.target));
      }
      if (!live || !b) return;
      const top = insets.top + space.x4l * 2;
      const fitsBelow = b.y >= top && b.y + Math.min(b.h, vh / 2) <= vh - insets.bottom - space.x4l * 4;
      const sv = screen?.scroll.current;
      const offset = sv && !fitsBelow ? await scrollOffset(sv) : null;
      if (sv && offset) {
        sv.scrollTo({ y: Math.min(offset.now + b.y - top, offset.max), animated: !reduce });
        await wait(reduce ? REDUCED_SETTLE_MS : SETTLE_MS);
        b = await measure(targets.get(tip.target));
      }
      if (live && b) setBox({ x: b.x - PAD, y: b.y - PAD, w: b.w + PAD * 2, h: b.h + PAD * 2 });
    })();
    return () => { live = false; };
  }, [want, tip.target, reduce, insets.top, insets.bottom, vh, screen, targets]);

  const close = useCallback(() => { setBox(null); setStep(0); }, []);
  const finish = useCallback(() => { hapticTap(); tips.markSeen(tour); close(); }, [tour, close]);
  const skipAll = useCallback(() => { tips.turnOff(); close(); }, [close]);
  const go = (n: number) => { hapticTap(); setBox(null); setStep(n); };
  const last = step >= items.length - 1;

  if (!want || !box) return null;

  // Card below the target if it fits, else above, else pinned to the bottom; a tall target is
  // shown only as far as leaves room for the card.
  const edge = space.lg;
  const cardW = Math.min(vw - edge * 2, CARD_MAX);
  const bottom = vh - insets.bottom - edge;
  const room = bottom - cardH - space.md - (insets.top + edge);
  const hole = box.h > room && room > 0 ? { ...box, h: Math.max(bottom - cardH - space.md - box.y, room / 2) } : box;
  const below = hole.y + hole.h + space.md;
  const above = hole.y - space.md - cardH;
  const topLimit = insets.top + edge;
  // Never above the status bar: at the largest text sizes the card is capped and its text scrolls.
  const cardTop = Math.max(topLimit, below + cardH <= bottom ? below : above >= topLimit ? above : bottom - cardH);
  const cardMaxH = bottom - topLimit;
  const cardLeft = Math.min(Math.max(edge, hole.x + hole.w / 2 - cardW / 2), vw - cardW - edge);
  const scrim = { position: "absolute" as const, backgroundColor: th.c.scrim };
  const radius = Math.min(th.radius.card + PAD, hole.w / 2, hole.h / 2); // concentric with the card inside

  return (
    <Modal visible transparent animationType={reduce ? "none" : "fade"} statusBarTranslucent navigationBarTranslucent
      onRequestClose={finish} supportedOrientations={["portrait", "landscape"]}>
      <View style={{ flex: 1 }} accessibilityViewIsModal>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: "absolute", inset: 0 }}>
          <View style={[scrim, { left: 0, right: 0, top: 0, height: Math.max(0, hole.y) }]} />
          <View style={[scrim, { left: 0, right: 0, top: hole.y + hole.h, bottom: 0 }]} />
          <View style={[scrim, { left: 0, width: Math.max(0, hole.x), top: hole.y, height: hole.h }]} />
          <View style={[scrim, { left: hole.x + hole.w, right: 0, top: hole.y, height: hole.h }]} />
          {(["tl", "tr", "bl", "br"] as const).map((c) => <Corner key={c} corner={c} hole={hole} r={radius} color={th.c.scrim} />)}
          {/* Accent ring: keeps the highlight visible in dark mode, where the scrim is subtle. */}
          <View style={{ position: "absolute", left: hole.x, top: hole.y, width: hole.w, height: hole.h, borderRadius: radius,
            borderWidth: RING, borderColor: th.c.accent, borderCurve: "continuous" }} />
        </View>
        {/* Hidden until measured, so it never flashes in the wrong place. */}
        <View onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
          style={{ position: "absolute", left: cardLeft, top: cardTop, width: cardW, maxHeight: cardMaxH, opacity: cardH ? 1 : 0,
            backgroundColor: th.c.card, borderRadius: th.radius.card, borderCurve: "continuous", padding: space.lg,
            borderWidth: th.hairline, borderColor: th.c.rule }}>
          <ScrollView ref={textScroll} style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space.xs }} bounces={false} persistentScrollbar
            onContentSizeChange={() => textScroll.current?.flashScrollIndicators()}>
            {items.length > 1 && <Txt v="footnote" color={th.c.text2}>{t("tips.progress", { n: step + 1, total: items.length })}</Txt>}
            <Txt v="headline" accessibilityRole="header">{tip.title}</Txt>
            <Txt v="subhead" color={th.c.text2}>{tip.body}</Txt>
          </ScrollView>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm, marginTop: space.md }}>
            <Button kind="plain" title={t("tips.skip")} onPress={skipAll} />
            <View style={{ flexGrow: 1 }} />
            {step > 0 && <Button kind="secondary" title={t("tips.back")} onPress={() => go(step - 1)} />}
            <Button title={last ? t("tips.done") : t("tips.next")} onPress={() => (last ? finish() : go(step + 1))} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
