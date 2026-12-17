// https://docs.expo.dev/router/advanced/tabs/ — custom tab bars retain navigator state.
// https://docs.swmansion.com/react-native-reanimated/docs/animations/withSpring/
import { Tabs, type BottomTabBarProps } from "expo-router/js-tabs";
import { useState } from "react";
import { I18nManager, Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
} from "react-native-reanimated";
import { glass, space, useTheme } from "@/lib/theme";
import { Glyph } from "./Icons";
import { Txt, DockInset } from "./ui";

const icons = {
  analyse: "scan-search",
  batch: "layout-grid",
  demo: "images",
  history: "rotate-ccw-clock",
  model: "panels-top-left",
} as const;
const names = Object.keys(icons) as (keyof typeof icons)[];

function Dock({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const th = useTheme();
  const { t } = useTranslation();
  const [width, measure] = useState(0);
  const { bottom, left, right } = useSafeAreaInsets();
  const step = width / state.routes.length;
  const offset = state.index * step * (I18nManager.isRTL ? -1 : 1);
  const slide = useAnimatedStyle(() => ({
    transform: [
      { translateX: withSpring(offset, { damping: 22, stiffness: 260 }) },
    ],
  }));
  return (
    <>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: bottom + glass.dockHeight + space.x4l,
          backgroundImage: `linear-gradient(180deg, ${th.c.ground}00, ${th.c.ground} 46%)`,
        }}
      />
      <View
        style={{
          position: "absolute",
          bottom: bottom + space.sm,
          left: left + space.md,
          right: right + space.md,
          height: glass.dockHeight,
          borderRadius: th.radius.capsule,
          padding: space.xs,
          backgroundColor: th.c.card + "F5",
          borderColor: th.scheme === "dark" ? glass.edge : glass.white,
          borderWidth: 1,
          boxShadow: glass.dockShadow,
        }}
      >
        <View
          onLayout={(e) => measure(e.nativeEvent.layout.width)}
          style={{ flex: 1, flexDirection: "row" }}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                start: 0,
                width: step,
                height: "100%",
                borderRadius: th.radius.capsule,
                backgroundColor: th.c.tonal,
                borderWidth: 1,
                borderColor: glass.edge,
              },
              slide,
            ]}
          />
          {state.routes.map((route, i) => {
            const name = route.name as keyof typeof icons;
            const active = i === state.index;
            const color = active ? th.c.onTonal : th.c.text2;
            const title =
              name === "model" ? t("lab.studio") : t(`nav.short.${name}`);
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={title}
                accessibilityState={{ selected: active }}
                onLongPress={() =>
                  emitter.emit({ type: "tabLongPress", target: route.key })
                }
                onPress={() => {
                  const event = emitter.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!active && !event.defaultPrevented)
                    navigateToTab(route.key);
                }}
                style={({ pressed }) => ({
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: space.xxs,
                  opacity: pressed ? th.opacity.pressed : 1,
                })}
              >
                <Glyph name={icons[name]} size={23} color={color} />
                <Txt
                  color={color}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={1.25}
                  style={glass.caption}
                >
                  {title}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </View>
    </>
  );
}
export function FloatingTabs() {
  const { bottom } = useSafeAreaInsets();
  const reduced = useReducedMotion();
  return (
    <DockInset.Provider value={bottom + glass.dockHeight + space.xxl}>
      <Tabs
        tabBar={(props) => <Dock {...props} />}
        screenOptions={{
          headerShown: false,
          animation: reduced ? "none" : "fade",
        }}
      >
        {names.map((name) => (
          <Tabs.Screen key={name} name={name} />
        ))}
      </Tabs>
    </DockInset.Provider>
  );
}
