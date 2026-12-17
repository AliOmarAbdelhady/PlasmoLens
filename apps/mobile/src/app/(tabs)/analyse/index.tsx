import { CellHero } from "@/components/CellHero";
import { CopilotLink } from "@/components/CopilotLink";
import * as ImagePicker from "expo-image-picker";
import { router, Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";
import { CoachMarks, useTipTargets } from "@/components/CoachMarks";
import { Glyph } from "@/components/Icons";
import {
  Button,
  Card,
  Disclaimer,
  ProblemMessage,
  Row,
  Screen,
  Txt,
} from "@/components/ui";
import { useAnalyse } from "@/lib/analyse";
import { isIOS, useTheme, space } from "@/lib/theme";

export default function Analyse() {
  const { t } = useTranslation();
  const th = useTheme();
  const run = useAnalyse();
  const tipTargets = useTipTargets();
  const pick = async () => {
    // PHPicker: no photo-library permission is needed to choose images. "Compatible" asks iOS to
    // export HEIC as JPEG (DECISIONS 2026-12-11); the app itself never edits the image.
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
      allowsEditing: false,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    run.mutate({
      uri: a.uri,
      filename: a.fileName ?? a.uri.split("/").pop() ?? "cell.jpg",
      mimeType: a.mimeType,
    });
  };
  return (
    <>
      <Stack.Screen
        options={{
          ...(!isIOS && { title: t("common.appName") }),
          headerRight: () => (
            <Pressable
              onPress={() => router.push("/settings")}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.settings")}
              hitSlop={8}
              android_ripple={{ color: th.c.ripple, borderless: true }}
              style={{
                width: isIOS ? 36 : th.minTarget,
                height: isIOS ? 36 : th.minTarget,
                borderRadius: th.radius.capsule,
                backgroundColor: isIOS ? undefined : th.c.card,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Glyph
                name="settings"
                size={22}
                color={th.c.accent}
              />
            </Pressable>
          ),
        }}
      />
      <Screen>
        {isIOS ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.navigate("/model")}
              style={{
                backgroundColor: th.c.shell,
                borderRadius: th.radius.card,
                overflow: "hidden",
                padding: space.lg,
                gap: space.sm,
              }}
            >
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  end: -18,
                  top: -30,
                  width: 144,
                  height: 144,
                  backgroundColor: th.c.onShell + "12",
                  borderRadius: th.radius.capsule,
                  borderColor: th.c.onShellSecondary + "40",
                  borderWidth: 1,
                  filter:
                    Platform.OS === "android" && Number(Platform.Version) >= 31
                      ? [{ blur: 9 }]
                      : undefined,
                }}
              />
              <Row>
                <Glyph
                  name="panels-top-left"
                  color={th.c.onShell}
                />
                <Txt v="title3" color={th.c.onShell} style={{ flex: 1 }}>
                  {t("lab.open")}
                </Txt>
                <Glyph
                  name="external-link"
                  color={th.c.onShell}
                />
              </Row>
              <Txt v="subhead" color={th.c.onShellSecondary}>
                {t("lab.intro")}
              </Txt>
            </Pressable>
            <Button
              title={t("directory.title")}
              onPress={() => router.push("/directory")}
              icon={
                <Glyph
                  name="panels-top-left"
                  color={th.c.onAccent}
                />
              }
            />
            <CopilotLink />
            <View ref={tipTargets.ref("pick")} collapsable={false}>
              <Card
                style={{
                  alignItems: "center",
                  gap: space.md,
                  paddingVertical: space.lg,
                }}
              >
                <View
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: th.radius.capsule,
                    backgroundColor: th.c.tonal,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Glyph
                    name="image-plus"
                    size={30}
                    color={th.c.onTonal}
                  />
                </View>
                <Button
                  title={run.isPending ? t("common.working") : t("mobile.pick")}
                  busy={run.isPending}
                  disabled={run.isPending}
                  onPress={pick}
                  style={{ alignSelf: "stretch" }}
                />
                <Txt
                  v="footnote"
                  color={th.c.text2}
                  style={{ textAlign: "center" }}
                >
                  {t("upload.formats")}
                </Txt>
                <Txt
                  v="footnote"
                  color={th.c.text2}
                  style={{ textAlign: "center" }}
                >
                  {t("mobile.analyseHint")}
                </Txt>
              </Card>
            </View>
          </>
        ) : (
          <>
            <View ref={tipTargets.ref("pick")} collapsable={false}>
              <CellHero busy={run.isPending} pick={pick} />
            </View>
            <Txt v="footnote" color={th.c.text2}>
              {t("mobile.analyseHint")}
            </Txt>
            <Row>
              <Button
                title={t("directory.title")}
                style={{ flex: 1, paddingHorizontal: space.sm }}
                onPress={() => router.push("/directory")}
                icon={<Glyph name="panels-top-left" color={th.c.onAccent} />}
              />
              <Button
                title={t("copilot.title")}
                kind="secondary"
                style={{ flex: 1, paddingHorizontal: space.sm }}
                onPress={() => router.push("/copilot")}
                icon={
                  <Glyph name="message-circle" color={th.c.onTonal} />
                }
              />
            </Row>
          </>
        )}
        {run.isError && <ProblemMessage error={run.error} />}
        <View ref={tipTargets.ref("demo")} collapsable={false}>
          <Card>
            <Txt v="headline">{t("analyse.noImageTitle")}</Txt>
            <Txt v="subhead" color={th.c.text2} style={{ marginTop: space.xs }}>
              {t("analyse.noImageBody")}
            </Txt>
            <Row style={{ marginTop: space.md }}>
              <Button
                kind="secondary"
                title={t("analyse.toDemo")}
                onPress={() => router.navigate("/demo")}
              />
            </Row>
          </Card>
        </View>
        {isIOS && (
          <Txt v="footnote" color={th.c.text2}>
            {t("mobile.iphonePhotos")}
          </Txt>
        )}
        <Disclaimer />
        <CoachMarks
          tour="analyse"
          targets={tipTargets}
          items={[
            {
              target: "pick",
              title: t("tips.analyse.pick.title"),
              body: t("tips.analyse.pick.body"),
            },
            {
              target: "demo",
              title: t("tips.analyse.demo.title"),
              body: t("tips.analyse.demo.body"),
            },
          ]}
        />
      </Screen>
    </>
  );
}
