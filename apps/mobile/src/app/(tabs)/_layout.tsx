/**
 * Native tab bar: iOS 26 draws it as Liquid Glass (system material, chrome only); Android draws the
 * Material bottom navigation bar. Five tabs, one word each (HIG "Tab bars", M3 "Navigation bar").
 */
import { NativeTabs } from "expo-router/native-tabs";
import { useTranslation } from "react-i18next";
import { isIOS, useTheme } from "@/lib/theme";

export default function TabsLayout() {
  const { t } = useTranslation();
  const th = useTheme();
  return (
    <NativeTabs tintColor={th.c.accent} backgroundColor={isIOS?undefined:th.c.card} indicatorColor={th.c.tonal} labelVisibilityMode="labeled">
      <NativeTabs.Trigger name="analyse">
        <NativeTabs.Trigger.Label>{t("nav.short.analyse")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "viewfinder.circle", selected: "viewfinder.circle.fill" }} md="center_focus_strong" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="batch">
        <NativeTabs.Trigger.Label>{t("nav.short.batch")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "square.stack", selected: "square.stack.fill" }} md="layers" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="demo">
        <NativeTabs.Trigger.Label>{t("nav.short.demo")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "photo.on.rectangle", selected: "photo.fill.on.rectangle.fill" }} md="photo_library" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Label>{t("nav.short.history")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="clock.arrow.circlepath" md="history" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="model">
        <NativeTabs.Trigger.Label>{t("lab.studio")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "square.grid.2x2", selected: "square.grid.2x2.fill" }} md="science" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
