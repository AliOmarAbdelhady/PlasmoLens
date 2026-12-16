// https://reactnative.dev/docs/panresponder — relative gesture displacement.
// https://reactnative.dev/docs/image — contain preserves the specimen aspect ratio.
import {
  exploreOptics,
  ExploreOpticsLayer,
  type ExploreOpticsParams,
  type OpticsResult,
} from "@plasmolens/api-client";
import { pct, type HistoryEntry } from "@plasmolens/domain";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Image, PanResponder, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { filePart } from "@/lib/api";
import { space, useTheme } from "@/lib/theme";
import { Button, Card, ProblemMessage, SectionTitle, Txt } from "./ui";

const png = (value: string) => "data:image/png;base64," + value;
const origin = { x: 0, y: 0 };

export function Optics({ tool, entry }: { tool: "microscope" | "heatmap"; entry: HistoryEntry }) {
  return tool === "heatmap" ? (
    <MapView key={entry.id} entry={entry} />
  ) : (
    <Microscope key={entry.id} entry={entry} />
  );
}

function useProbe(entry: HistoryEntry, params: ExploreOpticsParams) {
  return useQuery({
    queryKey: ["optics", entry.id, params],
    queryFn: async ({ signal }) => {
      const response = await exploreOptics({ file: filePart(entry.image, entry.filename) }, params, {
        signal,
      });
      if (response.status !== 200) throw response.data;
      return response.data;
    },
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
}

function Probe({
  entry,
  query,
  children,
}: {
  entry: HistoryEntry;
  query: ReturnType<typeof useProbe>;
  children: (data: OpticsResult) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const { data, error, refetch } = query;
  if (error)
    return (
      <>
        <ProblemMessage error={error} />
        <Button title={t("inspect.retry")} onPress={() => void refetch()} />
      </>
    );
  if (!data)
    return (
      <View style={styles.well}>
        <Button title={t("common.working")} busy disabled />
      </View>
    );
  const r = entry.result;
  if (
    data.model_sha256 !== r.model_sha256 ||
    data.pipeline_hash !== r.pipeline_hash ||
    Math.abs(data.probability - r.probability_parasitized) > 1e-8
  )
    return (
      <Card tone="warn">
        <Txt>{t("inspect.mismatch")}</Txt>
      </Card>
    );
  return children(data);
}

function Choices<T extends string | number>({
  values,
  current,
  onSelect,
  label = String,
}: {
  values: readonly T[];
  current: T;
  onSelect: (v: T) => void;
  label?: (v: T) => string;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {values.map((value) => (
        <Button
          key={value}
          title={label(value)}
          accessibilityState={{ selected: value === current }}
          kind={value === current ? "primary" : "secondary"}
          onPress={() => onSelect(value)}
        />
      ))}
    </ScrollView>
  );
}

function original(entry: HistoryEntry) {
  const step = entry.result.steps?.find((s) => s.key === "original");
  return step ? png(step.png_base64) : entry.image;
}

function MapView({ entry }: { entry: HistoryEntry }) {
  const { t } = useTranslation();
  const [grid, setGrid] = useState(4);
  const [reference, setReference] = useState<"blur" | "mean">("blur");
  const [overlay, setOverlay] = useState(false);
  const query = useProbe(entry, { mode: "heatmap", grid, reference });
  const mask = entry.result.overlay_png_base64;
  return (
    <>
      <Card style={styles.stack}>
        <Txt v="subhead">{t("optics.method")}</Txt>
        <Probe entry={entry} query={query}>
          {(data) => (
            <Tiles
              key={grid + reference}
              data={data}
              grid={grid}
              uri={overlay && mask ? png(mask) : original(entry)}
            />
          )}
        </Probe>
        {mask && (
          <Choices
            values={[0, 1]}
            current={Number(overlay)}
            onSelect={(n) => setOverlay(!!n)}
            label={(n) => (n ? t("optics.overlay") : t("steps.original.name"))}
          />
        )}
      </Card>
      <Card style={styles.stack}>
        <SectionTitle>{t("optics.reference")}</SectionTitle>
        <Choices
          values={["blur", "mean"] as const}
          current={reference}
          onSelect={setReference}
          label={(v) => t(`optics.${v}`)}
        />
        <Txt strong>{t("optics.grid")}</Txt>
        <Choices values={[3, 4, 5]} current={grid} onSelect={setGrid} label={(n) => n + " × " + n} />
        <Txt v="footnote">{t("optics.caveat")}</Txt>
      </Card>
    </>
  );
}

function Tiles({ grid, data, uri }: { grid: number; data: OpticsResult; uri: string }) {
  const { t, i18n } = useTranslation();
  const th = useTheme();
  const { deltas, width, height, probability } = data;
  const peak = Math.max(...deltas.map(Math.abs));
  const [index, select] = useState(() => deltas.findIndex((d) => Math.abs(d) === peak));
  const label = (i: number) =>
    t("optics.tile", {
      row: Math.floor(i / grid) + 1,
      col: (i % grid) + 1,
      value: (100 * deltas[i]).toLocaleString(i18n.language, {
        signDisplay: "exceptZero",
        maximumFractionDigits: 2,
      }),
    });
  const edge = (n: number, size: number) => (Math.floor((n * size) / grid) / size) * 100;
  return (
    <>
      <View style={[styles.well, { backgroundColor: th.c.specimen, borderRadius: th.radius.well }]}>
        <View
          style={{
            width: width >= height ? "100%" : undefined,
            height: height > width ? "100%" : undefined,
            aspectRatio: width / height,
            direction: "ltr",
          }}
        >
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          {deltas.map((delta, i) => {
            const row = Math.floor(i / grid),
              col = i % grid;
            const intensity = peak ? Math.sqrt(Math.abs(delta) / peak) * 0.8 : 0;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityState={{ selected: i === index }}
                accessibilityLabel={label(i)}
                onPress={() => select(i)}
                style={{
                  position: "absolute",
                  start: `${edge(col, width)}%`,
                  top: `${edge(row, height)}%`,
                  end: `${100 - edge(col + 1, width)}%`,
                  bottom: `${100 - edge(row + 1, height)}%`,
                  borderColor: i === index ? th.c.onSpecimen : th.c.specimenFrame,
                  borderWidth: i === index ? 3 : th.hairline,
                }}
              >
                <View
                  pointerEvents="none"
                  style={[
                    StyleSheet.absoluteFill,
                    { opacity: intensity, backgroundColor: delta > 0 ? th.c.para : th.c.uninf },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      </View>
      <Txt strong accessibilityLiveRegion="polite">
        {label(index)}
      </Txt>
      <Txt v="subhead">
        {t("optics.scores", {
          p: pct(probability, i18n.language),
          q: pct(probability - deltas[index], i18n.language),
        })}
      </Txt>
      <Txt strong v="footnote" color={th.c.para}>
        {t("optics.positive")}
      </Txt>
      <Txt strong v="footnote" color={th.c.uninf}>
        {t("optics.negative")}
      </Txt>
    </>
  );
}

type ViewMode = "view" | "split" | "lens";
function Microscope({ entry }: { entry: HistoryEntry }) {
  const { t } = useTranslation();
  const th = useTheme();
  const [layer, setLayer] = useState<ExploreOpticsLayer>("enhanced");
  const [mode, setMode] = useState<ViewMode>("split");
  const [light, setLight] = useState(0);
  const [defocus, setDefocus] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [point, move] = useState(origin);
  const query = useProbe(entry, { mode: "microscope", layer, light, defocus });
  const label = (l: ExploreOpticsLayer) =>
    ["red", "green", "blue", "overlay"].includes(l) ? t(`optics.${l}`) : t(`steps.${l}.name`);
  function reset() {
    setLayer("enhanced");
    setMode("split");
    setLight(0);
    setDefocus(0);
    setZoom(1);
    move(origin);
  }
  return (
    <>
      <Card style={styles.stack}>
        <SectionTitle>{label(layer)}</SectionTitle>
        <Probe entry={entry} query={query}>
          {(data) => (
            <Stage
              raw={original(entry)}
              processed={png(data.preview!)}
              mode={mode}
              point={point}
              move={move}
              zoom={zoom}
              setZoom={setZoom}
              aspect={data.width / data.height}
            />
          )}
        </Probe>
        <Choices
          values={["view", "split", "lens"] as const}
          current={mode}
          onSelect={(v) => {
            setMode(v);
            move(origin);
          }}
          label={(v) => t(`optics.${v}`)}
        />
        <Choices
          values={[1, 2, 4, 8]}
          current={zoom}
          onSelect={setZoom}
          label={(v) => (mode === "lens" ? v * 2 : v) + "×"}
        />
        <Txt v="footnote" color={th.c.text2}>
          {t("optics.drag")}
        </Txt>
        <Button title={t("optics.reset")} kind="plain" onPress={reset} />
      </Card>
      <Card style={styles.stack}>
        <SectionTitle>{t("optics.layer")}</SectionTitle>
        <Choices
          values={Object.values(ExploreOpticsLayer)}
          current={layer}
          onSelect={setLayer}
          label={label}
        />
        <Txt strong>{t("optics.light")}</Txt>
        <Choices
          values={[-2, -1, 0, 1, 2]}
          current={light}
          onSelect={setLight}
          label={(v) => 100 + v * 20 + "%"}
        />
        <Txt strong>{t("optics.defocus")}</Txt>
        <Choices values={[0, 1, 2, 3]} current={defocus} onSelect={setDefocus} />
        <Txt v="footnote" color={th.c.text2}>
          {t("optics.preview")}
        </Txt>
      </Card>
    </>
  );
}

const clamp = (v: number) => Math.min(1, Math.max(-1, v));
function createPan(
  limitX: number,
  limitY: number,
  move: React.Dispatch<React.SetStateAction<typeof origin>>,
  pinch: { current: number },
  setZoom: React.Dispatch<React.SetStateAction<number>>,
) {
  let previous = origin;
  return PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => g.numberActiveTouches>=2,
    onMoveShouldSetPanResponder: (_, g) => g.numberActiveTouches>=2 || (!!(limitX || limitY) && Math.hypot(g.dx, g.dy) > 3),
    onPanResponderGrant: () => {
      previous = origin;
      pinch.current=0;
    },
    onPanResponderMove: (e, g) => {
      const [a,b] = e.nativeEvent.touches;
      if(a && b) {
        const distance=Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY);
        const ratio=pinch.current ? distance/pinch.current : 1;
        if (!pinch.current || ratio>1.32 || ratio<0.76) {
          pinch.current=distance;
          if(ratio!==1)setZoom(z=>Math.min(8,Math.max(1,z*(ratio>1?2:0.5))));
        }
        previous={x:g.dx,y:g.dy};
        return;
      }
      pinch.current=0;
      const dx = g.dx - previous.x;
      const dy = g.dy - previous.y;
      previous = { x: g.dx, y: g.dy };
      move((current) => ({
        x: limitX ? clamp(current.x + dx / limitX) : 0,
        y: limitY ? clamp(current.y + dy / limitY) : 0,
      }));
    },
  });
}

function Stage({
  raw,
  processed,
  mode,
  point,
  move,
  zoom,
  setZoom,
  aspect,
}: {
  raw: string;
  processed: string;
  mode: ViewMode;
  point: typeof origin;
  move: React.Dispatch<React.SetStateAction<typeof origin>>;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  aspect: number;
}) {
  const th = useTheme();
  const { t } = useTranslation();
  const [size, setSize] = useState(0);

  const lens = mode === "lens";
  const magnification = lens ? zoom * 2 : zoom;
  const w = Math.min(1, aspect) * size,
    h = Math.min(1, 1 / aspect) * size;
  const limitX = (lens ? w : Math.max(0, w * zoom - size)) / 2;
  const limitY = (lens ? h : Math.max(0, h * zoom - size)) / 2;
  const pinch=useMemo(()=>({current:0}),[]);
  const pan = useMemo(() => createPan(limitX, limitY, move,pinch,setZoom), [limitX, limitY, move,pinch,setZoom]);
  const x = limitX * point.x,
    y = limitY * point.y;
  const radius = size / 4;
  function image(uri: string) {
    const side = size * magnification;
    return (
      <Image
        resizeMode="contain"
        source={{ uri }}
        style={{
          position: "absolute",
          width: side,
          height: side,
          start: lens ? radius - side / 2 - x * magnification : (size - side) / 2 + x,
          top: lens ? radius - side / 2 - y * magnification : (size - side) / 2 + y,
        }}
      />
    );
  }
  return (
    <View
      {...pan.panHandlers}
      onLayout={(event) => setSize(event.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={t("optics.pan")}
      accessibilityActions={["left", "right", "up", "down"].map((name) => ({
        name,
        label: t(`optics.${name}`),
      }))}
      onAccessibilityAction={({ nativeEvent: { actionName: a } }) =>
        move({
          x: clamp(point.x + (a === "left" ? -0.25 : a === "right" ? 0.25 : 0)),
          y: clamp(point.y + (a === "up" ? -0.25 : a === "down" ? 0.25 : 0)),
        })
      }
      style={[
        styles.well,
        { backgroundColor: th.c.specimen, borderRadius: th.radius.well, direction: "ltr" },
      ]}
    >
      {lens ? (
        <>
          <Image source={{ uri: raw }} resizeMode="contain" style={StyleSheet.absoluteFill} />
          <View
            style={{
              position: "absolute",
              start: radius + x,
              top: radius + y,
              width: radius * 2,
              height: radius * 2,
              borderRadius: radius,
              overflow: "hidden",
              backgroundColor: th.c.specimen,
            }}
          >
            {image(processed)}
            <View
              style={[
                StyleSheet.absoluteFill,
                { borderRadius: radius, borderColor: th.c.onSpecimen, borderWidth: 2 },
              ]}
            />
          </View>
        </>
      ) : (
        <>
          {image(processed)}
          {mode === "split" && (
            <View
              style={{
                position: "absolute",
                start: 0,
                top: 0,
                width: "50%",
                height: size,
                overflow: "hidden",
                borderEndWidth: 2,
                borderColor: th.c.onSpecimen,
                backgroundColor: th.c.specimen,
              }}
            >
              {image(raw)}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  row: { gap: space.sm },
  well: { width: "100%", aspectRatio: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
