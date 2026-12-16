// https://docs.expo.dev/router/basics/navigation/ — navigate to tabs, push tool screens.
// https://reactnative.dev/docs/textinput — controlled, bilingual local search.
// https://reactnative.dev/docs/accessibility — announce the active category and each destination.
import { ar, en, findTopics, nameFor, type Topic } from "@plasmolens/i18n";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Disclosure, Glyph } from "@/components/Icons";
import { icons, openTool } from "@/components/Studio";
import { Button, Card, Row, Screen, Txt } from "@/components/ui";
import { screens } from "@/lib/copilot";
import { space, useTheme } from "@/lib/theme";

type Destination = Exclude<Topic, "studio"> | "copilot";
const groups = {
  start: ["copilot", "analyse", "batch", "demo"],
  inspect: ["microscope", "heatmap", "evidence", "trees"],
  experiment: ["replay", "stress", "compare", "discovery"],
  check: ["opinion", "audit", "queue", "passport"],
  learn: ["challenge", "academy", "live", "competition", "booth"],
  more: ["history", "info", "settings"],
} as const satisfies Record<string, readonly Destination[]>;
const glyphs = {
  ...icons,
  copilot: ["questionmark.bubble", "help_outline"],
  analyse: ["viewfinder.circle", "center_focus_strong"],
  batch: ["square.stack", "layers"],
  demo: ["photo.on.rectangle", "photo_library"],
  history: ["clock.arrow.circlepath", "history"],
  info: ["book", "menu_book"],
  settings: ["gearshape", "settings"],
} as const;
function go(item: Destination) {
  if (item === "copilot") router.push("/copilot");
  else if (
    item === "analyse" ||
    item === "batch" ||
    item === "demo" ||
    item === "history" ||
    item === "info" ||
    item === "settings"
  )
    router.navigate(screens[item]);
  else openTool(item);
}
export default function Directory() {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const [query, search] = useState("");
  const [category, select] = useState("all");
  const strings = i18n.language === "ar" ? ar : en;
  const label = (key: string) =>
    t((key === "all" || key === "start" || key === "more" ? "directory." : "lab.") + key);
  const value = query.trim().toLowerCase();
  const matches = new Set(findTopics(value));
  function show(item: Destination) {
    if (!value) return true;
    if (item === "copilot") return [en, ar].some((s) => s.copilot.title.toLowerCase().includes(value));
    return matches.has(item) || [en, ar].some((s) => nameFor(item, s).toLowerCase().includes(value));
  }
  const sections = Object.entries(groups)
    .filter(([key]) => category === "all" || category === key)
    .map(([key, items]) => ({ key, items: items.filter(show) }))
    .filter((section) => section.items.length);
  return (
    <>
      <Stack.Screen options={{ title: t("directory.title"), headerBackButtonDisplayMode: "minimal" }} />
      <Screen
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
      >
        <Row
          style={{ backgroundColor: th.c.card, borderRadius: th.radius.field, paddingHorizontal: space.md }}
        >
          <Glyph ios="magnifyingglass" android="search" color={th.c.text2} />
          <TextInput
            accessibilityLabel={t("directory.guide")}
            placeholder={t("copilot.placeholder")}
            placeholderTextColor={th.c.text2}
            value={query}
            onChangeText={search}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            maxLength={180}
            style={[
              th.type.body,
              {
                color: th.c.text,
                minHeight: th.minTarget,
                flex: 1,
                textAlign: i18n.language === "ar" ? "right" : "left",
              },
            ]}
          />
          {!!query && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("copilot.clear")}
              onPress={() => search("")}
              style={{
                width: th.minTarget,
                height: th.minTarget,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Glyph ios="xmark.circle.fill" android="cancel" color={th.c.text2} />
            </Pressable>
          )}
        </Row>
        <ScrollView
          horizontal
          accessibilityLabel={t("directory.filter")}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: space.sm }}
        >
          {["all", ...Object.keys(groups)].map((key) => (
            <Button
              key={key}
              title={label(key)}
              onPress={() => select(key)}
              accessibilityState={{ selected: key === category }}
              kind={key === category ? "primary" : "secondary"}
            />
          ))}
        </ScrollView>
        {!sections.length && (
          <>
            <Txt accessibilityLiveRegion="polite">{t("copilot.noMatch")}</Txt>
            <Button
              title={t("copilot.browse")}
              onPress={() => {
                select("all");
                search("");
              }}
            />
          </>
        )}
        {sections.map(({ key, items }) => (
          <View key={key} style={{ gap: space.sm }}>
            <Txt accessibilityRole="header" v="headline">
              {label(key)} · {items.length}
            </Txt>
            <Card style={{ paddingVertical: space.xs }}>
              {items.map((item, i) => {
                const title = item === "copilot" ? strings.copilot.title : nameFor(item, strings);
                const hint =
                  item === "copilot"
                    ? t("directory.guide")
                    : item in icons
                      ? t("lab." + item + "Hint")
                      : t("copilot.guide." + item);
                const [ios, android] = glyphs[item];
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="link"
                    accessibilityLabel={title}
                    accessibilityHint={hint}
                    onPress={() => go(item)}
                    android_ripple={{ color: th.c.ripple }}
                    style={({ pressed }) => ({
                      minHeight: th.minTarget,
                      paddingVertical: space.sm,
                      borderTopWidth: i ? th.hairline : 0,
                      borderColor: th.c.rule,
                      opacity: pressed ? th.opacity.pressed : 1,
                    })}
                  >
                    <Row style={{ gap: space.md }}>
                      <View
                        style={{
                          height: 36,
                          width: 36,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: th.c.tonal,
                          borderRadius: th.radius.thumb,
                        }}
                      >
                        <Glyph ios={ios} android={android} color={th.c.onTonal} />
                      </View>
                      <View style={{ flex: 1, gap: space.xxs }}>
                        <Txt v="subhead" strong>
                          {title}
                        </Txt>
                        <Txt v="footnote" color={th.c.text2} numberOfLines={2}>
                          {hint}
                        </Txt>
                      </View>
                      <Disclosure color={th.c.text2} />
                    </Row>
                  </Pressable>
                );
              })}
            </Card>
          </View>
        ))}
      </Screen>
    </>
  );
}
