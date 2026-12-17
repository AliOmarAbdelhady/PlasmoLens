import studioTab from "../../../assets/lucide/panels-top-left.png";
import historyTab from "../../../assets/lucide/rotate-ccw-clock.png";
import demoTab from "../../../assets/lucide/images.png";
import batchTab from "../../../assets/lucide/layout-grid.png";
import analyseTab from "../../../assets/lucide/scan-search.png";
import { FloatingTabs } from "@/components/Dock";
import { NativeTabs } from "expo-router/native-tabs";
import { useTranslation } from "react-i18next";
import { isIOS, useTheme } from "@/lib/theme";

export default function TabsLayout() {
  const { t } = useTranslation();
  const th = useTheme();
  if (!isIOS) return <FloatingTabs />;
  return (
    <NativeTabs tintColor={th.c.accent} backgroundColor={isIOS?undefined:th.c.card} indicatorColor={th.c.tonal} labelVisibilityMode="labeled">
      <NativeTabs.Trigger name="analyse">
        <NativeTabs.Trigger.Label>{t("nav.short.analyse")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={analyseTab} renderingMode="template" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="batch">
        <NativeTabs.Trigger.Label>{t("nav.short.batch")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={batchTab} renderingMode="template" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="demo">
        <NativeTabs.Trigger.Label>{t("nav.short.demo")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={demoTab} renderingMode="template" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Label>{t("nav.short.history")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={historyTab} renderingMode="template" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="model">
        <NativeTabs.Trigger.Label>{t("lab.studio")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={studioTab} renderingMode="template" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
