// https://docs.expo.dev/router/basics/navigation/ — typed routes and navigation to existing tabs.
// https://reactnative.dev/docs/textinput — controlled input with native keyboard actions.
import { ar, en } from "@plasmolens/i18n";
import { Stack, router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, TextInput, View } from "react-native";
import { Disclosure, Glyph } from "@/components/Icons";
import { Button, Card, Row, Screen, SectionTitle, Txt } from "@/components/ui";
import { findTopics, nameFor, screens, topics, type Topic } from "@/lib/copilot";
import { space, useTheme } from "@/lib/theme";

const common: Topic[] = ["analyse", "demo", "live", "settings"];

function go(topic: Topic) {
  if (topic in screens) router.navigate(screens[topic as keyof typeof screens]);
  else router.push({ pathname: "/tool/[tool]", params: { tool: topic } });
}

export default function Copilot() {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const searching = !!query.trim();
  const items = searching ? findTopics(query).slice(0, 5) : all ? topics : common;
  const strings = i18n.language === "ar" ? ar : en;

  return (
    <>
      <Stack.Screen options={{ title: t("copilot.title"), headerBackButtonDisplayMode: "minimal" }} />
      <Screen
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
      >
        <View style={{ gap: space.sm }}>
          <SectionTitle>{t("copilot.prompt")}</SectionTitle>
          <Row
            style={{
              paddingHorizontal: space.md,
              borderRadius: th.radius.field,
              backgroundColor: th.c.card,
              borderWidth: th.hairline,
              borderColor: th.c.rule,
            }}
          >
            <Glyph ios="magnifyingglass" android="search" color={th.c.text2} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              maxLength={180}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              placeholder={t("copilot.placeholder")}
              accessibilityLabel={t("copilot.prompt")}
              placeholderTextColor={th.c.text2}
              style={[
                th.type.body,
                {
                  color: th.c.text,
                  flex: 1,
                  minHeight: th.minTarget,
                  textAlign: i18n.language === "ar" ? "right" : "left",
                },
              ]}
            />
            {!!query && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("copilot.clear")}
                onPress={() => setQuery("")}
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
          <Txt v="footnote" color={th.c.text2}>
            {t("copilot.local")}
          </Txt>
        </View>
        {!items.length ? (
          <Txt accessibilityLiveRegion="polite">{t("copilot.noMatch")}</Txt>
        ) : (
          <>
            <Txt v="headline" accessibilityRole="header">
              {t(searching ? "copilot.results" : all ? "copilot.browse" : "copilot.common")}
            </Txt>
            <Card style={{ paddingVertical: space.xs }}>
              {items.map((topic, i) => {
                const name = nameFor(topic, strings);
                const guide = t("copilot.guide." + topic);
                return (
                  <Pressable
                    key={topic}
                    accessibilityRole="button"
                    accessibilityLabel={t("copilot.open", { name })}
                    accessibilityHint={guide}
                    onPress={() => go(topic)}
                    android_ripple={{ color: th.c.ripple }}
                    style={({ pressed }) => ({
                      paddingVertical: space.md,
                      borderTopWidth: i ? th.hairline : 0,
                      borderColor: th.c.rule,
                      opacity: pressed ? th.opacity.pressed : 1,
                    })}
                  >
                    <Row>
                      <View style={{ flex: 1, gap: space.xs }}>
                        <Txt strong color={th.c.accent}>
                          {name}
                        </Txt>
                        <Txt v="subhead" color={th.c.text2}>
                          {guide}
                        </Txt>
                      </View>
                      <Disclosure color={th.c.accent} />
                    </Row>
                  </Pressable>
                );
              })}
            </Card>
          </>
        )}
        {(!all || searching) && (
          <Button
            kind="secondary"
            title={t("copilot.browse")}
            onPress={() => {
              setQuery("");
              setAll(true);
            }}
          />
        )}
      </Screen>
    </>
  );
}
