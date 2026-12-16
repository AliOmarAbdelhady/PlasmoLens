import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/lib/theme";
import { Glyph } from "./Icons";
import { Button } from "./ui";

export function CopilotLink() {
  const { t } = useTranslation();
  const th = useTheme();
  return (
    <Button
      kind="secondary"
      title={t("copilot.launch")}
      onPress={() => router.push("/copilot")}
      icon={<Glyph ios="questionmark.bubble" android="help_outline" color={th.c.onTonal} />}
    />
  );
}
