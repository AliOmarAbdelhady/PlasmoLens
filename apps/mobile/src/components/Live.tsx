// https://reactnative.dev/docs/network — React Native supplies the WebSocket API.
// https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API/Writing_WebSocket_client_applications
// Send after open. Reattach with the server-issued seat on a connection loss.
import type {RoomCommand,RoomMessage,RoomState,RoomWelcome,RoomAnswer} from "@plasmolens/domain";
import { useLocalSearchParams } from "expo-router";
import {useState,useRef,useEffect} from "react";
import { Alert, Image, Share, TextInput } from "react-native";
import {useTranslation} from "react-i18next";
import {useQuery} from "@tanstack/react-query";
import {SITE_URL} from "@/lib/api";
import {normalizeCode} from "@/lib/learn";
import {useTheme,space} from "@/lib/theme";
import {Button,Card,Txt,SectionTitle,Row} from "./ui";
import {Learn} from "./Learn";

type Login=Extract<RoomCommand,{type:"host"|"join"}>;
const choices:RoomAnswer[]=["Parasitized","Uninfected","unsure"];

function useLive(){
  const [login,enter]=useState<Login>();
  const [member,seat]=useState<RoomWelcome>();
  const [state,update]=useState<RoomState>();
  const [error,fail]=useState("");
  const [waiting,wait]=useState(false);
  const socket=useRef<WebSocket|null>(null);
  function leave(){
    enter(undefined);seat(undefined);update(undefined);wait(false);fail("");
  }
  useEffect(()=>{
    if(!login)return;
    let request:RoomCommand=login;
    let disposed=false;
    let attempts=0;
    let timer:ReturnType<typeof setTimeout>;
    function open(){
      if(disposed)return;
      const client=new WebSocket(SITE_URL.replace(/^http/,"ws")+"/api/v1/rooms");
      socket.current=client;
      timer=setTimeout(()=>client.close(),20000);
      client.onopen=()=>{if(!disposed)client.send(JSON.stringify(request));};
      client.onmessage=({data})=>{
        if(disposed)return;
        let msg:RoomMessage;
        try { msg=JSON.parse(String(data)); }catch{client.close();return;}
        if(msg.type==="welcome"){
          seat(msg);request={type:"resume",code:msg.code,token:msg.token};
        }else if(msg.type==="state"){
          clearTimeout(timer); attempts=0;update(msg);wait(false);fail("");
        }else if(msg.type==="error"){
          if(request.type!=="resume"||["Session expired","Room closed","Room not found"].includes(msg.message)){
            disposed=true;clearTimeout(timer);client.close();leave();
          }
          wait(false);fail(msg.message);
        }
      };
      client.onclose=()=>{
        clearTimeout(timer);
        if(disposed)return;
        if(request.type==="resume"&&attempts<5){
          wait(true);fail("reconnecting");timer=setTimeout(open,500*2**attempts++);
        }else{leave();fail("failed");}
      };
    }
    open();
    return ()=>{disposed=true;clearTimeout(timer);socket.current?.close();socket.current=null;};
  },[login]);
  function send(cmd:RoomCommand){
    if(socket.current?.readyState!==WebSocket.OPEN||waiting)return;
    wait(true);socket.current.send(JSON.stringify(cmd));
  }
  return {enter,login,member,state,error,leave,waiting,send};
}

export function Live(){
  const {t}=useTranslation();
  const th=useTheme();
  const {code:initial}=useLocalSearchParams<{code?:string}>();
  const [name,setName]=useState("");
  const [code,setCode]=useState(normalizeCode(initial??""));
  // Only the manual invite QR uses plasmolens:///tool/live?code=...
  // Server-backed invites go to the public /live route in the browser.
  const [manual,setManual]=useState(()=>/^\d{6}$/.test(code));
  const [page,turn]=useState(0);
  const {enter,login,member,state:s,error,leave,waiting,send}=useLive();
  const site=useQuery({queryKey:["booth-origin"],enabled:member?.role==="host",queryFn:async()=>{
    const response=await fetch(SITE_URL+"/api/v1/booth/site");
    if(!response.ok)throw new Error("Unavailable");
    return (await response.json() as {origin:string}).origin;
  }});
  const input=[th.type.body,{minHeight:th.minTarget,paddingHorizontal:space.md,borderRadius:th.radius.field,backgroundColor:th.c.ground,color:th.c.text}];
  const stack={gap:space.md};
  const problem=error?<Txt accessibilityRole="alert" color={th.c.warn}>{t(error==="reconnecting"?"live.reconnecting":"live.errors."+error,{defaultValue:t("live.failed")})}</Txt>:null;
  if(manual)return <><Button kind="plain" title={t("live.leave")} onPress={()=>setManual(false)}/><Learn tool="live"/></>;
  if(!login)return <>
    <Card style={stack}>
      <SectionTitle>{t("live.join")}</SectionTitle>
      <Txt v="subhead">{t("live.public")}</Txt>
      <TextInput accessibilityLabel={t("live.name")} placeholder={t("live.name")} placeholderTextColor={th.c.text2} value={name} maxLength={24} onChangeText={setName} style={input}/>
      <TextInput accessibilityLabel={t("live.code")} placeholder={t("live.code")} placeholderTextColor={th.c.text2} keyboardType="number-pad" value={code} maxLength={6} onChangeText={v=>setCode(normalizeCode(v))} style={input}/>
      {problem}
      <Button title={t("live.join")} disabled={!name.trim()||!/^\d{6}$/.test(code)} onPress={()=>enter({type:"join",code,name:name.trim()})}/>
    </Card>
    <Card style={stack}>
      <Txt v="subhead">{t("live.hostHint")}</Txt>
      <Button title={t("live.host")} kind="secondary" onPress={()=>enter({type:"host"})}/>
    </Card>
    <Button title={t("lab.manual")} kind="plain" onPress={()=>setManual(true)}/>
  </>;
  if(!s||!member)return <><Txt>{t("live.connecting")}</Txt><Button title={t("common.cancel")} onPress={leave}/></>;
  const host=member.role==="host";
  const origin=site.data??SITE_URL;
  const link=origin+"/live?code="+s.code;
  const revealed=s.phase==="reveal";
  const final=s.phase==="finished";
  const lobby=s.phase==="lobby";
  const label=(a:RoomAnswer)=>t(a==="unsure"?"learn.unsure":"decision."+a);
  const list=s.players.slice(page*6,page*6+6);
  return <>
    <Row style={{justifyContent:"space-between",flexWrap:"wrap"}}>
      <Txt mono strong>{s.code}</Txt>
      <Txt v="footnote">{t("live.connected",{n:s.players.filter(p=>p.connected).length})}</Txt>
      <Button title={t("live.leave")} kind="plain" onPress={()=>{turn(0);leave();}}/>
    </Row>
    {problem}
    {host && lobby && <Card style={stack}>
      <SectionTitle>{t("live.scan")}</SectionTitle>
      <Image source={{uri:SITE_URL+"/api/v1/rooms/"+s.code+"/qr.png"}} accessibilityLabel={t("live.scan")} resizeMode="contain" style={{alignSelf:"center",width:185,height:185}}/>
      <Txt selectable v="footnote">{link}</Txt>
      {/^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(origin)&&<Txt v="footnote" color={th.c.warn}>{t("live.local")}</Txt>}
      <Button kind="secondary" title={t("learn.share")} onPress={()=>void Share.share({message:t("learn.invite",{code:s.code,url:link})}).catch(()=>Alert.alert(t("learn.failed")))}/>
    </Card>}
    {!lobby&&!final&&<Card style={stack}>
      <Row style={{justifyContent:"space-between",flexWrap:"wrap"}}>
        <Txt strong>{t("live.cell",{round:s.round,total:s.total})}</Txt>
        <Txt v="subhead">{t("live.votes",{n:s.answered})}</Txt>
      </Row>
      <VotingCell key={s.round + "-" + s.file} room={s} host={host} waiting={waiting} send={send} />
      {revealed&&s.label&&s.decision&&<>
        <Txt strong>{t("learn.truth",{label:label(s.label)})}</Txt>
        <Txt>{t("live.model",{label:label(s.decision)})}</Txt>
        {choices.map(a=><Txt key={a} v="subhead">{label(a)} · {s.counts?.[a]??0}</Txt>)}
      </>}
    </Card>}
    {host?<Button title={t(final?"live.restart":lobby?"live.start":!revealed?"learn.reveal":s.round===s.total?"learn.finish":"learn.next")}
      disabled={waiting||((final||lobby)&&!s.players.some(p=>p.connected))}
      onPress={()=>send({type:final||lobby?"start":revealed?"next":"reveal"})}/>:
      !final&&<Txt color={th.c.text2}>{t(lobby?"live.lobby":revealed?"live.next":s.answer?"live.wait":"live.prompt")}</Txt>}
    <Card style={stack}>
      <SectionTitle>{t(final?"live.final":lobby?"live.players":"live.board")}</SectionTitle>
      {!list.length&&<Txt>{t("live.empty")}</Txt>}
      {list.map(p=><Row key={p.name}>
        <Txt style={{flex:1}} strong={p.name===member.name}>{p.name}{!p.connected?" · "+t("live.offline"):""}</Txt>
        <Txt mono>{p.score}</Txt>
      </Row>)}
      {s.players.length>6&&<Row>
        <Button kind="plain" disabled={!page} title={t("lab.prev")} onPress={()=>turn(page-1)}/>
        <Button kind="plain" disabled={(page+1)*6>=s.players.length} title={t("lab.next")} onPress={()=>turn(page+1)}/>
      </Row>}
    </Card>
    {host&&!final&&<Button kind="danger" title={t("live.end")} onPress={()=>Alert.alert(t("live.confirm"),undefined,[{text:t("common.cancel")},{text:t("live.end"),onPress:()=>send({type:"end"})}])}/>}
  </>;
}

// https://reactnative.dev/docs/image — onLoad confirms successful display, onLoadEnd also fires on failure.
// https://react.dev/learn/preserving-and-resetting-state — a new round resets the keyed voting panel.
function VotingCell({ room, host, waiting, send }: {
  room: RoomState;
  host: boolean;
  waiting: boolean;
  send: (command: RoomCommand) => void;
}) {
  const { t } = useTranslation();
  const th = useTheme();
  const [image, setImage] = useState<"loading" | "ready" | "failed">("loading");
  const label = (a: RoomAnswer) => t(a === "unsure" ? "learn.unsure" : "decision." + a);
  return <>
    {image === "failed" ? <>
      <Txt color={th.c.warn}>{t("live.missing")}</Txt>
      <Button kind="secondary" title={t("live.retry")} onPress={() => setImage("loading")} />
    </> : room.file && <Image source={{ uri: SITE_URL + "/demo/" + encodeURIComponent(room.file) }}
      accessibilityLabel={t("live.image")} resizeMode="contain"
      onLoad={() => setImage("ready")} onError={() => setImage("failed")}
      style={{ height: 185, width: "100%", backgroundColor: th.c.specimen, borderRadius: th.radius.well }} />}
    {room.answer && <Txt>{t("learn.locked", { label: label(room.answer) })}</Txt>}
    {room.phase === "question" && !host && !room.answer && choices.map(answer =>
      <Button key={answer} title={label(answer)} kind="secondary" disabled={waiting || image !== "ready"}
        onPress={() => send({ type: "answer", answer })} />)}
  </>;
}
