import { analyse } from "@plasmolens/api-client";
import { pct, type HistoryEntry } from "@plasmolens/domain";
import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Image, TextInput, View } from "react-native";
import { filePart } from "@/lib/api";
import { annotate, currentReview, matches, needsReview, passport, ranked, type Annotation } from "@/lib/review";
import { saveAndShare } from "@/lib/share";
import { space, useTheme } from "@/lib/theme";
import { Button, Card, EnText, ProblemMessage, Row, SectionTitle, Txt } from "./ui";
import { Tabs } from "./Studio";

function Export({ data, name, title }: { data: unknown; name: string; title: string }) {
  const { t } = useTranslation();
  const th = useTheme();
  const action = useMutation({ mutationFn: () => saveAndShare(JSON.stringify(data, null, 2), name) });
  return (
    <>
      <Button
        kind="secondary"
        title={title}
        onPress={() => action.mutate()}
        busy={action.isPending}
        disabled={action.isPending}
      />
      {action.isError && <Txt color={th.c.danger}>{t("mobile.shareError")}</Txt>}
    </>
  );
}

export function Passport({ entry }: { entry: HistoryEntry }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const r = entry.result;
  const verify = useMutation({
    mutationFn: async () => matches(r, await analyse(filePart(entry.image, entry.filename))),
  });
  return (
    <>
      <Card style={{ gap: space.sm }}>
        <EnText mono v="headline" selectable>
          {entry.id}
        </EnText>
        <Txt v="footnote" color={th.c.text2}>
          {new Date(entry.createdAt).toLocaleString()}
        </Txt>
        {(
          [
            ["score", pct(r.probability_parasitized, i18n.language, 2)],
            ["threshold", String(r.threshold)],
            ["hash", r.model_sha256],
            ["pipeline", r.pipeline_hash],
          ] as const
        ).map(([k, value]) => (
          <View key={k}>
            <Txt v="footnote" color={th.c.text2}>
              {t("lab." + k)}
            </Txt>
            <EnText mono selectable v="subhead">
              {value}
            </EnText>
          </View>
        ))}
      </Card>
      <Txt v="footnote" color={th.c.text2}>
        {t("lab.rerun")}
      </Txt>
      <Button
        title={t("lab.verify")}
        disabled={verify.isPending}
        busy={verify.isPending}
        onPress={() => verify.mutate()}
      />
      {verify.isSuccess && (
        <Txt accessibilityLiveRegion="polite" color={verify.data ? th.c.accent : th.c.warn}>
          {t(verify.data ? "lab.match" : "lab.mismatch")}
        </Txt>
      )}
      {verify.isError && <ProblemMessage error={verify.error} />}
      <Export title={t("lab.record")} name={"passport-" + entry.id + ".json"} data={passport(entry)} />
    </>
  );
}

export function Queue() {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const session = currentReview();
  const [mode, setMode] = useState(session?.batch.items.some(needsReview) ? "flagged" : "all");
  const [index, setIndex] = useState(0);
  const [notes, setNotes] = useState(session?.annotations ?? {});
  if (!session)
    return (
      <Card style={{ gap: space.md }}>
        <Txt>{t("lab.empty")}</Txt>
        <Button title={t("titles.batch")} onPress={() => router.navigate("/batch")} />
      </Card>
    );
  const rows = ranked(session.batch.items).filter((it) => mode === "all" || needsReview(it));
  const item = rows[index];
  const r = item?.result;
  const mark = notes[item?.index] ?? {};
  function change(value: Annotation) {
    setNotes(annotate(item.index, value));
  }
  return (
    <>
      <Tabs
        items={["flagged", "all"]}
        value={mode}
        select={(v) => {
          setIndex(0);
          setMode(v);
        }}
      />
      <Txt v="footnote" color={th.c.text2}>
        {t("lab.priority")}
      </Txt>
      {item && (
        <Card style={{ gap: space.sm }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt strong>
              {index + 1} / {rows.length}
            </Txt>
            <Txt v="footnote">
              {t("lab.pending", { count: rows.filter((it) => !notes[it.index]?.done).length })}
            </Txt>
          </Row>
          <Row>
            <Image
              source={{ uri: session.photos[item.index] }}
              style={{ width: 80, height: 80, borderRadius: th.radius.thumb, backgroundColor: th.c.specimen }}
              resizeMode="contain"
            />
            <View style={{ flex: 1 }}>
              <EnText v="caption" numberOfLines={2}>
                {item.filename}
              </EnText>
              {r ? (
                <>
                  <Txt strong>{t("decision." + r.decision)}</Txt>
                  <Txt v="footnote">
                    {t("lab.score")} · {pct(r.probability_parasitized, i18n.language, 1)}
                  </Txt>
                  <Txt color={th.c.warn} v="footnote">
                    {[!r.reliable && t("batch.unreliable"), r.borderline && t("batch.borderline")]
                      .filter(Boolean)
                      .join(" · ")}
                  </Txt>
                </>
              ) : (
                <Txt color={th.c.danger}>
                  {t("errors." + item.error?.code + ".title", { defaultValue: item.error?.title ?? "" })}
                </Txt>
              )}
            </View>
          </Row>
          <TextInput
            key={item.index}
            placeholder={t("lab.note")}
            accessibilityLabel={t("lab.note")}
            placeholderTextColor={th.c.text2}
            maxLength={500}
            value={mark.note ?? ""}
            onChangeText={(note) => change({ note })}
            style={[
              th.type.body,
              {
                color: th.c.text,
                padding: space.md,
                backgroundColor: th.c.ground,
                borderRadius: th.radius.field,
                minHeight: th.minTarget,
              },
            ]}
          />
          <Button
            title={t(mark.done ? "lab.undo" : "lab.done")}
            kind={mark.done ? "secondary" : "primary"}
            onPress={() => {
              change({ done: !mark.done });
              if (!mark.done && index + 1 < rows.length) setIndex(index + 1);
            }}
          />
          <Row style={{ justifyContent: "space-between" }}>
            <Button kind="plain" title={t("lab.prev")} disabled={!index} onPress={() => setIndex(index - 1)} />
            <Button
              kind="plain"
              title={t("lab.next")}
              disabled={index === rows.length - 1}
              onPress={() => setIndex(index + 1)}
            />
          </Row>
        </Card>
      )}
      {!item && <Txt>{t("lab.pending", { count: 0 })}</Txt>}
      <Export
        title={t("lab.report")}
        name="batch-review.json"
        data={session.batch.items.map((it) => ({
          index: it.index,
          filename: it.filename,
          decision: it.result?.decision,
          error: it.error?.code,
          flagged: needsReview(it),
          reviewed: !!notes[it.index]?.done,
          note: notes[it.index]?.note ?? "",
        }))}
      />
    </>
  );
}

// Recorded grouped training experiments, ml/outputs/results/drop_family_importance.csv.
// Drops are percentage points relative to retraining with all groups.
const drops = {
  spots: 0.04615,
  shape: 0.01351,
  colour: 0.03245,
  darkness: 0.00966,
  hist: 0.25532,
  texture: 0.08237,
};
export function Discovery() {
  const { t } = useTranslation();
  const th = useTheme();
  const [pick, select] = useState("");
  return (
    <>
      <Card style={{ gap: space.md }}>
        <SectionTitle>{t("lab.ablation")}</SectionTitle>
        <Txt v="subhead">{t("lab.guess")}</Txt>
        <Tabs items={Object.keys(drops)} value={pick} select={select} />
        <Txt v="footnote" color={th.c.text2}>
          {t("lab.baseline", { value: "95.997" })}
        </Txt>
        {pick && (
          <>
            <Txt strong accessibilityLiveRegion="polite">
              {t("lab." + pick)} · {t("lab.drop", { value: drops[pick as keyof typeof drops].toFixed(3) })}
            </Txt>
            {Object.entries(drops)
              .sort((a, b) => b[1] - a[1])
              .map(([key, n]) => (
                <View key={key}>
                  <Row style={{ justifyContent: "space-between" }}>
                    <Txt v="footnote" strong={pick === key}>
                      {t("lab." + key)}
                    </Txt>
                    <Txt mono v="footnote">
                      {n.toFixed(3)}
                    </Txt>
                  </Row>
                  <View style={{ height: 6, backgroundColor: th.c.track, borderRadius: th.radius.capsule }}>
                    <View
                      style={{
                        height: 6,
                        width: ((n / drops.hist) * 100 + "%") as `${number}%`,
                        borderRadius: th.radius.capsule,
                        backgroundColor: pick === key ? th.c.para : th.c.accent,
                      }}
                    />
                  </View>
                </View>
              ))}
            <Txt v="footnote" color={th.c.text2}>
              {t("lab.caveat")}
            </Txt>
          </>
        )}
      </Card>
      {["results", "models"].map((section) => (
        <Button
          key={section}
          kind="secondary"
          title={t("lab." + section)}
          onPress={() => router.navigate({ pathname: "/model/details", params: { section } })}
        />
      ))}
    </>
  );
}
