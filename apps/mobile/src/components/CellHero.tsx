// Decorative only. No patient or demo image is passed into this component.
// https://reactnative.dev/docs/view-style-props
// https://docs.swmansion.com/react-native-reanimated/docs/animations/withRepeat/
import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated, {
  FadeInDown,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { glass, space, useTheme } from "@/lib/theme";
import { Glyph } from "./Icons";
import { Button, Txt } from "./ui";

export function CellHero({ busy, pick }: { busy: boolean; pick: () => void }) {
  const { t } = useTranslation();
  const th = useTheme();
  const phase = useSharedValue(0);
  const reduced = useReducedMotion();
  useFocusEffect(
    useCallback(() => {
      if (reduced) return;
      phase.set(0);
      phase.set(withRepeat(withTiming(1, { duration: 2800 }), -1, true));
      return () => cancelAnimation(phase);
    }, [phase, reduced]),
  );
  const drift = useAnimatedStyle(() => ({
    transform: [
      { translateY: phase.value * 9 },
      { rotate: phase.value * 12 - 26 + "deg" },
    ],
  }));
  const wave = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + phase.value * 0.09 }],
  }));
  const circle = th.radius.capsule;
  return (
    <Animated.View
      entering={FadeInDown.duration(310)}
      style={{
        overflow: "hidden",
        backgroundColor: glass.ink,
        backgroundImage: glass.hero,
        borderRadius: th.radius.card,
        borderWidth: 1,
        borderColor: glass.edge,
        padding: space.xl,
        gap: space.md,
        boxShadow: glass.dockShadow,
      }}
    >
      <View
        style={{ alignItems: "center", justifyContent: "center", height: 174 }}
        pointerEvents="none"
        accessible={false}
      >
        <View
          style={{
            position: "absolute",
            width: 150,
            height: 100,
            borderRadius: circle,
            backgroundColor: glass.glow + "35",
            filter: [{ blur: 24 }],
          }}
        />
        <Animated.View
          style={[
            {
              position: "absolute",
              alignItems: "center",
              justifyContent: "center",
            },
            wave,
          ]}
        >
          {[126, 151, 178].map((size) => (
            <View
              key={size}
              style={{
                width: size,
                height: size,
                position: "absolute",
                borderRadius: circle,
                borderWidth: 1,
                borderColor: glass.edge,
              }}
            />
          ))}
          <View
            style={{
              position: "absolute",
              height: 8,
              width: 8,
              borderRadius: circle,
              backgroundColor: glass.glow,
              top: -46,
              start: 58,
            }}
          />
        </Animated.View>
        <Animated.View
          style={[
            { position: "absolute", width: "100%", height: "100%" },
            wave,
          ]}
        >
          <View
            style={{
              position: "absolute",
              start: -34,
              top: space.sm,
              width: 72,
              height: 50,
              borderRadius: circle,
              backgroundImage: glass.cell,
              transform: [{ rotate: "34deg" }],
              filter: [{ blur: 3 }],
              opacity: th.opacity.disabled,
            }}
          />
          <View
            style={{
              position: "absolute",
              end: space.xs,
              bottom: space.lg,
              width: 38,
              height: 30,
              borderRadius: circle,
              backgroundImage: glass.cell,
              transform: [{ rotate: "-35deg" }],
              filter: [{ blur: 1 }],
              opacity: th.opacity.pressed,
            }}
          />
        </Animated.View>
        <Animated.View
          style={[
            {
              width: 114,
              height: 92,
              borderRadius: circle,
              backgroundColor: th.c.para,
              backgroundImage: glass.cell,
              borderColor: glass.reflection,
              borderWidth: 1,
              boxShadow: glass.dockShadow,
            },
            drift,
          ]}
        >
          <View
            style={{
              position: "absolute",
              top: space.sm,
              start: space.xxl,
              height: 15,
              width: 46,
              borderRadius: circle,
              borderTopWidth: 3,
              borderColor: glass.reflection,
            }}
          />
        </Animated.View>
      </View>
      <Txt v="title1" color={glass.white} style={{ textAlign: "center" }}>
        {t("titles.analyse")}
      </Txt>
      <Txt v="footnote" color={glass.ice} style={{ textAlign: "center" }}>
        {t("upload.formats")}
      </Txt>
      <Button
        kind="plain"
        title={busy ? t("common.working") : t("mobile.pick")}
        busy={busy}
        disabled={busy}
        onPress={pick}
        foreground={glass.ink}
        style={{ backgroundColor: glass.white }}
        icon={<Glyph name="image-plus" color={glass.ink} />}
      />
    </Animated.View>
  );
}
