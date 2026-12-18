import { Tabs } from "@/components/Studio";
import { router, useLocalSearchParams } from "expo-router";
import { getModelInfo } from "@plasmolens/api-client";
import { num, pct, STEP_KEYS, versionParams } from "@plasmolens/domain";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, TextInput, View } from "react-native";
import { Button, Card, Disclaimer, EnText, ProblemMessage, Row, Screen, SectionTitle, Txt } from "@/components/ui";
import { useTheme, space } from "@/lib/theme";

export default function Model() {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const { section } = useLocalSearchParams<{ section: string }>();
  const pages = ["methods", "results", "models", "families", "features", "limits"];
  const page = pages.includes(section) ? section : "methods";
  const [limit, setLimit] = useState(5);
  const l = i18n.language;
  const q = useQuery({ queryKey: ["model"], queryFn: getModelInfo });
  const [filter, setFilter] = useState("");
  const d = q.data;
  const features = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (d?.features ?? []).filter((x) => !f || `${x.name} ${x.meaning} ${x.why}`.toLowerCase().includes(f));
  }, [d, filter]);
  return (
    <Screen keyboardDismissMode="on-drag">
      <Tabs items={pages} value={page} select={(key) => router.setParams({ section: key })} />
      {page === "methods" && (
        <Card>
          <SectionTitle>{t("model.pipelineTitle")}</SectionTitle>
          <Txt v="subhead" color={th.c.text2}>
            {t("model.pipelineIntro")}
          </Txt>
          <View style={{ gap: space.md, marginTop: space.md }}>
            {STEP_KEYS.map((k, i) => (
              <Row key={k} style={{ alignItems: "flex-start", gap: space.md }}>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: th.radius.capsule,
                    backgroundColor: th.c.tonal,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Txt v="footnote" color={th.c.onTonal} strong>
                    {i + 1}
                  </Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt v="headline">{t(`steps.${k}.name`)}</Txt>
                  <Txt v="subhead" color={th.c.text2}>
                    {t(`steps.${k}.what`)}
                  </Txt>
                </View>
              </Row>
            ))}
          </View>
          <Txt v="subhead" style={{ marginTop: space.md }}>
            {t("model.thenFeatures")}
          </Txt>
        </Card>
      )}
      {q.isPending && <ActivityIndicator accessibilityLabel={t("common.loading")} />}
      {q.isError && <ProblemMessage error={q.error} />}
      {d && (
        <>
          {page === "results" && (
            <Card>
              <SectionTitle>{t("model.resultsTitle")}</SectionTitle>
              <Txt v="body">
                {t("model.resultsSentence", {
                  n: num(d.test.n_test, l),
                  patients: num(d.test.n_test_patients, l),
                  acc: pct(d.test.accuracy, l, 1),
                  lo: pct(d.test.accuracy_95ci_patient_bootstrap[0], l, 1),
                  hi: pct(d.test.accuracy_95ci_patient_bootstrap[1], l, 1),
                })}
              </Txt>
              <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: space.md, rowGap: space.md }}>
                {(
                  [
                    ["sensitivity", d.test.sensitivity],
                    ["specificity", d.test.specificity],
                    ["precision", d.test.precision],
                    ["cv", d.test.cv_accuracy_train],
                  ] as const
                ).map(([k, v]) => (
                  <View key={k} style={{ width: "50%" }}>
                    <Txt v="footnote" color={th.c.text2}>
                      {t(`model.metric.${k}`)}
                    </Txt>
                    <Txt v="title2">{pct(v, l, 1)}</Txt>
                  </View>
                ))}
              </View>
              <Txt v="footnote" color={th.c.text2} style={{ marginTop: space.lg }}>
                {t("model.cmCaption")}
              </Txt>
              <View
                accessible
                accessibilityLabel={`${t("model.cmCaption")}: ${t("model.cm.trueP")} ${t("model.cm.predP")} ${d.test.confusion_matrix.tp}, ${t("model.cm.predU")} ${d.test.confusion_matrix.fn}; ${t("model.cm.trueU")} ${t("model.cm.predP")} ${d.test.confusion_matrix.fp}, ${t("model.cm.predU")} ${d.test.confusion_matrix.tn}`}
                style={{ marginTop: space.sm, gap: space.xs }}
              >
                <Row>
                  <View style={{ flex: 1.1 }} />
                  <Txt v="caption" color={th.c.text2} style={{ flex: 1, textAlign: "center" }}>
                    {t("model.cm.predP")}
                  </Txt>
                  <Txt v="caption" color={th.c.text2} style={{ flex: 1, textAlign: "center" }}>
                    {t("model.cm.predU")}
                  </Txt>
                </Row>
                {(
                  [
                    ["trueP", d.test.confusion_matrix.tp, d.test.confusion_matrix.fn, 0],
                    ["trueU", d.test.confusion_matrix.fp, d.test.confusion_matrix.tn, 1],
                  ] as const
                ).map(([k, a, b, diag]) => (
                  <Row key={k}>
                    <Txt v="caption" color={th.c.text2} strong style={{ flex: 1.1 }}>
                      {t(`model.cm.${k}`)}
                    </Txt>
                    <Txt
                      v="headline"
                      style={{
                        flex: 1,
                        textAlign: "center",
                        paddingVertical: space.sm,
                        borderRadius: th.radius.small,
                        backgroundColor: diag === 0 ? th.c.paraContainer : "transparent",
                        overflow: "hidden",
                      }}
                    >
                      {num(a, l)}
                    </Txt>
                    <Txt
                      v="headline"
                      style={{
                        flex: 1,
                        textAlign: "center",
                        paddingVertical: space.sm,
                        borderRadius: th.radius.small,
                        backgroundColor: diag === 1 ? th.c.uninfContainer : "transparent",
                        overflow: "hidden",
                      }}
                    >
                      {num(b, l)}
                    </Txt>
                  </Row>
                ))}
              </View>
              <Txt v="subhead" color={th.c.text2} style={{ marginTop: space.md }}>
                {t("model.failures", { n: num(d.test.n_misclassified, l) })}
              </Txt>
              <Button title={t("failures.see")} onPress={() => router.push("/model/failures")} style={{ marginTop: space.md }} />
            </Card>
          )}
          {page === "models" && (
            <Card>
              <SectionTitle>{t("model.compareTitle")}</SectionTitle>
              <Txt v="subhead" color={th.c.text2}>
                {t("model.compareIntro", { p: num(d.model.best_other.p_value, l, 2) })}
              </Txt>
              {d.comparison.map((c, i) => (
                <Row
                  key={c.model}
                  style={{
                    justifyContent: "space-between",
                    paddingVertical: space.sm,
                    borderTopWidth: i ? th.hairline : 0,
                    borderColor: th.c.rule,
                  }}
                >
                  <Row style={{ flex: 1, gap: space.sm }}>
                    <EnText v="subhead" strong={c.model === d.model.model} style={{ flexShrink: 1 }}>
                      {c.model}
                    </EnText>
                    {c.model === d.model.model && (
                      <Txt v="caption" color={th.c.accent}>
                        {t("model.chosen")}
                      </Txt>
                    )}
                  </Row>
                  <Txt v="subhead">
                    {pct(c.cv_accuracy, l, 1)}{" "}
                    <Txt v="footnote" color={th.c.text2}>
                      ± {pct(c.cv_std, l, 1)}
                    </Txt>
                  </Txt>
                </Row>
              ))}
            </Card>
          )}
          {page === "families" && (
            <Card>
              <SectionTitle>{t("model.familiesTitle")}</SectionTitle>
              <Txt v="subhead" color={th.c.text2}>
                {t("model.familiesIntro")}
              </Txt>
              <View style={{ gap: space.md, marginTop: space.md }}>
                {d.family_importance.map((f) => (
                  <View key={f.family} accessible accessibilityLabel={`${f.family}: ${pct(f.importance, l, 2)}`}>
                    <Row style={{ justifyContent: "space-between" }}>
                      <EnText v="footnote" style={{ flexShrink: 1 }}>
                        {f.family}
                      </EnText>
                      <Txt v="footnote" color={th.c.text2}>
                        {pct(f.importance, l, 2)}
                      </Txt>
                    </Row>
                    <View
                      style={{
                        height: 6,
                        borderRadius: th.radius.capsule,
                        backgroundColor: th.c.track,
                        marginTop: space.xs,
                      }}
                    >
                      <View
                        style={{
                          height: 6,
                          borderRadius: th.radius.capsule,
                          backgroundColor: th.c.accent,
                          width: `${(f.importance / d.family_importance[0].importance) * 100}%`,
                        }}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </Card>
          )}
          {page === "features" && (
            <Card>
              <SectionTitle>{t("model.featuresTitle", { n: d.features.length })}</SectionTitle>
              <TextInput
                value={filter}
                onChangeText={(v) => {
                  setFilter(v);
                  setLimit(5);
                }}
                placeholder={t("model.filterPlaceholder")}
                placeholderTextColor={th.c.text2}
                accessibilityLabel={t("model.filter")}
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
                style={[
                  th.type.body,
                  {
                    minHeight: th.minTarget,
                    borderRadius: th.radius.field,
                    backgroundColor: th.c.ground,
                    color: th.c.text,
                    paddingHorizontal: space.md,
                    marginTop: space.sm,
                    writingDirection: "ltr",
                  },
                ]}
              />
              {features.slice(limit - 5, limit).map((f) => (
                <View
                  key={f.name}
                  style={{ paddingVertical: space.sm, borderBottomWidth: th.hairline, borderColor: th.c.rule }}
                >
                  <EnText v="footnote" strong mono>
                    {f.name}
                  </EnText>
                  <EnText v="subhead">{f.meaning}</EnText>
                  <EnText v="footnote" color={th.c.text2}>
                    {f.why}
                  </EnText>
                </View>
              ))}
              <Row>
                <Button
                  kind="plain"
                  disabled={limit <= 5}
                  title={t("lab.prev")}
                  onPress={() => setLimit(limit - 5)}
                />
                <Button
                  kind="plain"
                  disabled={limit >= features.length}
                  title={t("lab.next")}
                  onPress={() => setLimit(limit + 5)}
                />
              </Row>
            </Card>
          )}
          {page === "limits" && (
            <Card>
              <SectionTitle>{t("model.limitsTitle")}</SectionTitle>
              {d.limitations.map((x) => (
                <EnText key={x} v="subhead" style={{ marginTop: space.sm }}>
                  • {x}
                </EnText>
              ))}
              <Txt v="caption" color={th.c.text2} style={{ marginTop: space.md }}>
                {t(
                  "model.versionLine",
                  versionParams({
                    model: d.model.sha256.slice(0, 12),
                    pipeline: d.pipeline.hash,
                    features: d.model.features_config_hash,
                    sklearn: d.model.versions.sklearn,
                  }),
                )}
              </Txt>
            </Card>
          )}
        </>
      )}
      <Disclaimer />
    </Screen>
  );
}
