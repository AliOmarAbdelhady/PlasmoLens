import { Field } from "@/components/Field";
// https://reactnative.dev/docs/keyboardavoidingview — keep the composer above the iOS keyboard.
// https://reactnative.dev/docs/scrollview — scroll the conversation as new messages arrive.
// https://react.dev/reference/react/useEffect — abort requests when the screen unmounts.
import { ar, en, askGuide, nameFor, type GuideTurn, type Topic } from "@plasmolens/i18n";
import { Stack, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Row, Txt } from "@/components/ui";
import { Disclosure, Glyph } from "@/components/Icons";
import { SITE_URL } from "@/lib/api";
import { screens } from "@/lib/copilot";
import { space, useTheme, isIOS } from "@/lib/theme";

const suggestions: Topic[] = ["analyse", "microscope", "live", "settings"];
function go(topic: Topic) {
  if (topic in screens) router.navigate(screens[topic as keyof typeof screens]);
  else router.push({ pathname: "/tool/[tool]", params: { tool: topic } });
}

function Bubble({ turn }: { turn: GuideTurn }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const user = turn.role === "user";
  return (
    <View
      style={{
        maxWidth: "92%",
        alignSelf: user ? "flex-end" : "flex-start",
        padding: space.md,
        gap: space.sm,
        backgroundColor: user ? th.c.accent : th.c.card,
        borderRadius: th.radius.card,
        borderBottomStartRadius: user ? th.radius.card : th.radius.small,
        borderBottomEndRadius: user ? th.radius.small : th.radius.card,
      }}
    >
      {!user && (
        <Row>
          <Glyph name="message-circle" color={th.c.accent} />
          <Txt v="footnote" strong color={th.c.accent}>
            {t("copilot.title")}
          </Txt>
        </Row>
      )}
      <Txt
        selectable
        accessibilityLiveRegion={user ? "none" : "polite"}
        color={user ? th.c.onAccent : th.c.text}
      >
        {turn.content}
      </Txt>
      {!user &&
        turn.topics?.map((topic) => {
          const name =
            topic === "studio" ? t("directory.title") : nameFor(topic, i18n.language === "ar" ? ar : en);
          return (
            <Pressable
              key={topic}
              accessibilityRole="link"
              accessibilityLabel={t("copilot.open", { name })}
              onPress={() => go(topic)}
              android_ripple={{ color: th.c.ripple }}
              style={({ pressed }) => ({
                minHeight: th.minTarget,
                justifyContent: "center",
                backgroundColor: th.c.tonal,
                paddingHorizontal: space.md,
                borderRadius: th.radius.control,
                opacity: pressed ? th.opacity.pressed : 1,
              })}
            >
              <Row>
                <Txt v="subhead" strong style={{ flex: 1 }} color={th.c.onTonal}>
                  {name}
                </Txt>
                <Disclosure color={th.c.onTonal} />
              </Row>
            </Pressable>
          );
        })}
      {!user && turn.source && (
        <Txt v="caption" color={th.c.text2}>
          {t("chat." + turn.source)}
        </Txt>
      )}
    </View>
  );
}

export default function Copilot() {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const [turns, setTurns] = useState<GuideTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef<AbortController | null>(null);
  const list = useRef<ScrollViewInstance>(null);
  useEffect(() => () => active.current?.abort(), []);

  function stop(reset = false) {
    active.current?.abort();
    active.current = null;
    if (reset) {
      setDraft("");
      setTurns([]);
    } else {
      setDraft(turns.at(-1)?.content ?? "");
      setTurns(turns.slice(0, -1));
    }
    setFailed(false);
    setPending(false);
  }

  async function send(value: string) {
    const content = value.trim();
    if (!content || active.current) return;
    const request = new AbortController();
    active.current = request;
    const next: GuideTurn[] = [...turns, { role: "user", content }];
    setFailed(false);
    setDraft("");
    setTurns(next);
    setPending(true);
    try {
      const reply = await askGuide(SITE_URL, i18n.language, next, request.signal);
      if (!request.signal.aborted) {
        const privateText = reply.source === "local" && reply.content === t("chat.privateText");
        setTurns([...(privateText ? turns : next), reply]);
      }
    } catch {
      if (!request.signal.aborted) {
        setDraft(content);
        setTurns(turns);
        setFailed(true);
      }
    } finally {
      if (!request.signal.aborted) {
        active.current = null;
        setPending(false);
      }
    }
  }
  return (
    <KeyboardAvoidingView
      behavior={isIOS ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: th.c.ground }}
    >
      <Field />
      <Stack.Screen options={{ title: t("copilot.title"), headerBackButtonDisplayMode: "minimal" }} />
      <SafeAreaView edges={["bottom", "left", "right"]} style={{ flex: 1 }}>
        <ScrollView
          ref={list}
          style={{ flex: 1 }}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ padding: space.lg, gap: space.md }}
          onContentSizeChange={() => {
            if (turns.length) list.current?.scrollToEnd({ animated: false });
          }}
        >
          <Bubble turn={{ role: "assistant", content: t("chat.welcome") }} />
          <Txt v="footnote" color={th.c.text2}>
            {t("chat.privacy")}
          </Txt>
          {!turns.length && (
            <>
              <Txt v="headline" accessibilityRole="header">
                {t("copilot.common")}
              </Txt>
              <Row style={{ flexWrap: "wrap" }}>
                {suggestions.map((topic) => {
                  const title = nameFor(topic, i18n.language === "ar" ? ar : en);
                  return (
                    <Button key={topic} kind="secondary" title={title} onPress={() => void send(title)} />
                  );
                })}
              </Row>
            </>
          )}
          {turns.map((turn, i) => (
            <Bubble key={i} turn={turn} />
          ))}
          {pending && (
            <Row>
              <ActivityIndicator color={th.c.accent} />
              <Txt accessibilityLiveRegion="polite">{t("chat.thinking")}</Txt>
            </Row>
          )}
          {failed && (
            <Txt accessibilityRole="alert" color={th.c.danger}>
              {t("chat.error")}
            </Txt>
          )}
        </ScrollView>
        <View
          style={{
            paddingHorizontal: space.md,
            paddingBottom: space.sm,
            borderTopWidth: th.hairline,
            borderColor: th.c.rule,
            backgroundColor: th.c.card,
          }}
        >
          <Row style={{ justifyContent: "space-between" }}>
            <Button kind="plain" title={t("directory.title")} onPress={() => router.push("/directory")} />
            <Button
              kind="plain"
              disabled={!draft && !turns.length}
              title={t("chat.reset")}
              onPress={() => stop(true)}
            />
          </Row>
          <Row>
            <TextInput
              value={draft}
              maxLength={1200}
              onChangeText={setDraft}
              editable={!pending}
              accessibilityLabel={t("chat.placeholder")}
              placeholder={t("chat.placeholder")}
              placeholderTextColor={th.c.text2}
              returnKeyType="send"
              submitBehavior="submit"
              onSubmitEditing={({ nativeEvent }) => void send(nativeEvent.text)}
              style={[
                th.type.body,
                {
                  minHeight: th.minTarget,
                  paddingHorizontal: space.md,
                  borderRadius: th.radius.field,
                  backgroundColor: th.c.ground,
                  color: th.c.text,
                  flex: 1,
                  textAlign: i18n.language === "ar" ? "right" : "left",
                },
              ]}
            />
            {pending ? (
              <Button kind="secondary" title={t("chat.cancel")} onPress={() => stop()} />
            ) : (
              <Button title={t("chat.send")} disabled={!draft.trim()} onPress={() => void send(draft)} />
            )}
          </Row>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
