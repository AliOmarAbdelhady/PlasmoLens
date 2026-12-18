/**
 * Result screen parts — same content and order as the website (verdict + why first, then the 8
 * steps, evidence, similar cells, exports). Scientific images sit in black specimen wells and are
 * never blurred, tinted or put under glass.
 */
import type { AnalysisResult, FeatureEvidence, SimilarCell, StepImage } from "@plasmolens/api-client";
import { resultReport, resultShareCard } from "@plasmolens/api-client";
import {
  BORDERLINE, featureValue, isolateLtr, meaningOf, pct, reasonKey, resultForExport, STEP_KEYS, trackPosition, type HistoryEntry,
} from "@plasmolens/domain";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Image, Modal, Pressable, ScrollView, Switch, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { filePart } from "@/lib/api";
import { hapticTap } from "@/lib/haptics";
import { saveAndShare } from "@/lib/share";
import { displayMaxScale, isIOS, space, useTheme, type Theme } from "@/lib/theme";
import { Caution, Glyph, VerdictIcon } from "./Icons";
import { Button, Card, EnText, Row, SectionTitle, Txt } from "./ui";

const png = (b64: string) => `data:image/png;base64,${b64}`;
/** A step image from the API (base64) or a remote file (the failure gallery). */
export type StepSource = StepImage | { key: string; title: string; url: string };
const stepSrc = (s: StepSource) => ("url" in s ? s.url : png(s.png_base64));
const verdictColor = (th: Theme, d: string) => (d === "Parasitized" ? th.c.para : th.c.uninf);
// Spring from tokens (th.spring = ios.spring.default): critically damped, no overshoot; Reduce Motion skips it.

export function ProbabilityBar({ p, threshold, decision, borderline }: { p: number; threshold: number; decision: string; borderline: boolean }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const w = useSharedValue(0);
  useEffect(() => { w.value = withSpring(p, th.spring); }, [p, w, th.spring]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View accessible accessibilityRole="image" style={{ height: 8, marginTop: space.md, borderRadius: th.radius.capsule, backgroundColor: th.c.track }}
      accessibilityLabel={t("result.barLabel", { p: pct(p, i18n.language), cut: pct(threshold, i18n.language) })}>
      {borderline && (
        <View style={{ position: "absolute", top: -4, bottom: -4, start: `${(threshold - BORDERLINE) * 100}%`, width: `${BORDERLINE * 200}%`,
          borderWidth: 1, borderStyle: "dashed", borderColor: th.c.warn, borderRadius: th.radius.capsule, backgroundColor: th.c.warnWash }} />
      )}
      <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, start: 0, borderRadius: th.radius.capsule, backgroundColor: verdictColor(th, decision) }, fill]} />
      <View style={{ position: "absolute", top: -4, bottom: -4, width: 2, marginStart: -1, borderRadius: th.radius.capsule, start: `${threshold * 100}%`, backgroundColor: th.c.text }} />
    </View>
  );
}

function PositionTrack({ ev, decision }: { ev: FeatureEvidence; decision: string }) {
  const th = useTheme();
  const x = trackPosition(ev.position, decision);
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ height: 4, borderRadius: th.radius.capsule, backgroundColor: th.c.track, marginTop: space.sm, marginBottom: space.md }}>
      <View style={{ position: "absolute", top: -3, width: 10, height: 10, marginStart: -5, borderRadius: th.radius.capsule, borderWidth: 2, borderColor: th.c.card,
        start: `${x * 100}%`, backgroundColor: x >= 0.5 ? th.c.para : th.c.uninf }} />
    </View>
  );
}

/** The frosted-label verdict plate (opaque content surface, not glass). */
export function VerdictPlate({ entry, initialOverlay = false }: { entry: HistoryEntry; initialOverlay?: boolean }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const r = entry.result;
  const [overlay, setOverlay] = useState(initialOverlay);
  const ex = r.explanation;
  const l = i18n.language;
  // At accessibility text sizes the verdict needs the full width: stack the image above it
  // (HIG "Typography › Dynamic Type": reflow instead of truncating or breaking words).
  const stacked = useWindowDimensions().fontScale >= 1.35;
  return (
    <View style={{ backgroundColor: th.c.card, borderRadius: th.radius.card, overflow: "hidden", borderCurve: "continuous",
      borderWidth: r.borderline ? 2 : 0, borderStyle: "dashed", borderColor: th.c.warn }}>
      <View style={{ padding: space.lg, gap: space.lg, flexDirection: stacked ? "column" : "row", backgroundColor: r.borderline ? th.c.warnWash : th.c.card,
        borderBottomWidth: th.hairline, borderColor: th.c.rule }}>
        <View style={{ width: 112, height: 112, borderRadius: th.radius.well, backgroundColor: th.c.specimen, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
          <Image source={{ uri: overlay && r.overlay_png_base64 ? png(r.overlay_png_base64) : entry.image }}
            style={{ width: "100%", height: "100%" }} resizeMode="contain"
            accessibilityLabel={overlay ? t("result.overlayAlt") : t("result.originalAlt")} />
        </View>
        <View style={{ flex: stacked ? undefined : 1, minWidth: 0 }}>
          {r.borderline && (
            <Row style={{ marginBottom: space.xxs }}>
              <Caution size={16} color={th.c.warn} />
              <Txt v="subhead" color={th.c.warn} strong style={{ flexShrink: 1 }}>{t("result.borderline")}</Txt>
            </Row>
          )}
          <Row>
            <VerdictIcon decision={r.decision} size={24} color={verdictColor(th, r.decision)} />
            <Txt v="title1" accessibilityRole="header" color={verdictColor(th, r.decision)} maxFontSizeMultiplier={displayMaxScale} style={{ flexShrink: 1 }}>{t(`decision.${r.decision}`)}</Txt>
          </Row>
          <Txt v="subhead" color={th.c.text2} style={{ marginTop: space.xxs }}>
            {t("result.probability", { p: pct(r.probability_parasitized, l), cut: pct(r.threshold, l) })}
          </Txt>
          <ProbabilityBar p={r.probability_parasitized} threshold={r.threshold} decision={r.decision} borderline={r.borderline} />
          <Txt v="subhead" color={ex.confidence === "borderline" ? th.c.warn : th.c.accent} strong style={{ marginTop: space.md }}>
            {t(`confidence.${ex.confidence}`)}
          </Txt>
        </View>
      </View>
      {r.overlay_png_base64 && (
        <Row style={{ paddingHorizontal: space.lg, minHeight: th.minTarget, justifyContent: "space-between", borderBottomWidth: th.hairline, borderColor: th.c.rule }}>
          <Txt v="body" style={{ flexShrink: 1 }}>{t("result.showOverlay")}</Txt>
          <Switch value={overlay} onValueChange={(v) => { hapticTap(); setOverlay(v); }} accessibilityLabel={t("result.showOverlay")}
            trackColor={{ true: th.c.accent }} />
        </Row>
      )}
      <View style={{ padding: space.lg, gap: space.xxs }}>
        <Txt v="body">{t(...reasonKey(ex.reason, l))}</Txt>
        <View style={{ marginTop: space.md }}>
          {ex.supporting.slice(0, 3).map((ev) => (
            <View key={ev.feature}>
              <Row style={{ justifyContent: "space-between", gap: space.md }}>
                <EnText v="footnote" color={th.c.text2} style={{ flex: 1 }}>{meaningOf(ev)}</EnText>
                <Txt v="headline">{featureValue(ev.feature, ev.value, l)}</Txt>
              </Row>
              <PositionTrack ev={ev} decision={r.decision} />
            </View>
          ))}
          <Row style={{ justifyContent: "space-between" }}>
            <Txt v="caption" color={th.c.text2}>{t("result.typicalUninfected")}</Txt>
            <Txt v="caption" color={th.c.text2}>{t("result.typicalParasitized")}</Txt>
          </Row>
        </View>
      </View>
      {entry.truth && (
        <Txt v="footnote" color={th.c.text2} style={{ paddingHorizontal: space.lg, paddingVertical: space.md, borderTopWidth: th.hairline, borderColor: th.c.rule }}>
          {t("result.truth", { label: t(`decision.${entry.truth}`) })} {entry.truth === r.decision ? t("result.truthMatch") : t("result.truthMiss")}
        </Txt>
      )}
    </View>
  );
}

export function QualityWarnings({ result }: { result: AnalysisResult }) {
  const { t } = useTranslation();
  const th = useTheme();
  if (!result.quality.length) return null;
  return (
    <Card tone="warn">
      <Row>
        <Caution size={18} color={th.c.warn} />
        <Txt v="headline" color={th.c.warn} accessibilityRole="header" style={{ flexShrink: 1 }}>{t("result.qualityTitle")}</Txt>
      </Row>
      {result.quality.map((m) => <Txt key={m.code} v="subhead" style={{ marginTop: space.sm }}>{t(`quality.${m.code}`, { defaultValue: m.text })}</Txt>)}
    </Card>
  );
}

/** The 8 intermediate images (RULES §5); each opens a native page sheet. */
export function StepRail({ steps, initialOpen = null }: { steps: StepSource[]; initialOpen?: number | null }) {
  const { t } = useTranslation();
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<number | null>(initialOpen);
  const ordered = STEP_KEYS.map((k) => steps.find((s) => s.key === k)).filter((s): s is StepSource => !!s);
  if (!ordered.length) return <Txt v="subhead" color={th.c.text2}>{t("steps.none")}</Txt>;
  const cur = open === null ? null : ordered[open];
  return (
    <View>
      <SectionTitle>{t("steps.title")}</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        style={{ backgroundColor: th.c.specimen, borderRadius: th.radius.card, marginTop: space.sm }} contentContainerStyle={{ padding: space.md, gap: space.md }}>
        {ordered.map((s, i) => (
          <Pressable key={s.key} onPress={() => { hapticTap(); setOpen(i); }} accessibilityRole="button"
            accessibilityLabel={t("steps.open", { name: t(`steps.${s.key}.name`) })}
            android_ripple={{ color: th.c.ripple }}
            style={({ pressed }) => ({ width: 84, opacity: pressed ? th.opacity.pressed : 1 })}>
            <View style={{ width: 84, height: 84, borderWidth: 1, borderColor: th.c.specimenFrame, alignItems: "center", justifyContent: "center" }}>
              <Image source={{ uri: stepSrc(s) }} style={{ width: 82, height: 82 }} resizeMode="contain" />
            </View>
            <Txt v="caption" color={th.c.onSpecimen} numberOfLines={2} style={{ marginTop: space.sm }}>
              <Txt v="caption" color={th.c.onSpecimenSecondary}>{i + 1} </Txt>{t(`steps.${s.key}.name`)}
            </Txt>
          </Pressable>
        ))}
      </ScrollView>
      <Txt v="footnote" color={th.c.text2} style={{ marginTop: space.sm }}>{t("steps.hint")}</Txt>
      <Modal visible={cur !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(null)}>
        {cur && open !== null && (
          <View style={{ flex: 1, backgroundColor: th.c.ground, padding: space.xl,
            // iOS shows a page sheet below the status bar; Android's modal is full screen, so clear it.
            paddingTop: isIOS ? space.xl : space.xl + insets.top, paddingBottom: space.xl + insets.bottom, gap: space.md }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Txt v="footnote" color={th.c.text2}>{t("mobile.stepOf", { n: open + 1, total: ordered.length })}</Txt>
              <Pressable onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel={t("common.close")} hitSlop={8}
                android_ripple={{ color: th.c.ripple, borderless: true }}
                style={{ width: th.minTarget, height: th.minTarget, alignItems: "center", justifyContent: "center", borderRadius: th.radius.capsule, backgroundColor: th.c.tonal }}>
                <Glyph name="x" size={18} color={th.c.onTonal} />
              </Pressable>
            </Row>
            <Txt v="title2" accessibilityRole="header">{t(`steps.${cur.key}.name`)}</Txt>
            <Txt v="subhead" color={th.c.text2}>{t(`steps.${cur.key}.what`)}</Txt>
            <View style={{ flex: 1, backgroundColor: th.c.specimen, borderRadius: th.radius.well, padding: space.md, alignItems: "center", justifyContent: "center" }}>
              <Image source={{ uri: stepSrc(cur) }} style={{ width: "100%", height: "100%" }} resizeMode="contain"
                accessibilityLabel={t(`steps.${cur.key}.name`)} />
            </View>
            <Txt v="footnote" color={th.c.text2}>{t("steps.serverTitle")} <Txt v="footnote" color={th.c.text2} mono>{isolateLtr(cur.title)}</Txt></Txt>
            <Row style={{ justifyContent: "space-between" }}>
              <Button kind="secondary" title={t("steps.prev")} disabled={open === 0} onPress={() => setOpen(open - 1)} />
              <Button kind="secondary" title={t("steps.next")} disabled={open === ordered.length - 1} onPress={() => setOpen(open + 1)} />
            </Row>
          </View>
        )}
      </Modal>
    </View>
  );
}

function EvidenceList({ items, title, forClass, againstClass }: { items: FeatureEvidence[]; title: string; forClass: string; againstClass: string }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const l = i18n.language;
  if (!items.length) return null;
  return (
    <View style={{ marginTop: space.md }}>
      <Txt v="headline">{title}</Txt>
      {items.map((ev) => (
        <View key={ev.feature} style={{ paddingVertical: space.md, borderBottomWidth: th.hairline, borderColor: th.c.rule, gap: space.xxs }}>
          <Row style={{ justifyContent: "space-between", alignItems: "flex-start", gap: space.md }}>
            <EnText v="subhead" strong style={{ flex: 1 }}>{meaningOf(ev)}</EnText>
            <Txt v="subhead" strong>{featureValue(ev.feature, ev.value, l)}</Txt>
          </Row>
          <Txt v="footnote" color={th.c.text2}>
            {t("evidence.typical", { a: t(`decision.${forClass}`), av: featureValue(ev.feature, ev.median_pred, l), b: t(`decision.${againstClass}`), bv: featureValue(ev.feature, ev.median_true, l) })}
          </Txt>
          <EnText v="footnote" color={th.c.text2}>{ev.why}</EnText>
          <EnText v="caption" color={th.c.text2} mono>{ev.feature}</EnText>
        </View>
      ))}
    </View>
  );
}

export function Evidence({ result }: { result: AnalysisResult }) {
  const { t } = useTranslation();
  const th = useTheme();
  const ex = result.explanation;
  const other = ex.decision === "Parasitized" ? "Uninfected" : "Parasitized";
  return (
    <Card>
      <SectionTitle>{t("evidence.title")}</SectionTitle>
      <Txt v="subhead" color={th.c.text2}>{t("evidence.intro")}</Txt>
      <EvidenceList items={ex.supporting} forClass={ex.decision} againstClass={other} title={t("evidence.for", { decision: t(`decision.${ex.decision}`) })} />
      <EvidenceList items={ex.opposing} forClass={other} againstClass={ex.decision} title={t("evidence.against", { decision: t(`decision.${other}`) })} />
    </Card>
  );
}

function SimilarTile({ c, size }: { c: SimilarCell; size: number }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  return (
    <View style={{ width: size }}>
      <View style={{ width: size, height: size, borderRadius: th.radius.well, backgroundColor: th.c.specimen, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
        {c.thumbnail_jpeg_base64
          ? <Image source={{ uri: `data:image/jpeg;base64,${c.thumbnail_jpeg_base64}` }} style={{ width: size, height: size }} resizeMode="contain"
              accessibilityLabel={t("similar.alt", { label: t(`decision.${c.label}`) })} />
          : <Txt v="caption" color={th.c.onSpecimen}>{t("similar.noImage")}</Txt>}
      </View>
      <Row style={{ gap: space.xs, marginTop: space.sm }}>
        <VerdictIcon decision={c.label} size={13} color={verdictColor(th, c.label)} />
        <Txt v="caption" color={verdictColor(th, c.label)} strong style={{ flexShrink: 1 }} numberOfLines={1}>{t(`decision.${c.label}`)}</Txt>
      </Row>
      <Txt v="caption" color={th.c.text2}>{t("similar.proximity", { p: pct(c.proximity, i18n.language) })}</Txt>
    </View>
  );
}

export function SimilarCells({ result, width }: { result: AnalysisResult; width: number }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const s = result.similar;
  if (!s || !s.items.length) return null;
  const size = Math.floor((width - 32 - 32 - 3 * 10) / 4);
  return (
    <Card>
      <SectionTitle>{t("similar.title")}</SectionTitle>
      <Txt v="subhead" color={th.c.text2}>
        {t("similar.intro", { k: s.k, count: s.n_parasitized, pool: new Intl.NumberFormat(i18n.language === "ar" ? "ar-u-nu-latn" : "en").format(s.pool_size) })}
      </Txt>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md, marginTop: space.md }}>
        {s.items.map((c) => <SimilarTile key={c.filename} c={c} size={size} />)}
      </View>
    </Card>
  );
}

export function Exports({ entry, initialExport }: { entry: HistoryEntry; initialExport?: "pdf" | "png" | "json" | null }) {
  const { t } = useTranslation();
  const th = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const stem = entry.filename.replace(/\.[^.]+$/, "");
  const run = async (kind: "pdf" | "png" | "json") => {
    setBusy(kind);
    setError(false);
    try {
      if (kind === "json") await saveAndShare(JSON.stringify(resultForExport(entry), null, 2), `${stem}-plasmolens.json`);
      else {
        const file = filePart(entry.image, entry.filename);
        await saveAndShare(kind === "pdf" ? await resultReport(file) : await resultShareCard(file), `${stem}-plasmolens.${kind}`);
      }
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };
  const started = useRef(false);
  useEffect(() => {
    if (initialExport && !started.current) { started.current = true; void run(initialExport); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialExport]);
  return (
    <View style={{ gap: space.sm }}>
      <Button kind="secondary" title={t("downloads.pdf")} busy={busy === "pdf"} disabled={!!busy} onPress={() => run("pdf")}
        icon={<Glyph name="file-text" size={18} color={th.c.onTonal} />} />
      <Button kind="secondary" title={t("downloads.card")} busy={busy === "png"} disabled={!!busy} onPress={() => run("png")}
        icon={<Glyph name="image" size={18} color={th.c.onTonal} />} />
      <Button kind="secondary" title={t("downloads.json")} busy={busy === "json"} disabled={!!busy} onPress={() => run("json")}
        icon={<Glyph name="share-2" size={18} color={th.c.onTonal} />} />
      {error && <Txt v="subhead" color={th.c.danger} accessibilityRole="alert">{t("mobile.shareError")}</Txt>}
      <Txt v="footnote" color={th.c.text2}>{t("downloads.note")}</Txt>
    </View>
  );
}
