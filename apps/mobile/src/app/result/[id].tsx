import { versionParams, when } from "@plasmolens/domain";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ToolList } from "@/components/Studio";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useWindowDimensions, View } from "react-native";
import { CoachMarks, useTipTargets } from "@/components/CoachMarks";
import { Evidence, Exports, QualityWarnings, SimilarCells, StepRail, VerdictPlate } from "@/components/Result";
import { Button, Card, Disclaimer, EnText, Screen, Txt } from "@/components/ui";
import { history } from "@/lib/history";
import { useTheme, space } from "@/lib/theme";

export default function Result() {
  const { id, step, overlay, share } = useLocalSearchParams<{
    id: string;
    step?: string;
    overlay?: string;
    share?: string;
  }>();
  // Dev-only launch helpers for Simulator review (no taps there): ?step=1..8 opens that step, ?overlay=1,
  // ?share=pdf|png|json starts that export (opens the share sheet).
  const devStep = __DEV__ && step ? Number(step) - 1 : null;
  const devOverlay = __DEV__ && overlay === "1";
  const devShare = __DEV__ && (share === "pdf" || share === "png" || share === "json") ? share : null;
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const { width } = useWindowDimensions();
  const entry = useMemo(() => history.get(id), [id]);
  const [tools, showTools] = useState(false);
  const [details, showDetails] = useState(false);
  const [exports, showExports] = useState(!!devShare);
  const tipTargets = useTipTargets();
  if (!entry) {
    return (
      <Screen>
        <Card style={{ gap: space.sm }}>
          <Txt v="title3">{t("result.missingTitle")}</Txt>
          <Txt v="subhead" color={th.c.text2}>
            {t("mobile.missingBody")}
          </Txt>
          <Button title={t("result.analyseAnother")} onPress={() => router.navigate("/analyse")} />
        </Card>
      </Screen>
    );
  }
  const r = entry.result;
  return (
    <>
      <Stack.Screen options={{ title: t(`decision.${r.decision}`) }} />
      <Screen>
        <View>
          <EnText v="footnote" color={th.c.text2} numberOfLines={2}>
            {entry.filename}
          </EnText>
          <Txt v="footnote" color={th.c.text2}>
            {entry.truth ? t("result.trainingCell") : t("result.yourImage")} ·{" "}
            {when(entry.createdAt, i18n.language)}
          </Txt>
        </View>
        <View ref={tipTargets.ref("verdict")} collapsable={false}>
          <VerdictPlate entry={entry} initialOverlay={devOverlay} />
        </View>
        <QualityWarnings result={r} />
        <View ref={tipTargets.ref("steps")} collapsable={false}>
          <StepRail steps={r.steps ?? []} initialOpen={devStep} />
        </View>
        <Button title={t("lab.open")} onPress={() => showTools(!tools)} accessibilityState={{ expanded: tools }} />
        {tools && <ToolList id={entry.id} />}
        <Button
          kind="secondary"
          title={t("lab.details")}
          onPress={() => showDetails(!details)}
          accessibilityState={{ expanded: details }}
        />
        {details && (
          <>
            <Evidence result={r} />
            <SimilarCells result={r} width={width} />
          </>
        )}
        <Button
          kind="plain"
          title={t("lab.share")}
          onPress={() => showExports(!exports)}
          accessibilityState={{ expanded: exports }}
        />
        {exports && (
          <>
            <Exports entry={entry} initialExport={devShare} />
          </>
        )}
        <Txt v="caption" color={th.c.text2}>
          {t(
            "result.versionLine",
            versionParams({ model: r.model_sha256?.slice(0, 12), pipeline: r.pipeline_hash }),
          )}
        </Txt>
        <Disclaimer />
        <CoachMarks
          tour="result"
          targets={tipTargets}
          items={[
            { target: "verdict", title: t("tips.result.verdict.title"), body: t("tips.result.verdict.body") },
            ...(r.steps?.length
              ? [{ target: "steps", title: t("tips.result.steps.title"), body: t("tips.result.steps.body") }]
              : []),
          ]}
        />
      </Screen>
    </>
  );
}
