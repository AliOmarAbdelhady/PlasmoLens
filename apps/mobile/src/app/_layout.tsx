import { headerMaterial } from "@/lib/nav";
import "@/lib/appearance";
import "@/lib/api";
import "@/lib/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, useRootNavigationState } from "expo-router";
import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { useTranslation } from "react-i18next";
import { LogBox, Platform, Settings } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useTheme } from "@/lib/theme";

// Known React Native dev-only warning from Animated values driven before a listener attaches.
LogBox.ignoreLogs(["Sending `onAnimatedValueUpdate` with no listeners registered"]);

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 5 * 60_000 } } });

/**
 * Development builds only: `xcrun simctl launch booted dev.plasmolens.app -plDevLink /demo?auto=…`
 * opens a route without the system "Open in…" prompt (scripted Simulator screenshots).
 */
function useDevLaunchLink() {
  const ready = !!useRootNavigationState()?.key;
  useEffect(() => {
    if (!__DEV__ || Platform.OS !== "ios" || !ready) return;
    const link = Settings.get("plDevLink");
    if (typeof link === "string" && link.startsWith("/")) {
      Settings.set({ plDevLink: null });
      setTimeout(() => router.push(link as never), 600);
    }
  }, [ready]);
}

export default function RootLayout() {
  useDevLaunchLink();
  const th = useTheme();
  const { t } = useTranslation();
  const base = th.scheme === "dark" ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, primary: th.c.accent, background: th.c.ground, card: th.c.ground, text: th.c.text, border: th.c.rule } };
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={navTheme}>
          <Stack screenOptions={{ headerShadowVisible:false, headerTransparent: Platform.OS==="ios", headerBlurEffect: headerMaterial, headerTintColor: th.c.accent, headerTitleStyle: { color: th.c.text } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t("common.appName") }} />
            <Stack.Screen name="result/[id]" options={{ title: t("result.title"), headerBackButtonDisplayMode: "minimal" }} />
            <Stack.Screen name="settings" options={{ title: t("mobile.settings"), presentation: "formSheet", headerTransparent:false, sheetAllowedDetents: [0.8, 1], sheetGrabberVisible: true }} />
          </Stack>
          <StatusBar style="auto" />
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
