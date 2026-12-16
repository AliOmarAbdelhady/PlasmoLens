/**
 * https://reactnative.dev/docs/network — fetch errors must reach the user.
 * https://react.dev/reference/react/useEffect — use a request cache to avoid stale responses.
 */
import { comparisonApiV1ComparisonPost, type Comparison, type Match } from "@plasmolens/api-client";
import { BORDERLINE, isolateLtr, num, pct, type HistoryEntry } from "@plasmolens/domain";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Image, View } from "react-native";
import { filePart } from "@/lib/api";
import { space, useTheme } from "@/lib/theme";
import { ProbabilityBar } from "./Result";
import { Button, Card, Row, SectionTitle, Txt } from "./ui";

function Opinions({ result }: { result: Comparison }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const svm = result.svm_probability;
  if (svm == null) return <Txt>{t("compare.unavailable")}</Txt>;
  const scores = [
    { name: "rf", value: result.probability_parasitized, decision: result.decision },
    { name: "svm", value: svm, decision: svm >= 0.5 ? "Parasitized" : "Uninfected" },
  ];
  const agree = scores[0].decision === scores[1].decision;
  const close = scores.some(({ value }) => Math.abs(value - 0.5) < BORDERLINE);
  return (
    <>
      <Card tone={!agree || close ? "warn" : undefined}>
        <SectionTitle>{t(agree ? "compare.agree" : "compare.disagree")}</SectionTitle>
        {close && <Txt v="subhead">{t("compare.close")}</Txt>}
      </Card>
      {scores.map(({ name, value, decision }) => (
        <Card key={name}>
          <Txt v="subhead" color={th.c.text2}>
            {t(`compare.${name}`)}
          </Txt>
          <Txt v="title2" color={decision === "Parasitized" ? th.c.para : th.c.uninf}>
            {t(`decision.${decision}`)}
          </Txt>
          <ProbabilityBar
            p={value}
            threshold={0.5}
            decision={decision}
            borderline={Math.abs(value - 0.5) < BORDERLINE}
          />
          <Txt v="subhead" style={{ marginTop: space.md }}>
            {t("compare.score", { p: pct(value, i18n.language, 1) })}
          </Txt>
        </Card>
      ))}
      <Txt v="footnote" color={th.c.text2}>
        {t("compare.method")}
      </Txt>
    </>
  );
}

function Opposite({ match, image, decision }: { match: Match; image: string; decision: string }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const lang = i18n.language;
  return (
    <>
      <Card style={{ gap: space.md }}>
        <SectionTitle>{t("compare.match")}</SectionTitle>
        <Row style={{ alignItems: "flex-start" }}>
          {[
            { uri: image, name: "selected", label: decision },
            {
              uri: `data:image/jpeg;base64,${match.thumbnail_jpeg_base64}`,
              name: "reference",
              label: match.label,
            },
          ].map(({ uri, name, label }) => (
            <View key={name} style={{ flex: 1, gap: space.xs }}>
              <Image
                source={{ uri }}
                resizeMode="contain"
                accessibilityLabel={t(`compare.${name}`)}
                style={{
                  width: "100%",
                  aspectRatio: 1,
                  backgroundColor: th.c.specimen,
                  borderRadius: th.radius.well,
                }}
              />
              <Txt v="caption" color={th.c.text2}>
                {t(`compare.${name}`)}
              </Txt>
              <Txt v="headline" color={label === "Parasitized" ? th.c.para : th.c.uninf}>
                {t(`decision.${label}`)}
              </Txt>
            </View>
          ))}
        </Row>
        <Txt strong>{t("compare.similarity", { p: pct(match.proximity, lang, 1) })}</Txt>
        <Txt v="footnote" color={th.c.text2}>
          {t("compare.methodMatch")}
        </Txt>
      </Card>
      <Card style={{ gap: space.md }}>
        <Row>
          {["selected", "reference", "delta"].map((key) => (
            <Txt key={key} style={{ flex: 1 }} v="caption" color={th.c.text2}>
              {t(`compare.${key}`)}
            </Txt>
          ))}
        </Row>
        {Object.entries(match.measurements).map(([key, reference]) => {
          const difference = match.differences[key];
          const ratio = key === "spot_area_ratio" || key === "edge_density";
          const format = (value: number) =>
            ratio ? pct(value, lang, 2) : num(value, lang, key === "glcm_contrast" ? 3 : 0);
          const delta = ratio ? num(difference * 100, lang, 2) : format(difference);
          return (
            <View
              key={key}
              style={{ gap: space.xs, borderTopWidth: th.hairline, borderColor: th.c.rule, paddingTop: space.sm }}
            >
              <Txt v="subhead" strong>
                {t(`compare.${key}`)}
              </Txt>
              <Row>
                <Txt v="footnote" style={{ flex: 1 }}>
                  {format(reference - difference)}
                </Txt>
                <Txt v="footnote" style={{ flex: 1 }}>
                  {format(reference)}
                </Txt>
                <Txt v="footnote" style={{ flex: 1 }} color={th.c.accent} strong>
                  {isolateLtr((difference > 0 ? "+" : "") + delta)}
                </Txt>
              </Row>
            </View>
          );
        })}
        <Txt v="footnote" color={th.c.text2}>
          {t("compare.note")}
        </Txt>
      </Card>
    </>
  );
}

export function Compare({ tool, entry }: { tool: "opinion" | "compare"; entry: HistoryEntry }) {
  const { t } = useTranslation();
  const th = useTheme();
  const query = useQuery({
    queryKey: ["comparison", tool, entry.id],
    queryFn: async ({ signal }) => {
      const response = await comparisonApiV1ComparisonPost(
        { file: filePart(entry.image, entry.filename) },
        { tool },
        { signal },
      );
      if (response.status !== 200) throw new Error(response.data.code);
      return response.data;
    },
    retry: false,
    gcTime: 0,
  });
  if (query.isError || query.isPaused)
    return (
      <Card tone="warn" style={{ gap: space.md }}>
        <Txt accessibilityRole="alert">{t("compare.unavailable")}</Txt>
        <Button title={t("compare.retry")} onPress={() => void query.refetch()} />
      </Card>
    );
  if (!query.data)
    return (
      <Row>
        <ActivityIndicator color={th.c.accent} />
        <Txt>{t("compare.loading")}</Txt>
      </Row>
    );
  return (
    <>
      {!query.data.reliable && (
        <Card tone="warn">
          <Txt>{t("compare.caution")}</Txt>
        </Card>
      )}
      {tool === "opinion" ? (
        <Opinions result={query.data} />
      ) : (
        query.data.match && (
          <Opposite match={query.data.match} image={entry.image} decision={query.data.decision} />
        )
      )}
    </>
  );
}
