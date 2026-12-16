import { getHealth } from "@plasmolens/api-client";
import { isolateLtr, pct, reasonKey, when, type HistoryEntry } from "@plasmolens/domain";
import { useMutation, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AccessibilityInfo,
  AppState,
  I18nManager,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useHistory } from "@/lib/history";
import {
  chapterAt,
  chapters,
  clampTime,
  complete,
  duration,
  interval,
  prepareDemos,
  recordings,
} from "@/lib/replay";
import { space, useTheme } from "@/lib/theme";
import { Glyph } from "./Icons";
import { Button, Card, Row, SectionTitle, Txt } from "./ui";

const time = (ms: number) => "0:" + String(Math.floor(ms / 1000)).padStart(2, "0");
const speeds = [1, 1.5, 2, 0.5];

// https://reactnative.dev/docs/timers — native intervals can be cancelled.
// https://react.dev/reference/react/useEffect — clean them up on pause, speed change and unmount.
function usePlayback(present: boolean) {
  const [ms, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [repeat, setRepeat] = useState(present);
  const [speed, setSpeed] = useState(1);
  const interacted = useRef(false);
  const running = playing && ms < duration;
  useEffect(() => {
    let mounted = true;
    const pause = () => {
      interacted.current = true;
      setPlaying(false);
    };
    const state = AppState.addEventListener("change", (next) => {
      if (next !== "active") pause();
    });
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduced) => {
      if (reduced) pause();
    });
    if (present) {
      void AccessibilityInfo.isReduceMotionEnabled()
        .then((reduced) => {
          if (mounted && !reduced && !interacted.current) setPlaying(true);
        })
        .catch(() => {});
    }
    return () => {
      mounted = false;
      state.remove();
      motion.remove();
    };
  }, [present]);
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const elapsed = (now - last) * speed;
      last = now;
      setTime((previous) => (repeat ? (previous + elapsed) % duration : clampTime(previous + elapsed)));
    }, 100);
    return () => clearInterval(timer);
  }, [running, speed, repeat]);
  return {
    ms,
    running,
    speed,
    repeat,
    setRepeat,
    cycle() {
      setSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length]);
    },
    seek(value: number) {
      interacted.current = true;
      setPlaying(false);
      setTime(clampTime(value));
    },
    toggle() {
      interacted.current = true;
      if (ms >= duration) setTime(0);
      setPlaying(!running);
    },
  };
}

function Controls({ player }: { player: ReturnType<typeof usePlayback> }) {
  const { t } = useTranslation();
  const th = useTheme();
  const { ms, running, speed, repeat, setRepeat, toggle, cycle, seek } = player;
  const width = useRef(0);
  const index = chapterAt(ms);
  const step = (delta: number) => seek((index + delta) * interval);
  const scrub = (x: number) => {
    if (width.current > 0) seek(duration * (I18nManager.isRTL ? 1 - x / width.current : x / width.current));
  };
  return (
    <View>
      <View
        accessibilityRole="adjustable"
        accessible
        accessibilityLabel={t("replay.seek")}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === "increment" ? 1 : -1)}
        accessibilityValue={{ min: 0, max: duration / 1000, now: Math.floor(ms / 1000) }}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => scrub(e.nativeEvent.locationX)}
        onResponderMove={(e) => scrub(e.nativeEvent.locationX)}
        style={{ minHeight: th.minTarget, justifyContent: "center" }}
      >
        <View pointerEvents="none" style={{ flexDirection: "row", gap: space.xxs }}>
          {chapters.map((key, i) => (
            <View
              key={key}
              style={{
                flex: 1,
                height: 7,
                backgroundColor: th.c.track,
                borderRadius: th.radius.small,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: "100%",
                  backgroundColor: th.c.accent,
                  width: `${Math.min(1, Math.max(0, ms / interval - i)) * 100}%`,
                }}
              />
            </View>
          ))}
        </View>
      </View>
      <Row style={{ justifyContent: "center", flexWrap: "wrap" }}>
        {[-1, 0, 1].map((delta) => {
          const back = I18nManager.isRTL ? delta > 0 : delta < 0;
          const disabled = delta < 0 ? index === 0 : delta > 0 && index === chapters.length - 1;
          const label =
            delta < 0
              ? "steps.prev"
              : delta > 0
                ? "steps.next"
                : running
                  ? "replay.pause"
                  : ms >= duration
                    ? "replay.restart"
                    : "replay.play";
          return (
            <Pressable
              key={delta}
              accessibilityLabel={t(label)}
              accessibilityRole="button"
              disabled={disabled}
              onPress={() => (delta ? step(delta) : toggle())}
              style={({ pressed }) => ({
                minWidth: th.minTarget,
                minHeight: th.minTarget,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: delta ? th.c.tonal : th.c.accent,
                borderRadius: th.radius.capsule,
                opacity: disabled ? th.opacity.disabled : pressed ? th.opacity.pressed : 1,
              })}
            >
              <Glyph
                ios={
                  delta
                    ? back
                      ? "backward.end.fill"
                      : "forward.end.fill"
                    : running
                      ? "pause.fill"
                      : "play.fill"
                }
                android={delta ? (back ? "skip_previous" : "skip_next") : running ? "pause" : "play_arrow"}
                color={delta ? th.c.onTonal : th.c.onAccent}
              />
            </Pressable>
          );
        })}
        <Button
          title={isolateLtr(speed + "×")}
          kind="plain"
          accessibilityLabel={t("replay.speed")}
          accessibilityValue={{ text: speed + "×" }}
          onPress={cycle}
          style={{ minWidth: th.minTarget }}
        />
      </Row>
      <Row style={{ flexWrap: "wrap", minHeight: th.minTarget }}>
        <Txt v="footnote" mono style={{ flexGrow: 1 }}>
          {isolateLtr(time(ms) + " / " + time(duration))}
        </Txt>
        <Txt v="footnote">{t("replay.repeat")}</Txt>
        <Switch
          accessibilityLabel={t("replay.repeat")}
          value={repeat}
          onValueChange={setRepeat}
          trackColor={{ true: th.c.accent }}
        />
      </Row>
    </View>
  );
}

export function Replay({ entry, present = false }: { entry: HistoryEntry; present?: boolean }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const { width, height } = useWindowDimensions();
  const player = usePlayback(present);
  const index = chapterAt(player.ms);
  const key = chapters[index];
  const wide = present && width > height && width >= 600;
  const r = entry.result;
  const lang = i18n.language;
  const f = r.features;
  const m = r.metrics;
  const frames = useMemo(
    () => new Map(r.steps?.map((s) => [s.key, { uri: "data:image/png;base64," + s.png_base64 }])),
    [r.steps],
  );
  if (!complete(entry))
    return (
      <Card>
        <Txt>{t("steps.none")}</Txt>
      </Card>
    );
  const decision = key === "decision";
  const model = key === "model";
  const frame = decision ? "original" : model ? "components" : key;
  const image = frames.get(frame);
  const title = decision ? t("decision." + r.decision) : model ? t("replay.model") : t(`steps.${key}.name`);
  const caption = decision
    ? t(...reasonKey(r.explanation.reason, lang))
    : model
      ? t("replay.vote", { n: Object.keys(f).length })
      : t(`steps.${key}.what`);
  const measurements = {
    original: m.width && m.height && t("replay.size", { w: m.width, h: m.height }),
    cell_mask: m.cell_fraction != null && t("replay.fraction", { p: pct(m.cell_fraction, lang) }),
    purple_mask: f.darkest_value != null && t("replay.dark", { n: f.darkest_value }),
    edges: f.edge_density != null && t("replay.edge", { p: pct(f.edge_density, lang, 1) }),
    components:
      f.n_spots != null &&
      f.spot_area_ratio != null &&
      t("replay.spots", { n: f.n_spots, p: pct(f.spot_area_ratio, lang, 2) }),
    decision: t("result.probability", {
      p: pct(r.probability_parasitized, lang, 1),
      cut: pct(r.threshold, lang),
    }),
    enhanced: null,
    eroded_mask: null,
    opened_mask: null,
    model: null,
  };
  const metric = measurements[key];
  return (
    <Card style={{ gap: space.md, flexDirection: wide ? "row" : "column" }}>
      <Image
        accessibilityLabel={t(`steps.${frame}.name`)}
        resizeMode="contain"
        fadeDuration={0}
        source={image}
        style={{
          width: wide ? "42%" : "100%",
          height: wide ? height * 0.68 : Math.min(width, height * (present ? 0.38 : 0.3)),
          borderRadius: th.radius.well,
          backgroundColor: th.c.specimen,
        }}
      />
      <View style={{ flex: wide ? 1 : undefined }}>
        <View style={{ minHeight: present ? 164 : 136, gap: space.xs }}>
          <Row>
            <Txt v="caption" mono color={th.c.text2}>
              {isolateLtr(`${index + 1}/${chapters.length}`)}
            </Txt>
            <Txt
              v={present ? "title1" : "title2"}
              style={{ flexShrink: 1 }}
              accessibilityRole="header"
              color={decision ? (r.decision === "Parasitized" ? th.c.para : th.c.uninf) : th.c.text}
            >
              {title}
            </Txt>
          </Row>
          <Txt v={present ? "title3" : "body"}>{caption}</Txt>
          {!!metric && (
            <Txt v={present ? "headline" : "subhead"} strong color={th.c.accent}>
              {metric}
            </Txt>
          )}
          {decision && r.borderline && (
            <Txt strong color={th.c.warn}>
              {t("result.borderline")}
            </Txt>
          )}
          {!r.reliable && (
            <Txt strong color={th.c.warn}>
              {t("replay.warning")}
            </Txt>
          )}
        </View>
        <Controls player={player} />
      </View>
    </Card>
  );
}

// https://reactnative.dev/docs/0.88/modal — full-screen native presentation with Android Back handling.
// https://docs.expo.dev/versions/v58.0.0/sdk/router/ — link to the host invitation flow.
export function Competition() {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const rows = useHistory();
  const cases = useMemo(() => recordings(rows), [rows]);
  const [selected, select] = useState<string>();
  const active = cases.find((item) => item.id === selected);
  const health = useQuery({
    queryKey: ["competition-health"],
    queryFn: getHealth,
    retry: false,
    staleTime: 0,
    refetchInterval: 30000,
    networkMode: "always",
  });
  const save = useMutation({
    mutationFn: prepareDemos,
    networkMode: "always",
    onSettled: () => {
      void health.refetch();
    },
  });
  const status = (
    <Txt v="footnote" strong color={health.isError ? th.c.warn : th.c.accent}>
      {t(health.isPending ? "replay.checking" : health.isError ? "replay.offline" : "replay.online")}
    </Txt>
  );
  const close = () => select(undefined);
  return (
    <>
      <Card style={{ gap: space.sm }}>
        <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          {status}
          <Button
            title={t("replay.refresh")}
            kind="plain"
            disabled={health.isFetching}
            onPress={() => void health.refetch()}
          />
        </Row>
        <Txt>{t("replay.intro")}</Txt>
        {cases.length < 2 ? (
          <Button
            title={t(save.isPending ? "replay.preparing" : "replay.prepare")}
            onPress={() => save.mutate()}
            busy={save.isPending}
            disabled={save.isPending}
          />
        ) : (
          <Txt color={th.c.accent} strong>
            {t("replay.ready")}
          </Txt>
        )}
        {save.isError && (
          <Txt accessibilityRole="alert" color={th.c.warn}>
            {t("replay.failed")}
          </Txt>
        )}
      </Card>
      <SectionTitle>{t("replay.available")}</SectionTitle>
      {!cases.length && <Txt color={th.c.text2}>{t("replay.empty")}</Txt>}
      {cases.map((item) => (
        <Card key={item.id} style={{ gap: space.sm }}>
          <Row>
            <Image
              source={{ uri: item.image }}
              resizeMode="contain"
              style={{ width: 72, height: 72, borderRadius: th.radius.thumb, backgroundColor: th.c.specimen }}
            />
            <View style={{ flex: 1 }}>
              <Txt v="title3">{t("decision." + item.truth)}</Txt>
              <Txt v="footnote" color={th.c.text2}>
                {t("replay.recorded")}
              </Txt>
              <Txt v="caption" color={th.c.text2}>
                {when(item.createdAt, i18n.language)}
              </Txt>
            </View>
          </Row>
          <Button title={t("replay.present")} onPress={() => select(item.id)} />
        </Card>
      ))}
      <Button title={t("replay.live")} kind="secondary" onPress={() => router.push("/tool/live")} />
      {active && (
        <Modal
          visible
          presentationStyle="fullScreen"
          onRequestClose={close}
          supportedOrientations={["portrait", "landscape"]}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: th.c.ground }}>
            <ScrollView
              contentContainerStyle={{ paddingHorizontal: space.md, gap: space.sm, paddingBottom: space.md }}
            >
              <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                <Button kind="plain" title={t("replay.exit")} onPress={close} />
                {cases.length > 1 && (
                  <Button
                    kind="secondary"
                    title={t("replay.next")}
                    onPress={() => select(cases.find((item) => item.id !== active.id)?.id)}
                  />
                )}
              </Row>
              <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                <Txt v="footnote" strong>
                  {t("replay.case", { n: cases.indexOf(active) + 1 })} · {t("replay.recorded")}
                </Txt>
                {status}
              </Row>
              <Txt v="footnote" color={th.c.text2}>
                {t("disclaimer.title")}
              </Txt>
              <Replay key={active.id} entry={active} present />
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
