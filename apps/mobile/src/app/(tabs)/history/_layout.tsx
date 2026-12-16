import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { useTabStackOptions } from "@/lib/nav";

export default function Layout() {
  const { t } = useTranslation();
  const options = useTabStackOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: t("titles.history") }} />
    </Stack>
  );
}
