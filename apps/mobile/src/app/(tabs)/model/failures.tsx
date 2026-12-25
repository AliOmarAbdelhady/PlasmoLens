// https://docs.expo.dev/router/reference/url-parameters/ — the open cell is a route parameter.
// https://reactnative.dev/docs/images#network-images — remote images need explicit dimensions.
import { failureConfidence, featureValue, num, pct, sortFailures, type FailureItem } from "@plasmolens/domain";
import { useQuery } from "@tanstack/react-query";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, BackHandler, Image, Pressable, useWindowDimensions, View } from "react-native";
import { Caution, Disclosure, VerdictIcon } from "@/components/Icons";
import { StepRail } from "@/components/Result";
import { Button, Card, Disclaimer, EnText, Row, Screen, SectionTitle, Txt } from "@/components/ui";
import { failureUrl, loadFailures } from "@/lib/failures";
import { space, useTheme } from "@/lib/theme";

function Thumb({ it, size }: { it: FailureItem; size: number }) {
  const th = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: th.radius.well, backgroundColor: th.c.specimen, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
      <Image source={{ uri: failureUrl(it.file) }} style={{ width: size, height: size }} resizeMode="contain" />
    </View>
  );
}

function Item({ it }: { it: FailureItem }) {
  const { t } = useTranslation();
  const th = useTheme();
  const c = it.predicted === "Parasitized" ? th.c.para : th.c.uninf;
  const type = t(`failures.types.${it.type}.name`);
  return (
    <Pressable onPress={() => router.setParams({ cell: it.file })} accessibilityRole="button"
      accessibilityLabel={t("failures.open", { type, patient: it.patient_id })}
      android_ripple={{ color: th.c.ripple }}
      style={({ pressed }) => ({ opacity: pressed ? th.opacity.pressed : 1 })}>
      <Card>
        <Row style={{ gap: space.md, alignItems: "center" }}>
          <Thumb it={it} size={72} />
          <View style={{ flex: 1, gap: space.xs }}>
            <Txt v="headline">{type}</Txt>
            <Row style={{ gap: space.xs }}>
              <VerdictIcon decision={it.predicted} size={14} color={c} />
              <Txt v="footnote" color={c} strong style={{ flexShrink: 1 }}>{t("failures.predicted")}: {t(`decision.${it.predicted}`)}</Txt>
            </Row>
            <Txt v="caption" color={th.c.text2}>{t("failures.truth")}: {t(`decision.${it.truth}`)} · {t("failures.patient", { id: it.patient_id })}</Txt>
          </View>
          <Disclosure size={18} color={th.c.text2} />
        </Row>
      </Card>
    </Pressable>
  );
}

function Detail({ it }: { it: FailureItem }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const { width } = useWindowDimensions();
  const l = i18n.language;
  const c = it.predicted === "Parasitized" ? th.c.para : th.c.uninf;
  const truth = t(`decision.${it.truth}`);
  const predicted = t(`decision.${it.predicted}`);
  return (
    <>
      <Button kind="plain" title={t("failures.back")} onPress={() => router.setParams({ cell: "" })} style={{ alignSelf: "flex-start" }} />
      <Card>
        <View style={{ alignItems: "center", marginBottom: space.md }}>
          <Thumb it={it} size={Math.min(width - 2 * space.xl, 240)} />
        </View>
        <Txt v="footnote" color={th.c.text2}>{t("failures.typeTitle")}</Txt>
        <Txt v="title2" accessibilityRole="header">{t(`failures.types.${it.type}.name`)}</Txt>
        <Txt v="subhead" color={th.c.text2} style={{ marginTop: space.xs }}>{t(`failures.types.${it.type}.what`)}</Txt>
        <Row style={{ gap: space.sm, marginTop: space.md, alignItems: "flex-start" }}>
          <VerdictIcon decision={it.predicted} size={18} color={c} />
          <Txt v="headline" color={c} style={{ flex: 1 }}>
            {t("failures.summary", { truth, predicted, conf: pct(failureConfidence(it), l) })}
          </Txt>
        </Row>
        <Txt v="caption" color={th.c.text2} style={{ marginTop: space.sm }}>{t("failures.patient", { id: it.patient_id })}</Txt>
        <EnText v="caption" color={th.c.text2} mono>{it.file}</EnText>
        {it.label_recheck && (
          <Row style={{ gap: space.sm, marginTop: space.md, alignItems: "flex-start" }}>
            <Caution size={18} color={th.c.warn} />
            <Txt v="subhead" color={th.c.warn} strong style={{ flex: 1 }}>{t("failures.recheck")}</Txt>
          </Row>
        )}
      </Card>
      <StepRail steps={it.steps.map((s) => ({ key: s.key, title: s.title, url: failureUrl(s.file) }))} />
      {it.misleading.length > 0 && (
        <Card>
          <SectionTitle>{t("failures.misleadingTitle")}</SectionTitle>
          <Txt v="subhead" color={th.c.text2}>{t("failures.misleadingIntro", { truth, predicted })}</Txt>
          {it.misleading.map((m, i) => (
            <View key={m.feature} style={{ paddingVertical: space.sm, borderTopWidth: i ? th.hairline : 0, borderColor: th.c.rule, marginTop: i ? 0 : space.sm }}>
              <EnText v="subhead" mono strong>{m.feature} = {featureValue(m.feature, m.value, l)}</EnText>
              <Txt v="footnote" color={th.c.text2}>{t("failures.typical", { label: truth, value: featureValue(m.feature, m.median_true, l) })}</Txt>
              <Txt v="footnote" color={c}>{t("failures.typical", { label: predicted, value: featureValue(m.feature, m.median_pred, l) })}</Txt>
            </View>
          ))}
        </Card>
      )}
      <Card>
        <SectionTitle>{t("failures.reasonTitle")}</SectionTitle>
        {!!t("failures.reasonEnglish") && <Txt v="footnote" color={th.c.text2}>{t("failures.reasonEnglish")}</Txt>}
        <EnText v="subhead" style={{ marginTop: space.xs }}>{it.reason}</EnText>
      </Card>
    </>
  );
}

export default function Failures() {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const { cell } = useLocalSearchParams<{ cell?: string }>();
  const q = useQuery({ queryKey: ["failures"], queryFn: loadFailures, staleTime: Infinity });
  const items = sortFailures(q.data?.items ?? []);
  const open = items.find((x) => x.file === cell);
  // Android system back on a cell returns to the list (the cell is a param, not a pushed screen).
  const hasOpen = !!open;
  useFocusEffect(useCallback(() => {
    if (!hasOpen) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      router.setParams({ cell: "" });
      return true;
    });
    return () => sub.remove();
  }, [hasOpen]));
  return (
    <>
      <Stack.Screen options={{ title: t("failures.short") }} />
      <Screen>
        {q.isPending && <ActivityIndicator accessibilityLabel={t("common.loading")} />}
        {q.isError && <Txt v="subhead" color={th.c.danger} accessibilityRole="alert">{t("failures.unavailable")}</Txt>}
        {open ? <Detail it={open} /> : q.data && (
          <>
            <Txt v="title2" accessibilityRole="header">{t("failures.title")}</Txt>
            <Txt v="body" color={th.c.text2}>
              {t("failures.sub", { shown: num(items.length, i18n.language), n: num(q.data.n_misclassified, i18n.language) })}
            </Txt>
            {!items.length && <Txt v="subhead" color={th.c.text2}>{t("failures.empty")}</Txt>}
            {items.map((it) => <Item key={it.file} it={it} />)}
          </>
        )}
        <Txt v="footnote" color={th.c.text2}>{t("failures.note")}</Txt>
        <Disclaimer />
      </Screen>
    </>
  );
}
