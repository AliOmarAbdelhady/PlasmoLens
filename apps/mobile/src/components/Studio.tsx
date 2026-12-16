// https://docs.expo.dev/router/basics/navigation/ — pass IDs, keep photos in local storage.
// https://reactnative.dev/docs/accessibility — expose selected state and native roles.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { I18nManager, Image, Pressable, View, useWindowDimensions } from "react-native";
import { Disclosure, Glyph } from "./Icons";
import { Card, Row, Txt } from "./ui";
import { space, useTheme } from "@/lib/theme";
import type { HistoryRow } from "@/lib/history";

const groups = {
  inspect: ["microscope","heatmap","evidence","trees"],
  experiment: ["replay","stress","compare","discovery"],
  check: ["opinion", "audit", "queue", "passport"],
  learn: ["challenge", "academy", "live", "competition", "booth"],
} as const;
export const icons = {
  booth:["qrcode","qr_code"],
  microscope:["magnifyingglass.circle","biotech"],
  heatmap:["square.grid.3x3.fill","grid_on"],
  replay:["play.rectangle","movie"],
  competition:["rectangle.on.rectangle","present_to_all"],
  trees: ["point.3.connected.trianglepath.dotted", "account_tree"],
  evidence: ["viewfinder.circle", "center_focus_strong"],
  compare: ["rectangle.split.2x1", "compare"],
  stress: ["slider.horizontal.3", "tune"],
  opinion: ["bubble.left.and.bubble.right", "forum"],
  audit: ["checkmark.shield", "verified_user"],
  queue: ["checklist", "checklist"],
  passport: ["doc.text.magnifyingglass", "fact_check"],
  challenge: ["person.2", "group"],
  academy: ["graduationcap", "school"],
  live: ["trophy", "emoji_events"],
  discovery: ["chart.bar", "bar_chart"],
} as const;
export type Tool = keyof typeof icons;
export function openTool(tool: Tool, id?: string) {
  router.push({ pathname: "/tool/[tool]", params: id ? { tool, id } : { tool } });
}

export function Tabs({
  items,
  value,
  select,
}: {
  items: readonly string[];
  value: string;
  select: (key: string) => void;
}) {
  const th = useTheme();
  const { t } = useTranslation();
  const { fontScale, width } = useWindowDimensions();
  const [barWidth, measure] = useState(0);
  const sliding = items.length <= 3 && fontScale <= 1.2 && width >= 355;
  const index = Math.max(0, items.indexOf(value));
  const selected = useSharedValue(index);
  // https://docs.swmansion.com/react-native-reanimated/docs/animations/withSpring/
  // The default ReduceMotion.System respects the device setting.
  useEffect(() => {
    selected.value = withSpring(index, th.spring);
  }, [index, selected, th.spring]);
  const cellWidth = (barWidth - 2 * space.xs) / items.length;
  const sign = I18nManager.isRTL ? -1 : 1;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: sign * cellWidth * selected.value }] }));
  return (
    <View
      accessibilityRole="tablist"
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
      style={{
        flexDirection: "row",
        flexWrap: sliding ? "nowrap" : "wrap",
        backgroundColor: th.c.track,
        borderRadius: sliding ? th.radius.capsule : th.radius.control,
        padding: space.xs,
      }}
    >
      {sliding && barWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              start: space.xs,
              top: space.xs,
              bottom: space.xs,
              width: cellWidth,
              backgroundColor: th.c.card,
              borderRadius: th.radius.capsule,
              borderWidth: th.hairline,
              borderColor: th.c.rule,
              boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 5, color: th.c.ripple }],
            },
            slide,
          ]}
        />
      )}
      {items.map((k) => (
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: value === k }}
          key={k}
          onPress={() => select(k)}
          style={{
            flexGrow: 1,
            flexBasis: sliding ? 0 : "auto",
            minHeight: th.minTarget,
            justifyContent: "center",
            paddingHorizontal: space.sm,
            borderRadius: th.radius.control,
            backgroundColor: !sliding && value === k ? th.c.card : "transparent",
          }}
        >
          <Txt v="subhead" strong color={value === k ? th.c.accent : th.c.text2} style={{ textAlign: "center" }}>
            {t("lab." + k)}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

export function CellRow({ row, onPress }: { row: HistoryRow; onPress: () => void }) {
  const th = useTheme();
  const { t } = useTranslation();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingVertical: space.sm }}>
      <Row>
        <Image
          source={{ uri: row.image }}
          resizeMode="contain"
          style={{ height: 48, width: 48, borderRadius: th.radius.thumb, backgroundColor: th.c.specimen }}
        />
        <View style={{ flex: 1 }}>
          <Txt numberOfLines={1} v="subhead" strong>
            {row.filename}
          </Txt>
          <Txt v="footnote" color={th.c.text2}>
            {t("decision." + row.decision)} · {new Date(row.createdAt).toLocaleDateString()}
          </Txt>
        </View>
        <Disclosure color={th.c.accent} />
      </Row>
    </Pressable>
  );
}

export function ToolList({ id }: { id?: string }) {
  const { t } = useTranslation();
  const th = useTheme();
  const [section, select] = useState("inspect");
  const items = groups[section as keyof typeof groups];
  return (
    <>
      <Tabs items={id ? ["inspect", "experiment", "check"] : Object.keys(groups)} value={section} select={select} />
      <Card style={{ paddingVertical: space.xs }}>
        {items
          .filter((k) => !id || (k !== "queue" && k!=="discovery"))
          .map((k, i) => {
            const [ios, android] = icons[k];
            return (
              <Pressable
                key={k}
                onPress={() => openTool(k, id)}
                accessibilityRole="button"
                android_ripple={{ color: th.c.ripple }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.md,
                  paddingVertical: space.lg,
                  borderTopWidth: i ? th.hairline : 0,
                  borderColor: th.c.rule,
                  opacity: pressed ? th.opacity.pressed : 1,
                })}
              >
                <View
                  style={{
                    height: 44,
                    width: 44,
                    borderRadius: th.radius.well,
                    backgroundColor: th.c.tonal,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Glyph ios={ios} android={android} color={th.c.onTonal} size={23} />
                </View>
                <View style={{ flex: 1, gap: space.xs }}>
                  <Txt v="headline">{t("lab." + k)}</Txt>
                  <Txt v="footnote" color={th.c.text2}>
                    {t("lab." + k + "Hint")}
                  </Txt>
                </View>
                <Disclosure color={th.c.text2} />
              </Pressable>
            );
          })}
      </Card>
    </>
  );
}
