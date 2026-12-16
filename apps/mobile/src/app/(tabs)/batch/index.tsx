import { startReview, needsReview } from "@/lib/review";
import { openTool } from "@/components/Studio";
import { analyseBatch, exportBatch, type BatchResult } from "@plasmolens/api-client";
import { num, pct } from "@plasmolens/domain";
import { useMutation } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";
import { CoachMarks, useTipTargets } from "@/components/CoachMarks";
import { Caution, Glyph } from "@/components/Icons";
import { Button, Card, Disclaimer, ProblemMessage, Row, Screen, SectionTitle, Txt } from "@/components/ui";
import { filePart } from "@/lib/api";
import { demoFile, loadDemoManifest } from "@/lib/demo";
import { hapticError, hapticResult } from "@/lib/haptics";
import { saveAndShare } from "@/lib/share";
import { displayMaxScale, space, useTheme } from "@/lib/theme";

const MAX_FILES = 100; // API default BATCH_MAX_FILES
interface Picked { uri: string; name: string; type?: string | null }

function Summary({ data }: { data: BatchResult }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const s = data.summary;
  const l = i18n.language;
  const p1 = (x: number) => `${num(x, l, 1)}%`;
  const stats = [["analysed", s.n_cells], ["Parasitized", s.n_parasitized], ["Uninfected", s.n_uninfected], ["flagged", data.items.filter(needsReview).length]] as const;
  return (
    <Card>
      <SectionTitle>{t("batch.summaryTitle")}</SectionTitle>
      <Txt v="largeTitle" maxFontSizeMultiplier={displayMaxScale}>{t("batch.parasitemia", { v: p1(s.parasitemia_pct) })}</Txt>
      <Txt v="subhead" color={th.c.text2}>{t("batch.ci", { lo: p1(s.parasitemia_ci95_pct[0]), hi: p1(s.parasitemia_ci95_pct[1]) })}</Txt>
      <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: space.md, rowGap: space.md }}>
        {stats.map(([k, v]) => (
          <View key={k} style={{ width: "50%" }}>
            <Txt v="footnote" color={th.c.text2}>{k === "Parasitized" || k === "Uninfected" ? t(`decision.${k}`) : t(`batch.${k}`)}</Txt>
            <Txt v="title2">{num(v, l)}</Txt>
          </View>
        ))}
      </View>
      <Txt v="subhead" style={{ marginTop: space.md }}>
        {t("batch.corrected", { v: p1(s.corrected_parasitemia_pct), lo: p1(s.corrected_ci95_pct[0]), hi: p1(s.corrected_ci95_pct[1]), sens: pct(s.sensitivity, l, 1), spec: pct(s.specificity, l, 1) })}
      </Txt>
      {s.notes.map((n) => (
        <Row key={n.code} style={{ alignItems: "flex-start", marginTop: space.sm }}>
          <Caution size={14} color={th.c.warn} />
          <Txt v="footnote" color={th.c.text2} style={{ flex: 1 }}>{t(`batch.notes.${n.code}`, { defaultValue: n.text, ...n.params })}</Txt>
        </Row>
      ))}
    </Card>
  );
}

export default function Batch() {
  const { t } = useTranslation();
  const th = useTheme();
  const [files, setFiles] = useState<Picked[]>([]);
  const [tooMany, setTooMany] = useState(false);
  const parts = (fs: Picked[]) => fs.map((f) => filePart(f.uri, f.name, f.type));
  const run = useMutation({ mutationFn: (fs: Picked[]) => analyseBatch(parts(fs)), onSuccess: (d,fs) => { startReview(d,fs.map(f=>f.uri)); hapticResult(d.items.some(needsReview)); }, onError: hapticError });
  const exp = useMutation({ mutationFn: async (format: "csv" | "json" | "pdf") => saveAndShare(await exportBatch(parts(files), format), `plasmolens-batch.${format}`) });
  const choose = (fs: Picked[]) => {
    setTooMany(fs.length > MAX_FILES);
    const picked = fs.slice(0, MAX_FILES);
    setFiles(picked);
    run.mutate(picked);
  };
  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: MAX_FILES, quality: 1,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (res.canceled) return;
    choose(res.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `cell-${i + 1}.jpg`, type: a.mimeType })));
  };
  const useDemo = useMutation({
    mutationFn: async () => {
      const items = await loadDemoManifest();
      return Promise.all(items.map(async (it) => ({ uri: await demoFile(it), name: it.file, type: "image/png" })));
    },
    onSuccess: choose,
  });
  const data = run.data;
  const tipTargets = useTipTargets();
  const busy = run.isPending || useDemo.isPending;
  return (
    <Screen>
      <Txt v="body" color={th.c.text2}>{t("batch.sub")}</Txt>
      <View ref={tipTargets.ref("batch-pick")} collapsable={false}>
      <Card style={{ gap: space.md }}>
        <Button title={t("mobile.pickMany")} onPress={pick} disabled={busy} />
        <Txt v="footnote" color={th.c.text2}>{t("mobile.batchHint", { max: MAX_FILES })}</Txt>
        <View style={{ borderTopWidth: th.hairline, borderColor: th.c.rule, paddingTop: space.md, gap: space.sm }}>
          <Txt v="headline">{t("batch.demoTitle")}</Txt>
          <Txt v="subhead" color={th.c.text2}>{t("batch.demoBody")}</Txt>
          <Button kind="secondary" title={t("batch.useDemo")} onPress={() => useDemo.mutate()} disabled={busy} busy={useDemo.isPending} />
        </View>
      </Card>
      </View>
      <CoachMarks tour="batch" targets={tipTargets} items={[{ target: "batch-pick", title: t("tips.batch.pick.title"), body: t("tips.batch.pick.body") }]} />
      {tooMany && <Txt v="subhead" color={th.c.warn} accessibilityRole="alert">{t("batch.tooMany", { max: MAX_FILES })}</Txt>}
      {run.isPending && (
        <Card><Row><ActivityIndicator color={th.c.accent} /><Txt v="subhead" accessibilityLiveRegion="polite">{t("batch.working", { n: files.length })}</Txt></Row></Card>
      )}
      {run.isError && <ProblemMessage error={run.error} />}
      {useDemo.isError && <Txt v="subhead" color={th.c.danger} accessibilityRole="alert">{t("mobile.demoUnavailable")}</Txt>}
      {data && (
        <>
          <Button title={t("lab.queue")} onPress={()=>openTool("queue")}/>
          <Summary data={data} />
          <View style={{ gap: space.sm }}>
            {(["csv", "json", "pdf"] as const).map((f) => (
              <Button key={f} kind="secondary" title={t(`batch.export.${f}`)} disabled={exp.isPending} busy={exp.isPending && exp.variables === f}
                onPress={() => exp.mutate(f)} icon={<Glyph ios="square.and.arrow.up" android="share" size={18} color={th.c.onTonal} />} />
            ))}
            {exp.isError && <Txt v="subhead" color={th.c.danger} accessibilityRole="alert">{t("mobile.shareError")}</Txt>}
          </View>

        </>
      )}
      <Disclaimer />
    </Screen>
  );
}
