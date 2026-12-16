import { pct, when } from "@plasmolens/domain";
import { router, Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert, Image, Pressable, View } from "react-native";
import { Caution, Disclosure, Glyph, VerdictIcon } from "@/components/Icons";
import { Button, Card, Disclaimer, Row, Screen, Txt } from "@/components/ui";
import { history, useHistory, type HistoryRow } from "@/lib/history";
import { useTheme, space } from "@/lib/theme";

function Item({ row, last }: { row: HistoryRow; last: boolean }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const c = row.decision === "Parasitized" ? th.c.para : th.c.uninf;
  const remove = () => Alert.alert(t("history.remove", { name: row.filename }), undefined, [
    { text: t("common.cancel"), style: "cancel" },
    { text: t("mobile.remove"), style: "destructive", onPress: () => history.remove(row.id) },
  ]);
  return (
    <Pressable onPress={() => router.push({ pathname: "/result/[id]", params: { id: row.id } })} onLongPress={remove}
      accessibilityRole="button" accessibilityHint={t("mobile.open")}
      accessibilityActions={[{ name: "delete", label: t("mobile.remove") }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === "delete" && remove()}
      android_ripple={{ color: th.c.ripple }}
      style={({ pressed }) => ({ flexDirection: "row", gap: space.md, paddingVertical: space.md, alignItems: "center", opacity: pressed ? th.opacity.pressed : 1,
        borderBottomWidth: last ? 0 : th.hairline, borderColor: th.c.rule, minHeight: th.minTarget })}>
      <View style={{ width: 52, height: 52, borderRadius: th.radius.thumb, backgroundColor: th.c.specimen, overflow: "hidden" }}>
        <Image source={{ uri: row.image }} style={{ width: 52, height: 52 }} resizeMode="contain" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Row style={{ columnGap: space.sm, flexWrap: "wrap" }}>
          <VerdictIcon decision={row.decision} size={16} color={c} />
          <Txt v="headline" color={c}>{t(`decision.${row.decision}`)}</Txt>
          <Txt v="subhead" color={th.c.text2}>{pct(row.probability, i18n.language)}</Txt>
        </Row>
        <Txt v="footnote" color={th.c.text2} numberOfLines={1} style={{ writingDirection: "ltr" }}>{row.filename}</Txt>
        <Row style={{ columnGap: space.sm, rowGap: space.xxs, flexWrap: "wrap" }}>
          <Txt v="caption" color={th.c.text2}>{when(row.createdAt, i18n.language)}</Txt>
          {row.flagged && (
            <Row style={{ gap: space.xxs, flexShrink: 1 }}>
              <Caution size={12} color={th.c.warn} />
              <Txt v="caption" color={th.c.warn} style={{ flexShrink: 1 }}>{t("history.flagged")}</Txt>
            </Row>
          )}
        </Row>
      </View>
      <Disclosure color={th.c.text2} />
    </Pressable>
  );
}

export default function History() {
  const { t } = useTranslation();
  const th = useTheme();
  const rows = useHistory();
  const clear = () => Alert.alert(t("history.clearTitle"), t("mobile.clearBody", { count: rows.length }), [
    { text: t("common.cancel"), style: "cancel" },
    { text: t("history.clearConfirm"), style: "destructive", onPress: () => history.clear() },
  ]);
  return (
    <>
      <Stack.Screen options={{
        headerRight: rows.length ? () => (
          <Pressable onPress={clear} accessibilityRole="button" accessibilityLabel={t("history.clear")} hitSlop={8}
            android_ripple={{ color: th.c.ripple, borderless: true }} style={{ paddingHorizontal: space.sm, minHeight: 36, justifyContent: "center" }}>
            <Txt v="body" color={th.c.danger}>{t("history.clear")}</Txt>
          </Pressable>
        ) : undefined,
      }} />
      <Screen>
        <Txt v="body" color={th.c.text2}>{t("mobile.historySub")}</Txt>
        {rows.length === 0 ? (
          <Card style={{ alignItems: "center", gap: space.md, paddingVertical: space.x3l }}>
            <Glyph ios="clock" android="history" size={36} color={th.c.text2} />
            <Txt v="headline">{t("history.emptyTitle")}</Txt>
            <Txt v="subhead" color={th.c.text2} style={{ textAlign: "center" }}>{t("history.emptyBody")}</Txt>
            <Row style={{ flexWrap: "wrap", justifyContent: "center", marginTop: space.sm }}>
              <Button title={t("history.analyse")} onPress={() => router.navigate("/analyse")} />
              <Button kind="secondary" title={t("history.demo")} onPress={() => router.navigate("/demo")} />
            </Row>
          </Card>
        ) : (
          <Card style={{ paddingVertical: space.xs }}>
            {rows.map((r, i) => <Item key={r.id} row={r} last={i === rows.length - 1} />)}
          </Card>
        )}
        <Disclaimer />
      </Screen>
    </>
  );
}
