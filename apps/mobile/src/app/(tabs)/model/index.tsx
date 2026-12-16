import { Glyph } from "@/components/Icons";
import { CopilotLink } from "@/components/CopilotLink";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Button, Screen, Txt } from "@/components/ui";
import { ToolList } from "@/components/Studio";
import { useTheme } from "@/lib/theme";

export default function Studio() {
  const { t } = useTranslation();
  const th = useTheme();
  return (
    <Screen>
      <Txt color={th.c.text2}>{t("lab.intro")}</Txt>
      <Button title={t("directory.title")} onPress={() => router.push("/directory")}
        icon={<Glyph ios="square.grid.3x3.fill" android="apps" color={th.c.onAccent} />} />
      <CopilotLink />
      <ToolList />
      <Button kind="secondary" title={t("lab.info")} onPress={() => router.push("/model/details")} />
    </Screen>
  );
}
