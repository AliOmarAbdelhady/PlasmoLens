import type { RoomAnswer, RoomState } from "@plasmolens/domain";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, Maximize, Minimize, Radio, Trophy, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { VerdictIcon } from "@/components/Icons";
import { PageHeader } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { useRoom } from "@/lib/useRoom";
import "@/live.css";

function RouteView() {
  // Preserve leading zeroes even when the router parses a numeric query value.
  const code = new URLSearchParams(window.location.search).get("code") ?? "";
  return <Live key={code} code={code} />;
}

export const Route = createFileRoute("/live")({ component: RouteView });
type Session = ReturnType<typeof useRoom>;

function Entry({ code, session }: { code: string; session: Session }) {
  const { t } = useTranslation();
  const [digits, setDigits] = useState(/^\d{6}$/.test(code) ? code : "");
  const [name, setName] = useState("");
  return <>
    <PageHeader title={t("live.title")} sub={t("live.intro")} />
    <div className="mx-auto -mt-6 grid max-w-6xl gap-5 px-4 sm:px-6 md:grid-cols-2">
      {session.error && <ErrorNotice reason={session.error} />}
      {session.resume && <Button className="md:col-span-2"
        onClick={() => session.resume && session.enter(session.resume)}>{t("live.retry")}</Button>}
      {session.connecting ? <div className="live-panel text-center md:col-span-2">
        <p role="status">{t(session.offline ? "live.reconnecting" : "live.connecting")}</p>
        <Button variant="ghost" onClick={session.leave}>{t("common.cancel")}</Button>
      </div> : <>
        <form className="live-panel space-y-4" onSubmit={(event) => {
          event.preventDefault();
          session.enter({ type: "join", code: digits, name: name.trim() });
        }}>
          <h2 className="flex items-center gap-2 text-title-2 font-bold"><Users aria-hidden />{t("live.join")}</h2>
          <label className="block font-semibold">{t("live.code")}
            <input required dir="ltr" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
              value={digits} className="live-field font-mono tracking-widest"
              onChange={(e) => setDigits(e.target.value.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/\D/g, ""))} />
          </label>
          <label className="block font-semibold">{t("live.name")}
            <input required dir="auto" autoComplete="nickname" maxLength={24} aria-describedby="public-name"
              className="live-field" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <p id="public-name" className="text-subhead text-ink-2">{t("live.public")}</p>
          <Button size="lg" className="w-full" disabled={!name.trim() || digits.length !== 6}>{t("live.join")}</Button>
        </form>
        <section className="live-panel space-y-4">
          <h2 className="flex items-center gap-2 text-title-2 font-bold"><Radio aria-hidden />{t("live.host")}</h2>
          <p className="text-ink-2">{t("live.hostHint")}</p>
          <Button variant="secondary" size="lg" onClick={() => session.enter({ type: "host" })}>{t("live.host")}</Button>
        </section>
      </>}
    </div>
  </>;
}

function ErrorNotice({ reason }: { reason: string }) {
  const { t } = useTranslation();
  return <p role="alert" className="rounded-control bg-warn-wash p-4 text-warn md:col-span-2">
    {t(`live.errors.${reason}`, { defaultValue: t("live.failed") })}
  </p>;
}

function Invite({ code }: { code: string }) {
  const { t } = useTranslation();
  const [copy, setCopy] = useState<"ready" | "copied" | "manual">("ready");
  const site = useQuery({
    queryKey: ["booth-site"],
    queryFn: async (): Promise<string> => {
      const response = await fetch("/api/v1/booth/site");
      if (!response.ok) throw new Error();
      return (await response.json()).origin;
    },
    retry: false,
  });
  const url = new URL(`/live?code=${code}`, site.data || location.origin);
  return <div className="grid justify-items-center gap-2 text-center">
    <h2 className="text-title-1 font-bold">{t("live.scan")}</h2>
    <img className="live-qr rounded-well" alt={t("live.scan")} src={`/api/v1/rooms/${code}/qr.png`} />
    <span className="font-mono text-display font-semibold tracking-widest" dir="ltr">{code}</span>
    <Button variant="secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(url.href); setCopy("copied"); }
      catch { setCopy("manual"); }
    }}><Copy size={18} aria-hidden />{t(copy === "copied" ? "live.copied" : "live.copy")}</Button>
    {copy === "manual" && <input readOnly aria-label={t("live.manual")} className="live-field" dir="ltr"
      onFocus={(e) => e.target.select()} value={url.href} />}
    {["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(url.hostname) &&
      <p className="text-subhead text-warn">{t("live.local")}</p>}
  </div>;
}

const options: RoomAnswer[] = ["Parasitized", "Uninfected", "unsure"];

// https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/load_event — enable answers after load.
// https://react.dev/learn/preserving-and-resetting-state — reset readiness for each keyed cell.
function Cell({ room, session, host }: { room: RoomState; session: Session; host: boolean }) {
  const { t } = useTranslation();
  const [image, setImage] = useState<"loading" | "ready" | "failed">("loading");
  const label = (value: RoomAnswer) => t(value === "unsure" ? "learn.unsure" : `decision.${value}`);
  const reveal = room.phase === "reveal";
  return <div className="grid gap-3 text-center">
    <h2 className="text-title-2 font-bold" aria-live="polite">
      {t("live.cell", { round: room.round, total: room.total })}
    </h2>
    <div className="specimen grid place-items-center overflow-hidden rounded-well">
      {image === "failed" ? <div className="space-y-3 p-5 text-on-specimen">
        <p>{t("live.missing")}</p>
        <Button variant="secondary" onClick={() => setImage("loading")}>{t("live.retry")}</Button>
      </div> : room.file && <img alt={t("live.image")} className="live-cell pixelated object-contain"
        onLoad={() => setImage("ready")} onError={() => setImage("failed")} src={`/demo/${encodeURIComponent(room.file)}`} />}
    </div>
    {reveal && room.label ? <>
      <div role="status">
        <p className="text-title-2 font-bold">{t("learn.truth", { label: label(room.label) })}</p>
        {room.decision && <p>{t("live.model", { label: label(room.decision) })}</p>}
      </div>
      <ul className="grid grid-cols-3 gap-1 text-subhead">
        {options.map(choice => <li key={choice} className="rounded-well bg-ground p-2 wrap-anywhere">
          {label(choice)}<strong className="block text-title-2">{room.counts?.[choice] ?? 0}</strong>
        </li>)}
      </ul>
      {!host && <p>{room.answer ? t("learn.locked", { label: label(room.answer) }) : t("live.missed")}
        {room.answer && <> · {t(room.answer === room.label ? "learn.right" : "learn.wrong")}</>}</p>}
    </> : <>
      <p className="text-title-3 font-semibold">{t("live.prompt")}</p>
      {host ? <p role="status">{t("live.votes", { n: room.answered })}</p> :
        room.answer ? <p role="status" className="flex items-center justify-center gap-2 font-semibold text-accent">
          <Check aria-hidden />{t("learn.locked", { label: label(room.answer) })}
        </p> : <div className="grid gap-2 sm:grid-cols-2">
          {options.map(answer => <Button key={answer} disabled={session.busy || image !== "ready"}
            size="lg" variant={answer === "unsure" ? "ghost" : "secondary"}
            className={answer === "unsure" ? "sm:col-span-2" : answer === "Parasitized" ? "text-para" : "text-uninf"}
            onClick={() => session.send({ type: "answer", answer })}>
            {answer !== "unsure" && <VerdictIcon decision={answer} />}{label(answer)}
          </Button>)}
        </div>}
    </>}
    {!host && (room.answer || reveal) && <p className="text-ink-2">
      {t(!reveal ? "live.wait" : room.round === room.total ? "live.results" : "live.next")}
    </p>}
  </div>;
}

function Board({ room, name }: { room: RoomState; name: string }) {
  const { t } = useTranslation();
  const lobby = room.phase === "lobby";
  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  const ranks = new Map<number, number>();
  sorted.forEach(({ score }, index) => { if (!ranks.has(score)) ranks.set(score, index + 1); });
  const me = sorted.find(player => player.name === name);
  return <section className="live-panel min-w-0">
    <h2 className="flex items-center gap-2 text-title-2 font-bold">
      {lobby ? <Users aria-hidden /> : <Trophy aria-hidden />}
      {t(lobby ? "live.players" : room.phase === "finished" ? "live.final" : "live.board")}
    </h2>
    <div className="my-3 flex flex-wrap justify-between gap-2 text-ink-2">
      <span role="status">{t("live.connected", { n: sorted.filter(p => p.connected).length })}</span>
      {me && !lobby && <strong className="text-accent">{t("live.you")} · {me.score} / {room.total}</strong>}
    </div>
    {!sorted.length && <p>{t("live.empty")}</p>}
    <ol className="relative max-h-[58dvh] divide-y divide-rule overflow-y-auto">
      {sorted.map(player => <li key={player.name} className="flex items-center gap-3 py-3">
        {!lobby && <span className="w-8 shrink-0 text-center font-mono text-ink-2">{ranks.get(player.score)}</span>}
        <bdi className="min-w-0 font-semibold wrap-anywhere">{player.name}</bdi>
        {name === player.name && <span className="text-subhead text-accent">{t("live.you")}</span>}
        {!player.connected && <span className="text-footnote text-ink-2">{t("live.offline")}</span>}
        {!lobby && <strong className="ms-auto font-mono"><span className="sr-only">{t("live.points")} </span>{player.score}</strong>}
      </li>)}
    </ol>
  </section>;
}

function Controls({ room, session }: { room: RoomState; session: Session }) {
  const { t } = useTranslation();
  const start = room.phase === "lobby" || room.phase === "finished";
  const question = room.phase === "question";
  const title = start ? (room.phase === "lobby" ? "live.start" : "live.restart") :
    question ? "learn.reveal" : room.round === room.total ? "learn.finish" : "learn.next";
  return <Button size="lg" className="w-full" disabled={session.busy || (start && !room.players.some(p => p.connected))}
    onClick={() => session.send({ type: start ? "start" : question ? "reveal" : "next" })}>{t(title)}</Button>;
}

export function Live({ code }: { code: string }) {
  const { t } = useTranslation();
  const session = useRoom(code);
  const { room, member } = session;
  const stage = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  if (!room || !member) return <Entry code={code} session={session} />;
  const host = member.role === "host";
  const finished = room.phase === "finished";
  return <div className="live-stage" ref={stage}>
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <h1 className="me-auto text-title-2 font-bold">{t("live.title")} · <bdi dir="ltr">{room.code}</bdi></h1>
      {host && document.fullscreenEnabled && <Button variant="secondary" onClick={() => {
        void (full ? document.exitFullscreen() : stage.current?.requestFullscreen())?.catch(() => {});
      }}>
        {full ? <Minimize size={18} aria-hidden /> : <Maximize size={18} aria-hidden />}
        {t(full ? "live.exit" : "live.project")}
      </Button>}
      {host && !finished ?
        <Button variant="danger" disabled={session.busy} onClick={() => {
          if (window.confirm(t("live.confirm"))) session.send({ type: "end" });
        }}>{t("live.end")}</Button> :
        <Button variant="ghost" onClick={session.leave}>{t("live.leave")}</Button>}
    </div>
    {session.error && <ErrorNotice reason={session.error} />}
    {session.offline && <p className="mb-3 text-warn" role="status">{t("live.reconnecting")}</p>}
    <div className={finished ? "mx-auto grid max-w-3xl gap-4" : "grid items-start gap-4 md:grid-cols-[3fr_2fr]"}>
      {!finished && <section className="live-panel grid min-w-0 gap-4">
        {room.phase === "lobby" ? host ? <Invite code={room.code} /> :
          <h2 className="text-title-2 font-semibold" role="status">{t("live.lobby")}</h2> :
          <Cell key={room.round + "-" + room.file} room={room} session={session} host={host} />}
        {host && <Controls room={room} session={session} />}
      </section>}
      <Board room={room} name={host ? "" : member.name} />
      {finished && host && <Controls room={room} session={session} />}
    </div>
    {full && <p className="mt-3 text-subhead text-ink-2">{t("disclaimer.title")}</p>}
  </div>;
}
