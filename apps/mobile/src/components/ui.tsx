import { Field } from "./Field";
/**
 * Small building blocks. iOS: HIG text styles, 0.5 pt hairlines, 44 pt targets, capsule buttons.
 * Android retains 48 dp targets with spring feedback and layered surfaces.

 */
import { ApiProblem } from "@plasmolens/api-client";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type ScrollViewInstance,
  type ScrollViewProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { glass, isIOS, useTheme, type Theme, space } from "@/lib/theme";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Caution } from "./Icons";

type Variant = keyof Theme["type"];

type TxtProps = TextProps & {
  v?: Variant;
  color?: string;
  strong?: boolean;
  mono?: boolean;
  style?: StyleProp<TextStyle>;
};

/** All app text. Size, weight, colour and font come from the theme: `strong` = emphasis weight, `mono` = code font. */
export function Txt({
  v = "body",
  color,
  strong,
  mono,
  style,
  ...rest
}: TxtProps) {
  const th = useTheme();
  return (
    <Text
      {...rest}
      style={[
        th.type[v],
        { color: color ?? th.c.text, textAlign: "auto" },
        strong && { fontWeight: th.weight.strong },
        mono && { fontFamily: th.font.mono },
        style,
      ]}
    />
  );
}

/** English-only text (feature names, server text) inside an Arabic screen: keep it left-to-right. */
export function EnText(props: TxtProps) {
  return <Txt {...props} style={[{ writingDirection: "ltr" }, props.style]} />;
}

/** Per screen: its scroll view (coach marks scroll their target into view). */
export interface ScreenContext {
  scroll: RefObject<ScrollViewInstance | null>;
}
const ScreenScroll = createContext<ScreenContext | null>(null);
/** The screen's scroll view, so coach marks can bring their target into view. */
export const useScreenScroll = () => useContext(ScreenScroll);

export const DockInset = createContext(0);
export function Screen({
  children,
  ...rest
}: ScrollViewProps & { children: ReactNode }) {
  const inset = useContext(DockInset);
  const ref = useRef<ScrollViewInstance>(null);
  const [value] = useState<ScreenContext>(() => ({ scroll: ref }));
  return (
    <ScreenScroll.Provider value={value}>
      <Field />
      <ScrollView
        ref={ref}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={[
          styles.screen,
          inset ? { paddingBottom: inset } : null,
        ]}
        {...rest}
      >
        {children}
      </ScrollView>
    </ScreenScroll.Provider>
  );
}

export function Card({
  children,
  style,
  tone,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: "warn";
}) {
  const th = useTheme();
  return (
    <Animated.View
      entering={isIOS ? undefined : FadeInDown.duration(230)}
      style={[
        {
          backgroundColor: tone === "warn" ? th.c.warnWash : th.c.card,
          borderRadius: th.radius.card,
          borderWidth: tone === "warn" ? 1 : 0,
          borderColor: th.c.warn,
          padding: space.lg,
          borderCurve: "continuous",
        },
        !isIOS &&
          !tone && {
            backgroundColor: th.c.card + "E8",
            borderWidth: 1,
            borderColor: th.scheme === "dark" ? glass.edge : glass.white,
            boxShadow: glass.shadow,
          },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <Txt
      v="title3"
      accessibilityRole="header"
      style={{ marginBottom: space.xs }}
    >
      {children}
    </Txt>
  );
}

const SpringPress = Animated.createAnimatedComponent(Pressable);
export function Button({
  title,
  kind = "primary",
  foreground,
  icon,
  busy,
  style,
  ...rest
}: PressableProps & {
  title: string;
  foreground?: string;
  kind?: "primary" | "secondary" | "plain" | "danger";
  icon?: ReactNode;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const th = useTheme();
  const depth = useSharedValue(1);
  const feedback = useAnimatedStyle(() => ({
    transform: [{ scale: depth.value }],
  }));
  const bg =
    kind === "primary"
      ? th.c.accent
      : kind === "secondary"
        ? th.c.tonal
        : "transparent";
  const fg =
    foreground ??
    (kind === "primary"
      ? th.c.onAccent
      : kind === "danger"
        ? th.c.danger
        : kind === "secondary"
          ? th.c.onTonal
          : th.c.accent);
  return (
    <SpringPress
      {...rest}
      accessibilityRole="button"
      accessibilityState={{
        ...rest.accessibilityState,
        disabled: !!rest.disabled,
        busy: !!busy,
      }}
      android_ripple={{ color: th.c.ripple, borderless: false }}
      onPressIn={(event) => {
        depth.set(withSpring(0.96, { stiffness: 550, damping: 32 }));
        rest.onPressIn?.(event);
      }}
      onPressOut={(event) => {
        depth.set(withSpring(1, { stiffness: 410, damping: 21 }));
        rest.onPressOut?.(event);
      }}
      style={[
        {
          minHeight: th.minTarget,
          borderRadius: isIOS ? 999 : th.radius.control,
          backgroundColor: bg,
          paddingHorizontal: kind === "plain" ? 8 : 20,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: space.sm,
          overflow: "hidden",
          opacity: rest.disabled ? th.opacity.disabled : 1,
        },
        !isIOS &&
          kind === "primary" && {
            backgroundImage: `linear-gradient(115deg, ${th.c.accent}, ${th.c.accent}E8)`,
            borderWidth: 1,
            borderColor: glass.edge,
            boxShadow: glass.shadow,
          },
        style,
        feedback,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon}
      <Text
        style={[
          th.type.label,
          { color: fg, flexShrink: 1, textAlign: "center" },
        ]}
      >
        {title}
      </Text>
    </SpringPress>
  );
}

export function Disclaimer() {
  const { t } = useTranslation();
  const th = useTheme();
  return (
    <View
      accessibilityRole="text"
      style={{
        borderTopWidth: th.hairline,
        borderColor: th.c.rule,
        paddingTop: space.md,
        marginTop: space.sm,
      }}
    >
      <Txt v="footnote" color={th.c.text2}>
        <Txt v="footnote" strong>
          {t("disclaimer.title")}
        </Txt>
        {t("disclaimer.body")}
      </Txt>
      <Txt v="caption" color={th.c.text2} style={{ marginTop: space.sm }}>
        {t("footer.line")}
      </Txt>
    </View>
  );
}

export function ProblemMessage({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const th = useTheme();
  const code = error instanceof ApiProblem ? error.code : "unknown";
  const known = t(`errors.${code}.title`, { defaultValue: "" });
  const key = known ? code : "unknown";
  return (
    <View
      accessibilityRole="alert"
      style={{
        borderRadius: th.radius.card,
        borderWidth: 1,
        borderColor: th.c.danger,
        padding: space.lg,
        backgroundColor: th.c.card,
      }}
    >
      <View
        style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}
      >
        <Caution size={18} color={th.c.danger} />
        <Txt v="headline" color={th.c.danger} style={{ flexShrink: 1 }}>
          {t(`errors.${key}.title`)}
        </Txt>
      </View>
      <Txt v="subhead" style={{ marginTop: space.xs }}>
        {t(`errors.${key}.fix`)}
      </Txt>
    </View>
  );
}

export function Row({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", gap: space.sm },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: space.lg, gap: space.lg, paddingBottom: space.x4l },
});
