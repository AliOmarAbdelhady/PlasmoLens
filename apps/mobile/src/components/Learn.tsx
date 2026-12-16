// https://reactnative.dev/docs/share — include the code and URL in message on both platforms.
// https://react.dev/learn/updating-arrays-in-state — append answers immutably.
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Image, Share, TextInput, View } from "react-native";
import type { HistoryEntry } from "@plasmolens/domain";
import { SITE_URL } from "@/lib/api";
import {
  deck,
  labels,
  loadProgress,
  loadTeaching,
  normalizeCode,
  practiceOrder,
  saveProgress,
  topics,
  type Cell,
  type Label,
  type Topic,
} from "@/lib/learn";
import { space, useTheme } from "@/lib/theme";
import { Button, Card, Row, SectionTitle, Txt } from "./ui";

const stack = { gap: space.md };
const randomCode = () => String(100000 + Math.floor(Math.random() * 900000));

export function Learn({ tool }: { tool: string }) {
  if (tool === "academy") return <Academy />;
  return <Teaching key={tool} live={tool === "live"} />;
}

const examples = {
  border: ["cell_mask", "eroded_mask"],
  stain: ["enhanced", "purple_mask"],
  noise: ["purple_mask", "opened_mask"],
  model: ["original", "components"],
} as const;

function LessonImages({ topic }: { topic: Topic }) {
  const { t } = useTranslation();
  const { c, radius } = useTheme();
  const [sample, setSample] = useState<HistoryEntry>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function load() {
    setBusy(true);
    try {
      const { trainingExample } = await import("@/lib/sample");
      setSample(await trainingExample());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return sample ? (
    <Row style={{ alignItems: "flex-start" }}>
      {examples[topic].map((k) => {
        const step = sample.result.steps?.find((s) => s.key === k);
        return (
          <View key={k} style={{ flex: 1, gap: space.xs }}>
            {step && (
              <Image
                source={{ uri: "data:image/png;base64," + step.png_base64 }}
                resizeMode="contain"
                style={{ width: "100%", aspectRatio: 1, backgroundColor: c.specimen, borderRadius: radius.thumb }}
              />
            )}
            <Txt v="footnote">{t("steps." + k + ".name")}</Txt>
          </View>
        );
      })}
    </Row>
  ) : (
    <Button
      title={t(error ? "learn.retry" : "lab.stages")}
      kind="secondary"
      onPress={() => void load()}
      disabled={busy}
      busy={busy}
    />
  );
}

function Academy() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const [progress, setProgress] = useState(loadProgress);
  const [saved, setSaved] = useState(true);
  const [topic, setTopic] = useState<Topic>();
  const [answer, setAnswer] = useState<boolean>();
  const recommended = practiceOrder(progress)[0];

  function open(next?: Topic) {
    setTopic(next);
    setAnswer(undefined);
  }

  function submit(id: Topic, correct: boolean) {
    const { hits, attempts } = progress[id];
    const next = { ...progress, [id]: { hits: hits + Number(correct), attempts: attempts + 1 } };
    setProgress(next);
    setSaved(saveProgress(next));
    setAnswer(correct);
  }

  const status = (
    <Txt v="footnote" color={saved ? c.text2 : c.warn}>
      {t(saved ? "learn.saved" : "learn.unsaved")}
    </Txt>
  );
  if (!topic)
    return (
      <>
        <View style={stack}>
          <SectionTitle>{t("learn.academy")}</SectionTitle>
          {status}
        </View>
        {topics.map((id) => {
          const stats = progress[id];
          return (
            <Card key={id} style={stack}>
              <Row>
                <Txt v="subhead" color={c.text2} style={{ flex: 1 }}>
                  {stats.attempts ? t("learn.correct", stats) : t("learn.new")}
                </Txt>
                {id === recommended && (
                  <Txt v="footnote" color={c.accent} strong>
                    {t("learn.recommend")}
                  </Txt>
                )}
              </Row>
              <Button
                title={t(`learn.${id}.title`)}
                kind={id === recommended ? "primary" : "secondary"}
                onPress={() => open(id)}
              />
            </Card>
          );
        })}
        <Button kind="plain" title={t("lab.assessment")} onPress={() => router.push("/tool/challenge")} />
      </>
    );

  const key = `learn.${topic}`;
  const choices = (progress[topic].attempts + topics.indexOf(topic)) % 2 ? [false, true] : [true, false];
  return (
    <>
      <Card style={stack}>
        <Txt color={c.accent} strong>
          {t(`${key}.title`)}
        </Txt>
        <SectionTitle>{t(`${key}.question`)}</SectionTitle>
        {answer === undefined ? (
          choices.map((correct) => (
            <Button
              key={String(correct)}
              kind="secondary"
              title={t(`${key}.${correct ? "yes" : "no"}`)}
              onPress={() => submit(topic, correct)}
            />
          ))
        ) : (
          <>
            <Txt accessibilityLiveRegion="polite" color={answer ? c.accent : c.warn} strong>
              {t(answer ? "learn.right" : "learn.wrong")}
            </Txt>
            <Txt strong>{t(`${key}.yes`)}</Txt>
            <LessonImages topic={topic} />
            <Txt>{t(`${key}.reason`)}</Txt>
            <Txt color={c.text2} v="subhead">
              {t("learn.correct", progress[topic])}
            </Txt>
            <Button
              title={t(progress[recommended].attempts ? "learn.practice" : "learn.continue")}
              onPress={() => open(recommended)}
            />
          </>
        )}
        <Button kind="plain" title={t("learn.lessons")} onPress={() => open()} />
      </Card>
      {status}
    </>
  );
}

function Teaching({ live }: { live: boolean }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const data = useQuery({ queryKey: ["teaching"], queryFn: loadTeaching, staleTime: Infinity, retry: 1 });
  if (data.isPending) return <ActivityIndicator accessibilityLabel={t("common.loading")} />;
  if (!data.data)
    return (
      <Card style={stack}>
        <Txt color={c.danger} accessibilityRole="alert">
          {t("mobile.demoUnavailable")}
        </Txt>
        <Button title={t("learn.retry")} onPress={() => void data.refetch()} />
      </Card>
    );
  return (
    <Lobby
      key={code}
      live={live}
      cells={data.data}
      initial={typeof code === "string" ? normalizeCode(code) : ""}
    />
  );
}

type Session = { code: string; host: boolean; round: number };
function Lobby({ cells, initial, live }: { cells: Cell[]; initial: string; live: boolean }) {
  const { t } = useTranslation();
  const th = useTheme();
  const [input, setInput] = useState(initial);
  const [session, setSession] = useState<Session>();
  const [playing, setPlaying] = useState<Cell[]>();
  const [error, setError] = useState(false);
  const valid = /^\d{6}$/.test(input);

  function startLevel(hard: boolean | null) {
    const ordered = cells
      .slice()
      .sort((a, b) => Math.abs(a.probability_parasitized - 0.5) - Math.abs(b.probability_parasitized - 0.5));
    const half = Math.max(5, Math.floor(ordered.length / 2));
    setPlaying(
      deck(hard === null ? ordered : hard ? ordered.slice(0, half) : ordered.slice(-half), randomCode(), 0),
    );
  }
  function leave() {
    setSession(undefined);
    setPlaying(undefined);
    setError(false);
  }

  const round = session && t("learn.round", { round: session.round + 1, code: session.code });
  if (playing)
    return (
      <>
        {session && (
          <Txt strong color={th.c.accent}>
            {round}
          </Txt>
        )}
        <Game
          cells={playing}
          live={live}
          onFinish={() => {
            setPlaying(undefined);
            if (session) setSession({ ...session, round: session.round + 1 });
          }}
        />
        {live && <Button kind="plain" title={t("learn.leave")} onPress={leave} />}
      </>
    );

  const method = (
    <Txt v="footnote" color={th.c.text2}>
      {t("learn.method")}
    </Txt>
  );
  if (!live)
    return (
      <>
        <Card style={stack}>
          <SectionTitle>{t("learn.challenge")}</SectionTitle>
          <Txt>{t("learn.intro")}</Txt>
          <Button title={t("learn.easy")} onPress={() => startLevel(false)} />
          <Button kind="secondary" title={t("learn.mixed")} onPress={() => startLevel(null)} />
          <Button kind="secondary" title={t("learn.hard")} onPress={() => startLevel(true)} />
          <Txt color={th.c.text2} v="footnote">
            {t("learn.level")}
          </Txt>
        </Card>
        {method}
      </>
    );

  if (session)
    return (
      <>
        <Card style={stack}>
          <Txt color={th.c.text2} v="subhead">
            {t("learn.room")}
          </Txt>
          <Txt mono selectable v="largeTitle">
            {session.code}
          </Txt>
          {session.host && (
            <Image
              source={{ uri: SITE_URL + "/api/v1/invite/" + session.code + ".png" }}
              accessibilityLabel={t("learn.room") + " " + session.code}
              resizeMode="contain"
              style={{ width: 164, height: 164, alignSelf: "center" }}
            />
          )}
          <Txt>{t(session.host ? "learn.cue" : "learn.wait")}</Txt>
          {session.host && (
            <Button
              kind="secondary"
              title={t("learn.share")}
              onPress={() => {
                const url = `plasmolens:///tool/live?code=${session.code}`;
                void Share.share({ message: t("learn.invite", { code: session.code, url }) }).catch(() =>
                  setError(true),
                );
              }}
            />
          )}
          {error && <Txt color={th.c.warn}>{t("learn.failed")}</Txt>}
          <Button
            title={t("learn.start", { round: session.round + 1 })}
            onPress={() => setPlaying(deck(cells, session.code, session.round))}
          />
          <Button kind="plain" title={t("learn.leave")} onPress={leave} />
        </Card>
        {method}
      </>
    );

  return (
    <>
      <Card style={stack}>
        <Txt>{t("learn.live")}</Txt>
        <Button title={t("learn.host")} onPress={() => setSession({ code: randomCode(), host: true, round: 0 })} />
      </Card>
      <Card style={stack}>
        <Txt strong>{t("learn.code")}</Txt>
        <TextInput
          value={input}
          onChangeText={(value) => setInput(normalizeCode(value))}
          accessibilityLabel={t("learn.code")}
          keyboardType="number-pad"
          maxLength={6}
          style={[
            th.type.title2,
            {
              minHeight: th.minTarget,
              borderRadius: th.radius.field,
              color: th.c.text,
              backgroundColor: th.c.ground,
              textAlign: "center",
            },
          ]}
        />
        {!!input && !valid && (
          <Txt v="footnote" color={th.c.warn}>
            {t("learn.invalid")}
          </Txt>
        )}
        <Button
          title={t("learn.join")}
          disabled={!valid}
          kind="secondary"
          onPress={() => setSession({ code: input, host: false, round: 0 })}
        />
      </Card>
      {method}
    </>
  );
}

function Game({ cells, live, onFinish }: { cells: Cell[]; live: boolean; onFinish: () => void }) {
  const { t } = useTranslation();
  const { c, radius } = useTheme();
  const [answers, setAnswers] = useState<(Label | "unsure")[]>([]);
  const [pick, setPick] = useState<Label | "unsure">();
  const [revealed, setRevealed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const cell = cells[answers.length];
  const scored = revealed && pick ? [...answers, pick] : answers;
  const you = scored.filter((a, i) => a === cells[i].label).length;
  const ai = scored.filter((_, i) => cells[i].decision === cells[i].label).length;
  const score = t("learn.score", { you, ai });

  if (!cell)
    return (
      <Card style={stack}>
        <Txt color={c.text2}>{t("learn.done")}</Txt>
        <SectionTitle>{t(you === ai ? "learn.tie" : you > ai ? "learn.win" : "learn.loss")}</SectionTitle>
        <Txt v="title1" color={c.accent}>
          {score}
        </Txt>
        {live && <Txt>{t("learn.compare")}</Txt>}
        <Button title={t(live ? "learn.nextRound" : "learn.again")} onPress={onFinish} />
      </Card>
    );

  const n = answers.length + 1;
  const number = t("learn.cell", { n });
  return (
    <>
      <Row style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
        <Txt color={c.text2} v="subhead">
          {number}
        </Txt>
        <Txt strong color={c.accent}>
          {score}
        </Txt>
      </Row>
      <Row style={{ gap: space.xs }}>
        {cells.map((item, i) => (
          <View
            key={item.file}
            style={{
              flex: 1,
              height: space.xs,
              borderRadius: radius.capsule,
              backgroundColor: scored[i] ? (scored[i] === item.label ? c.accent : c.warn) : c.track,
            }}
          />
        ))}
      </Row>
      {failed ? (
        <Button
          title={t("learn.retry")}
          onPress={() => {
            setAttempt(attempt + 1);
            setFailed(false);
          }}
        />
      ) : (
        <View
          style={{
            height: 210,
            backgroundColor: c.specimen,
            borderRadius: radius.well,
            overflow: "hidden",
            justifyContent: "center",
          }}
        >
          <Image
            key={cell.file + attempt}
            accessibilityLabel={number}
            accessible
            resizeMode="contain"
            style={{ position: "absolute", inset: 0 }}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            source={{ uri: `${SITE_URL}/demo/${encodeURIComponent(cell.file)}` }}
          />
          {!loaded && <ActivityIndicator color={c.onSpecimen} />}
        </View>
      )}
      {!pick ? (
        <View style={stack}>
          <SectionTitle>{t("learn.guess")}</SectionTitle>
          {labels.map((label) => (
            <Button
              key={label}
              kind="secondary"
              disabled={!loaded}
              title={t(`decision.${label}`)}
              onPress={() => {
                setPick(label);
                setRevealed(!live);
              }}
            />
          ))}
          <Button
            kind="plain"
            title={t("learn.unsure")}
            disabled={!loaded}
            onPress={() => {
              setPick("unsure");
              setRevealed(!live);
            }}
          />
        </View>
      ) : (
        <Card style={stack}>
          <Txt v="subhead" color={c.text2}>
            {t("learn.locked", { label: pick === "unsure" ? t("learn.unsure") : t(`decision.${pick}`) })}
          </Txt>
          {!revealed ? (
            <Button title={t("learn.reveal")} onPress={() => setRevealed(true)} />
          ) : (
            <>
              <Txt accessibilityLiveRegion="polite" strong color={pick === cell.label ? c.accent : c.warn}>
                {t(pick === cell.label ? "learn.right" : "learn.wrong")}
              </Txt>
              <Txt strong>{t("learn.truth", { label: t(`decision.${cell.label}`) })}</Txt>
              <Txt v="subhead">
                {t("learn.prediction", {
                  label: t(`decision.${cell.decision}`),
                  p: (cell.probability_parasitized * 100).toFixed(1),
                })}
              </Txt>
              <Txt v="subhead">
                {t("learn.measurements", { spots: cell.n_spots, area: (cell.spot_area_ratio * 100).toFixed(2) })}
              </Txt>
              <Txt color={c.text2} v="footnote">
                {t("learn.context")}
              </Txt>
              <Button
                title={t(n === cells.length ? "learn.finish" : "learn.next")}
                onPress={() => {
                  setAnswers(scored);
                  setPick(undefined);
                  setRevealed(false);
                  setLoaded(false);
                }}
              />
            </>
          )}
        </Card>
      )}
    </>
  );
}
