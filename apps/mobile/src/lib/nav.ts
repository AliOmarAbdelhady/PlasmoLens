import { I18nManager, Platform } from "react-native";
import { isIOS, useTheme } from "./theme";

/**
 * Header options shared by every tab's Stack.
 *
 * Large titles are iOS-only and LTR-only. When Arabic forces RTL, the process's UIKit direction
 * is still the device language (usually LTR). react-native-screens forces RTL on the navigation
 * bar, and iOS then mirrors the large-title label (the glyphs render backwards). Inline titles are
 * not affected, so in RTL we use them. This goes away if the app is launched with Arabic as its
 * iOS per-app language.
 */
// iOS 26 already draws the native scroll-edge material. Combining it with a second blur
// produces overlapping effects. https://docs.expo.dev/router/advanced/stack/
export const headerMaterial=isIOS && parseInt(String(Platform.Version),10)<26 ? "systemThinMaterial" : undefined;
export function useTabStackOptions() {
  const th = useTheme();
  return {
    headerShadowVisible:false,
    headerLargeTitle: isIOS && !I18nManager.isRTL,
    headerTransparent: isIOS,
    headerBlurEffect: headerMaterial,
    headerTintColor: th.c.accent,
    headerLargeTitleShadowVisible: false,
    headerLargeTitleStyle: { color: th.c.text },
    headerTitleStyle: { color: th.c.text },
  } as const;
}
