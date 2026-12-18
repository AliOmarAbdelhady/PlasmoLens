import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { useTabStackOptions } from "@/lib/nav";

export default function Layout() {
  const { t } = useTranslation();
  const options = useTabStackOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: t("lab.studio") }} />
      <Stack.Screen name="details" options={{ title: t("titles.model"), headerLargeTitle: false }} />
      <Stack.Screen name="failures" options={{ title: t("failures.short"), headerLargeTitle: false }} />
    </Stack>
  );
}
