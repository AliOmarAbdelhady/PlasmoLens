import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Image, Pressable, useWindowDimensions, View } from "react-native";
import { VerdictIcon } from "@/components/Icons";
import { Button, Disclaimer, ProblemMessage, Row, Screen, Txt } from "@/components/ui";
import { useAnalyse } from "@/lib/analyse";
import { demoFile, demoUrl, loadDemoManifest, type DemoItem } from "@/lib/demo";
import { useTheme, space } from "@/lib/theme";

export default function Demo() {
  const { t } = useTranslation();
  const th = useTheme();
  const { width } = useWindowDimensions();
  const q = useQuery({ queryKey: ["demo"], queryFn: loadDemoManifest });
  const run = useAnalyse();
  const cols = width >= 700 ? 5 : 3;
  const size = Math.floor((Math.min(width, 900) - 32 - (cols - 1) * 12) / cols);
  const open = async (it: DemoItem) => {
    if (run.isPending) return;
    const uri = await demoFile(it);
    run.mutate({ uri, filename: it.file, mimeType: "image/png", truth: it.label });
  };
  // Development builds only: plasmolens:///demo?auto=<file> analyses that demo cell (scripted
  // Simulator screenshots for the review). Release builds ignore it.
  const { auto } = useLocalSearchParams<{ auto?: string }>();
  const done = useRef<string | null>(null);
  useEffect(() => {
    const it = q.data?.find((x) => x.file === auto);
    if (__DEV__ && it && done.current !== auto) { done.current = auto ?? null; void open(it); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, q.data]);
  return (
    <Screen>
      <Txt v="body" color={th.c.text2}>{t("demo.sub")}</Txt>
      {q.isPending && <ActivityIndicator accessibilityLabel={t("common.loading")} />}
      {q.isError && <Txt v="subhead" color={th.c.danger} accessibilityRole="alert">{t("mobile.demoUnavailable")}</Txt>}
      {run.isError && <ProblemMessage error={run.error} />}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
        {q.data?.map((it) => {
          const busy = run.isPending && run.variables?.filename === it.file;
          const c = it.label === "Parasitized" ? th.c.para : th.c.uninf;
          return (
            <Pressable key={it.file} onPress={() => open(it)} disabled={run.isPending} accessibilityRole="button"
              accessibilityLabel={t("demo.analyseOne", { label: t(`decision.${it.label}`), patient: it.patient_id })}
              style={({ pressed }) => ({ width: size, opacity: pressed ? th.opacity.pressed : 1 })}>
              <View style={{ width: size, height: size, borderRadius: th.radius.well, backgroundColor: th.c.specimen, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
                <Image source={{ uri: demoUrl(it) }} style={{ width: size, height: size }} resizeMode="contain" />
                {busy && <View style={{ position: "absolute", inset: 0, backgroundColor: th.c.scrim, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={th.c.onScrim} /></View>}
              </View>
              <Row style={{ gap: space.xs, marginTop: space.sm }}>
                <VerdictIcon decision={it.label} size={14} color={c} />
                <Txt v="footnote" color={c} strong style={{ flexShrink: 1 }} numberOfLines={1}>{t(`decision.${it.label}`)}</Txt>
              </Row>
              <Txt v="caption" color={th.c.text2}>{t("demo.patient", { id: it.patient_id })}</Txt>
            </Pressable>
          );
        })}
      </View>
      <Txt v="footnote" color={th.c.text2}>{t("demo.note")}</Txt>
      <Button kind="secondary" title={t("failures.see")} onPress={() => router.push("/model/failures")} />
      <Disclaimer />
    </Screen>
  );
}
