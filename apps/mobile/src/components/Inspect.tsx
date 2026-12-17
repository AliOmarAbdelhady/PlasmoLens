import { Select } from "@/components/Select";
// Pressable delivers coordinates relative to its target. Keep the image and marker
// non-interactive so the same origin is used throughout the specimen well.
// https://reactnative.dev/docs/pressable and https://reactnative.dev/docs/pressevent
import {
  inspectCellApiV1InspectionsPost,
  type Inspection,
  type InspectCellApiV1InspectionsPostTool as Tool,
} from "@plasmolens/api-client";
import { pct, type HistoryEntry } from "@plasmolens/domain";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { filePart } from "@/lib/api";
import { space, useTheme } from "@/lib/theme";
import { Button, Card, EnText, ProblemMessage, Row, SectionTitle, Txt } from "./ui";

const png = (data: string) => "data:image/png;base64," + data;
type Content = { entry: HistoryEntry; data: Inspection };

export function Inspect({ tool, entry }: { tool: Tool; entry: HistoryEntry }) {
  const { t } = useTranslation();
  const [level, setLevel] = useState(2);
  const [effect, setEffect] = useState(0);
  const { data, error, refetch } = useQuery({
    queryKey: ["inspection", entry.id, tool, level],
    queryFn: async ({ signal }) => {
      const response = await inspectCellApiV1InspectionsPost(
        { file: filePart(entry.image, entry.filename) },
        { tool, level },
        { signal },
      );
      if (response.status !== 200) throw response.data;
      return response.data;
    },
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  });
  const r = entry.result;
  if (error)
    return (
      <>
        <ProblemMessage error={error} />
        <Button title={t("inspect.retry")} onPress={() => void refetch()} />
      </>
    );
  if (!data) return <Button title={t("common.working")} busy disabled />;
  if (
    data.model_sha256 !== r.model_sha256 ||
    data.pipeline_hash !== r.pipeline_hash ||
    Math.abs(data.probability - r.probability_parasitized) > 1e-8
  ) {
    return (
      <Card tone="warn">
        <Txt>{t("inspect.mismatch")}</Txt>
      </Card>
    );
  }
  switch (tool) {
    case "trees":
      return <Trees key={entry.id} data={data} />;
    case "evidence":
      return <Evidence key={entry.id} data={data} entry={entry} />;
    case "stress":
      return (
        <Stress
          data={data}
          entry={entry}
          level={level}
          setLevel={setLevel}
          effect={effect}
          setEffect={setEffect}
        />
      );
    case "audit":
      return <Audit data={data} entry={entry} />;
  }
}

function Tiles({ labels, index, select }: { labels: string[]; index: number; select: (n: number) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.options}>
      {labels.map((label, i) => (
        <Button
          key={i}
          kind={index === i ? "primary" : "secondary"}
          accessibilityState={{ selected: index === i }}
          title={label}
          onPress={() => select(i)}
        />
      ))}
    </ScrollView>
  );
}

function Trees({ data }: Pick<Content, "data">) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const [index, select] = useState(0);
  const [page, setPage] = useState(0);
  const tree = data.trees[index];
  const pages = Math.ceil(tree.path.length / 4);
  const format = (p: number) => pct(p, i18n.language);
  const label = (i: number) => t("inspect.tree", { n: i + 1, p: format(data.trees[i].probability) });
  return (
    <>
      <Card style={styles.stack}>
        <SectionTitle>{t("inspect.mean", { p: format(data.probability) })}</SectionTitle>
        <Txt v="subhead">
          {t("inspect.votes", {
            n: data.trees.filter((x) => x.probability >= 0.5).length,
            total: data.trees.length,
          })}
        </Txt>
        <Select title={t("lab.trees")} values={data.trees.map((_,i)=>i)} current={index} label={label}
          onSelect={i=>{select(i);setPage(0);}}/>
        <FlatList
          horizontal
          contentContainerStyle={styles.options}
          data={Array.from({ length: Math.ceil(data.trees.length / 3) }, (_, col) => col)}
          keyExtractor={String}
          extraData={index}
          renderItem={({ item: col }) => (
            <View style={styles.options}>
              {data.trees.slice(col * 3, col * 3 + 3).map(({ probability }, row) => {
                const i = col * 3 + row;
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="button"
                    accessibilityLabel={label(i)}
                    accessibilityState={{ selected: index === i }}
                    onPress={() => {
                      select(i);
                      setPage(0);
                    }}
                    style={[
                      styles.tile,
                      {
                        minWidth: th.minTarget,
                        minHeight: th.minTarget,
                        borderRadius: th.radius.control,
                        backgroundColor: i === index ? th.c.tonal : th.c.ground,
                        borderColor: i === index ? th.c.accent : th.c.rule,
                      },
                    ]}
                  >
                    <Txt v="caption" strong>
                      {i + 1}
                    </Txt>
                    <Txt v="caption" color={probability >= 0.5 ? th.c.para : th.c.uninf}>
                      {format(probability)}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>
          )}
        />
      </Card>
      <Card style={styles.stack}>
        <SectionTitle>{label(index)}</SectionTitle>
        <Txt v="footnote" color={th.c.text2}>
          {t("inspect.split")}
        </Txt>
        {pages > 1 && (
          <Row style={styles.wrap}>
            <Button kind="plain" title={t("steps.prev")} disabled={!page} onPress={() => setPage(page - 1)} />
            <Txt v="caption">
              {page + 1} / {pages}
            </Txt>
            <Button
              kind="plain"
              title={t("steps.next")}
              disabled={page + 1 === pages}
              onPress={() => setPage(page + 1)}
            />
          </Row>
        )}
        {tree.path.slice(page * 4, page * 4 + 4).map((step, i) => (
          <View key={i} style={[styles.branch, { borderColor: th.c.rule }]}>
            <EnText mono v="caption" color={th.c.accent}>
              {step.feature}
            </EnText>
            <EnText mono v="subhead">
              {Number(step.value.toPrecision(8))} {step.left ? "≤" : ">"} {Number(step.threshold.toPrecision(8))}
            </EnText>
          </View>
        ))}
        <Txt strong>{t("inspect.leaf", { n: tree.leaf_samples })}</Txt>
      </Card>
    </>
  );
}

function Evidence({ entry, data }: Content) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const [layer, setLayer] = useState(0);
  const [index, select] = useState(0);
  const [width, measure] = useState(0);
  const r = entry.result;
  const { width: w, height: h } = r.metrics;
  const spot = data.spots[index];
  const layers = [
    ...(r.overlay_png_base64 ? [{ label: t("inspect.overlay"), image: png(r.overlay_png_base64) }] : []),
    ...(r.steps ?? []).map((s) => ({ label: t(`steps.${s.key}.name`), image: png(s.png_base64) })),
  ];
  if (!layers.length) layers.push({ label: t("result.originalAlt"), image: entry.image });
  return (
    <>
      <Card style={styles.stack}>
        <Tiles labels={layers.map((x) => x.label)} index={layer} select={setLayer} />
        <Pressable
          accessibilityRole="image"
          accessibilityLabel={layers[layer].label}
          onLayout={(e) => measure(e.nativeEvent.layout.width)}
          style={{
            width: "100%",
            maxWidth: (420 * w) / h,
            alignSelf: "center",
            aspectRatio: w / h,
            backgroundColor: th.c.specimen,
            direction: "ltr",
          }}
          onPress={({ nativeEvent: { locationX, locationY } }) => {
            if (!width) return;
            const x = (locationX * w) / width,
              y = (locationY * w) / width;
            let best = Infinity,
              nearest = 0;
            data.spots.forEach((s, i) => {
              const d = Math.hypot(x - s.x - s.width / 2, y - s.y - s.height / 2);
              if (d < best) {
                best = d;
                nearest = i;
              }
            });
            select(nearest);
          }}
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: layers[layer].image }}
              style={{ width: "100%", height: "100%" }}
              resizeMode="contain"
            />
            {spot && (
              <View
                style={{
                  position: "absolute",
                  start: ((spot.x - 1) * width) / w,
                  top: ((spot.y - 1) * width) / w,
                  width: ((spot.width + 2) * width) / w,
                  height: ((spot.height + 2) * width) / w,
                  borderWidth: 2,
                  borderColor: th.c.accent,
                }}
              />
            )}
          </View>
        </Pressable>
        <Txt v="footnote" color={th.c.text2}>
          {t(spot ? "inspect.tap" : "inspect.empty")}
        </Txt>
        {spot && (
          <>
            <Select title={t("lab.evidence")} values={data.spots.map((_,i)=>i)} current={index} label={i=>t("inspect.spot",{n:i+1,total:data.spots.length})} onSelect={select}/>
            <Txt>{t("inspect.size", { area: spot.area, p: pct(spot.fraction, i18n.language, 3) })}</Txt>
            <Txt>{t("inspect.box", { w: spot.width, h: spot.height })}</Txt>
            <Txt>{t("inspect.contrast", { v: spot.contrast.toFixed(2) })}</Txt>
            <Txt>{t("inspect.round", { v: spot.circularity.toFixed(2) })}</Txt>
            {data.spots.length > 1 && (
              <Row style={styles.wrap}>
                <Button
                  kind="secondary"
                  title={t("steps.prev")}
                  disabled={!index}
                  onPress={() => select(index - 1)}
                />
                <Button
                  kind="secondary"
                  title={t("steps.next")}
                  disabled={index + 1 >= data.spots.length}
                  onPress={() => select(index + 1)}
                />
              </Row>
            )}
          </>
        )}
      </Card>
    </>
  );
}

function Stress({
  entry,
  data,
  level,
  setLevel,
  effect,
  setEffect,
}: Content & {
  level: number;
  setLevel: (level: number) => void;
  effect: number;
  setEffect: (index: number) => void;
}) {
  const s = data.simulations[effect];
  const { t, i18n } = useTranslation();
  const th = useTheme();
  return (
    <>
      <Card style={styles.stack}>
        <SectionTitle>{t("inspect.level")}</SectionTitle>
        <Tiles
          labels={["low", "medium", "high"].map((key) => t("inspect." + key))}
          index={level - 1}
          select={(n) => setLevel(n + 1)}
        />
        <Txt v="footnote" color={th.c.text2}>
          {t("inspect.simulation")}
        </Txt>
      </Card>
      {s && (
        <Card style={styles.stack}>
          <Row style={styles.wrap}>
            {data.simulations.map((item, i) => {
              const v = level * (item.kind === "blur" ? 0.75 : item.kind === "noise" ? 4 : 10);
              return (
                <Pressable
                  key={item.kind}
                  accessibilityRole="button"
                  accessibilityState={{ selected: effect === i }}
                  onPress={() => setEffect(i)}
                  style={[
                    styles.effect,
                    {
                      minHeight: th.minTarget,
                      backgroundColor: effect === i ? th.c.tonal : th.c.ground,
                      borderColor: effect === i ? th.c.accent : th.c.rule,
                      borderRadius: th.radius.control,
                    },
                  ]}
                >
                  <Txt v="caption">{t("inspect." + item.kind, { v })}</Txt>
                  <Txt strong color={item.changed ? th.c.warn : th.c.accent}>
                    {pct(item.probability, i18n.language)}
                  </Txt>
                </Pressable>
              );
            })}
          </Row>
          <Row>
            {[data.probability, s.probability].map((p, i) => (
              <View key={i} style={styles.frame}>
                <Txt v="footnote">{t(i ? "inspect.after" : "inspect.before")}</Txt>
                <Image
                  source={{ uri: i ? png(s.preview) : entry.image }}
                  resizeMode="contain"
                  style={{
                    width: "100%",
                    aspectRatio: 1,
                    borderRadius: th.radius.well,
                    backgroundColor: th.c.specimen,
                  }}
                />
                <Txt strong>{pct(p, i18n.language)}</Txt>
                <Txt v="caption">{t((i ? s.spots : entry.result.features.n_spots) === 1 ? "inspect.oneSpot" : "inspect.count", { n: i ? s.spots : entry.result.features.n_spots })}</Txt>
              </View>
            ))}
          </Row>
          <Txt strong color={s.changed ? th.c.warn : th.c.accent}>
            {t(s.changed ? "inspect.changed" : "inspect.same")}
          </Txt>
          {s.warnings.map((code) => (
            <Txt key={code} v="footnote" color={th.c.warn}>
              {t("quality." + code)}
            </Txt>
          ))}
        </Card>
      )}
    </>
  );
}

function Audit({ entry, data }: Content) {
  const { t, i18n } = useTranslation();
  const { audit } = data;
  const r = entry.result;
  if (!audit) return null;
  const warnings = r.quality.filter((q) => q.code !== "out_of_distribution");
  return (
    <>
      <Card style={styles.stack} tone={audit.review ? "warn" : undefined}>
        <SectionTitle>{t(audit.review ? "inspect.review" : "inspect.clear")}</SectionTitle>
        {r.borderline && <Txt strong>{t("result.borderline")}</Txt>}
        <Txt v="subhead">{t("inspect.limits")}</Txt>
      </Card>
      <Card style={styles.stack}>
        <SectionTitle>{t("inspect.quality")}</SectionTitle>
        {warnings.length ? (
          warnings.map((q) => <Txt key={q.code}>{t("quality." + q.code)}</Txt>)
        ) : (
          <Txt>{t("inspect.clearQuality")}</Txt>
        )}
        <SectionTitle>{t("inspect.segmentation")}</SectionTitle>
        <Txt>
          {t("inspect.coverage", { p: pct(r.metrics.cell_fraction, i18n.language), n: r.metrics.n_large_objects })}
        </Txt>
        <SectionTitle>{t("inspect.distribution")}</SectionTitle>
        <Txt>
          {t("inspect.distance", {
            d: audit.distance.toFixed(2),
            limit: audit.limit.toFixed(2),
            n: audit.outliers,
          })}
        </Txt>
        {audit.distance > audit.limit && <Txt>{t("quality.out_of_distribution")}</Txt>}
        <SectionTitle>{t("inspect.agreement")}</SectionTitle>
        <Txt>
          {t(
            !audit.second_opinion
              ? "inspect.unavailable"
              : audit.second_opinion === r.decision
                ? "inspect.agree"
                : "inspect.disagree",
          )}
        </Txt>
        <SectionTitle>{t("inspect.stability")}</SectionTitle>
        <Txt>
          {t("inspect.stable", {
            n: data.simulations.filter((s) => s.changed).length,
            total: data.simulations.length,
          })}
        </Txt>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  options: { gap: space.sm, paddingBottom: space.xs },
  branch: { borderStartWidth: 2, paddingStart: space.md, gap: space.xxs },
  tile: { alignItems: "center", justifyContent: "center", padding: space.xs, borderWidth: 1 },
  frame: { flex: 1, gap: space.xs },
  wrap: { flexWrap: "wrap" },
  effect: { flexBasis: "45%", flexGrow: 1, borderWidth: 1, padding: space.sm },
});
