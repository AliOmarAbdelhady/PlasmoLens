import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  I18nManager,
  Pressable,
  Switch,
  View,
  useWindowDimensions,
} from "react-native";
import { Glyph } from "@/components/Icons";
import { Button, Card, Disclaimer, EnText, Screen, SectionTitle, Txt } from "@/components/ui";
import { SITE_URL } from "@/lib/api";
import { setLanguage, type Lang } from "@/lib/i18n";
import { useTheme, space } from "@/lib/theme";
import { makeTheme } from "@/lib/theme";
import { readMode, setMode, type Mode } from "@/lib/appearance";
import { tips } from "@/lib/tips";

const LANGS: { code: Lang; name: string }[] = [
  { code: "en", name: "English" },
  { code: "ar", name: "العربية" },
];

export default function Settings() {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  // Development builds only: plasmolens:///settings?lang=ar switches language (scripted screenshots).
  // ?tips=reset shows every screen's tips again.
  const { lang, tips: tipsParam } = useLocalSearchParams<{ lang?: string; tips?: string }>();
  const [replayed, setReplayed] = useState(false);
  useEffect(() => {
    if (__DEV__ && (lang === "en" || lang === "ar") && lang !== i18n.language) void setLanguage(lang);
  }, [lang, i18n.language]);
  useEffect(() => {
    if (__DEV__ && tipsParam === "reset") tips.reset();
  }, [tipsParam]);
  const [mode, update] = useState(readMode);
  const [saved, setSaved] = useState(true);
  const panel = useRef<React.ComponentRef<typeof View>>(null);
  const toggle = useRef<React.ComponentRef<typeof View>>(null);
  const [panelWidth, setWidth] = useState(0);
  const [wave, show] = useState<{ x: number; y: number; color: string } | null>(null);
  const [progress] = useState(() => new Animated.Value(0));
  const { width, height } = useWindowDimensions();
  const radius = Math.hypot(width, height);
  const dark = th.scheme === "dark";
  const busy = useRef(false);
  useEffect(
    () => () => {
      progress.stopAnimation();
    },
    [progress],
  );
  // https://reactnative.dev/docs/animations — scale and fade on the native driver.
  async function change(next: Mode) {
    if (busy.current) return;
    busy.current = true;
    function apply() {
      setSaved(setMode(next));
      update(next);
      busy.current = false;
    }
    if (next === "auto" || (await AccessibilityInfo.isReduceMotionEnabled().catch(() => true))) return apply();
    const root = panel.current,
      target = toggle.current;
    if (!root || !target) return apply();
    target.measureLayout(
      root,
      (x, y, w, h) => {
        progress.setValue(0);
        show({ x: x + w / 2, y: y + h / 2, color: makeTheme(next).c.ground });
        Animated.timing(progress, {
          toValue: 1,
          duration: 330,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (!finished) return;
          apply();
          busy.current = true;
          Animated.timing(progress, { toValue: 2, duration: 180, useNativeDriver: true }).start(() => {
            busy.current = false;
            show(null);
          });
        });
      },
      apply,
    );
  }
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      ref={panel}
      collapsable={false}
      style={{ flex: 1, overflow: "hidden" }}
    >
      <Screen>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: th.minTarget }}>
            <Glyph
              ios={dark ? "moon.stars.fill" : "sun.max.fill"}
              android={dark ? "dark_mode" : "light_mode"}
              color={th.c.accent}
            />
            <Txt v="headline" style={{ flex: 1 }}>
              {t("mobile.dark")}
            </Txt>
            <View ref={toggle} collapsable={false}>
              <Switch
                accessibilityLabel={t("mobile.dark")}
                value={dark}
                trackColor={{ true: th.c.accent }}
                onValueChange={(on) => void change(on ? "dark" : "light")}
              />
            </View>
          </View>
          {mode === "auto" ? (
            <Txt v="footnote" color={th.c.text2}>
              {t("mobile.appearanceNote")}
            </Txt>
          ) : (
            <Button kind="secondary" title={t("mobile.system")} onPress={() => void change("auto")} />
          )}
          {!saved && <Txt color={th.c.warn}>{t("mobile.unsaved")}</Txt>}
        </Card>
        <Card style={{ paddingVertical: space.md }}>
          <SectionTitle>{t("mobile.language")}</SectionTitle>
          <View accessibilityRole="radiogroup">
            {LANGS.map((l, i) => {
              const on = i18n.language === l.code;
              return (
                <Pressable
                  key={l.code}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLanguage={l.code}
                  onPress={() => {
                    if (!on) void setLanguage(l.code);
                  }}
                  android_ripple={{ color: th.c.ripple }}
                  style={{
                    minHeight: th.minTarget,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderTopWidth: i ? th.hairline : 0,
                    borderColor: th.c.rule,
                  }}
                >
                  <Txt v="body">{l.name}</Txt>
                  {on && <Glyph ios="checkmark" android="check" size={18} color={th.c.accent} />}
                </Pressable>
              );
            })}
          </View>
          <Txt v="footnote" color={th.c.text2} style={{ paddingBottom: space.md }}>
            {t("mobile.languageNote")}
          </Txt>
        </Card>
        <Card style={{ gap: space.sm }}>
          <Button
            kind="secondary"
            title={t("tips.replay")}
            onPress={() => {
              tips.reset();
              setReplayed(true);
              AccessibilityInfo.announceForAccessibility(t("tips.replayDone"));
            }}
          />
          {replayed && (
            <Txt v="footnote" color={th.c.text2} accessibilityLiveRegion="polite">
              {t("tips.replayDone")}
            </Txt>
          )}
        </Card>
        <Button title={t("lab.competition")} onPress={()=>router.replace("/tool/competition")}/>
        <Card>
          <SectionTitle>{t("mobile.server")}</SectionTitle>
          <EnText v="footnote" color={th.c.text2}>
            {SITE_URL}
          </EnText>
        </Card>
        <Disclaimer />
      </Screen>
      {wave && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: wave.y - radius,
            start: (I18nManager.isRTL ? (panelWidth || width) - wave.x : wave.x) - radius,
            width: radius * 2,
            height: radius * 2,
            borderRadius: radius,
            backgroundColor: wave.color,
            transform: [{ scale: progress.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 1] }) }],
            opacity: progress.interpolate({ inputRange: [0, 1, 2], outputRange: [1, 1, 0] }),
          }}
        />
      )}
    </View>
  );
}
