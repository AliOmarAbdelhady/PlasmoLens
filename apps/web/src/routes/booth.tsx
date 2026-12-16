import {analyse,getModelInfo} from "@plasmolens/api-client";
import {num,pct,STEP_KEYS} from "@plasmolens/domain";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { loadDemoFile, loadDemoManifest, useAnalyse, type DemoItem } from "@/lib/analyse";
import "./booth.css";

function Specimen({item,n}:{item:DemoItem;n:number}){
  const {t}=useTranslation();
  const run=useAnalyse();
  const [choice,pick]=useState<string>();
  const [failed,fail]=useState(false);
  return <section className="mx-auto max-w-lg space-y-4 rounded-card bg-elevated p-6">
    <h2 className="text-title-2 font-bold">{t("booth.sample",{n})}</h2>
    <img className="mx-auto h-52 w-52 rounded-well bg-specimen object-contain" src={"/demo/"+item.file} alt={t("live.image")}/>
    {!choice ? <><p>{t("booth.guess")}</p><div className="flex flex-wrap gap-2">
      {["Parasitized","Uninfected","unsure"].map(k=><Button key={k} onClick={()=>pick(k)}>{k==="unsure"?t("learn.unsure"):t("decision."+k)}</Button>)}
    </div></> : <div aria-live="polite" className="space-y-3">
      <p>{t("booth.choice")} · {choice==="unsure"?t("learn.unsure"):t("decision."+choice)}</p>
      <p className="font-bold">{t("booth.label")} · {t("decision."+item.label)}</p>
      <Button disabled={run.isPending} onClick={async()=>{
        try {fail(false);run.mutate({file:await loadDemoFile(item),filename:item.file,truth:item.label});}
        catch{fail(true);}
      }}>{t(run.isPending?"common.working":"booth.start")}</Button>
      {(failed||run.isError)&&<p role="alert">{t("booth.unavailable")}</p>}
    </div>}
    <a className="block text-accent underline" href="/booth">{t("booth.again")}</a>
  </section>;
}

function Sheet({items,offset,origin}:{items:DemoItem[];offset:number;origin:string}){
  const {t}=useTranslation();
  const [loaded,setLoaded]=useState(0);
  const [failed,fail]=useState(false);
  const ready=loaded===items.length*2 && !failed;
  const event={onLoad:()=>setLoaded(n=>n+1),onError:()=>fail(true)};
  return <>
    <div className="booth-controls flex flex-wrap items-center gap-4">
      <Button disabled={!ready} onClick={()=>window.print()}>{t("booth.print")}</Button>
      {!ready && <span role="status">{t(failed?"booth.unavailable":"booth.ready")}</span>}
      <a href="/live" className="font-semibold text-accent underline">{t("booth.room")}</a>
    </div>
    <div className="booth-sheet">{items.map((item,i)=>{
      const n=offset+i+1;
      return <article key={item.file} className="booth-card">
        <div><strong>{t("common.appName")}</strong><span>{t("booth.sample",{n})}</span></div>
        <a href={"/booth?sample="+n} className="booth-images">
          <img src={"/demo/"+item.file} alt={t("live.image")} {...event}/>
          <img src={"/api/v1/booth/"+n+"/qr.png"} alt={t("booth.scan")} {...event}/>
        </a>
        <b>{t("booth.scan")}</b><small>{t("booth.teaching")}</small>
        <small dir="ltr">{origin}/booth?sample={n}</small>
      </article>;
    })}</div>
  </>;
}

function Poster({item}:{item:DemoItem}){
  const {t,i18n}=useTranslation();
  const lang=i18n.language;
  const [qr,setQr]=useState<"pending"|"ready"|"failed">("pending");
  const model=useQuery({queryKey:["model"],queryFn:getModelInfo});
  const example=useQuery({queryKey:["poster-cell",item.file],queryFn:async()=>analyse(await loadDemoFile(item)),staleTime:Infinity});
  const metrics=model.data?.test;
  if(model.isError||example.isError)return <p role="alert">{t("booth.unavailable")}</p>;
  if(!metrics||!example.data)return <p>{t("booth.ready")}</p>;
  const [low,high]=metrics.accuracy_95ci_patient_bootstrap;
  return <>
    <Button className="booth-controls" disabled={qr!=="ready"} onClick={()=>window.print()}>{t("booth.printPoster")}</Button>
    {qr==="failed" && <p role="alert">{t("booth.unavailable")}</p>}
    <article className="booth-sheet booth-poster">
      <div className="poster-title"><strong>{t("common.appName")}</strong><p>{t("home.sub")}</p></div>
      <h2>{t("home.howTitle")}</h2>
      <div className="poster-grid">{STEP_KEYS.map((key,i)=>{
        const step=example.data.steps?.find(x=>x.key===key);
        return <figure key={key}>
          <img src={step?"data:image/png;base64,"+step.png_base64:"/demo/"+item.file} alt={t("steps."+key+".name")}/>
          <figcaption>{i+1} · {t("steps."+key+".name")}</figcaption>
        </figure>;
      })}</div>
      <div className="poster-stats">{(["sensitivity","specificity","precision"] as const).map(k=>
        <div key={k}><strong>{pct(metrics[k],lang,2)}</strong><p>{t("model.metric."+k)}</p></div>)}</div>
      <p>{t("model.resultsSentence",{n:num(metrics.n_test,lang),patients:num(metrics.n_test_patients,lang),acc:pct(metrics.accuracy,lang,2),lo:pct(low,lang,2),hi:pct(high,lang,2)})}</p>
      <div className="poster-end"><img onLoad={()=>setQr("ready")} onError={()=>setQr("failed")} src="/api/v1/booth/1/qr.png" alt={t("booth.scan")}/>
        <div><h2>{t("booth.scan")}</h2><p>{t("disclaimer.title")}</p></div></div>
    </article>
  </>;
}

function Booth(){
  const {t}=useTranslation();
  const {sample}=Route.useSearch();
  const [page,setPage]=useState(()=>window.location.hash==="#poster"?-1:0);
  const demo=useQuery({queryKey:["demo-manifest"],queryFn:loadDemoManifest,staleTime:Infinity});
  const site=useQuery({queryKey:["booth-origin"],enabled:sample===undefined,queryFn:async()=>{
    const response=await fetch("/api/v1/booth/site");
    if(!response.ok)throw new Error("QR service unavailable");
    return new URL((await response.json()).origin);
  }});
  const items=demo.data??[];
  const selected=sample===undefined?undefined:items[sample-1];
  return <>
    <PageHeader title={t("booth.title")} sub={t(sample===undefined?"booth.intro":"booth.teaching")}/>
    <div className="booth mx-auto max-w-4xl space-y-4 px-4 py-6">
      {demo.isPending?<p>{t("common.loading")}</p>:sample!==undefined?selected?<Specimen key={sample} n={sample} item={selected}/>:<p>{t("booth.invalid")}</p>:
      !items.length||site.isError?<p role="alert">{t("booth.unavailable")}</p>:site.data?<>
        <div className="booth-controls space-y-2">
          <p>{t("booth.site")} · <bdi>{site.data.origin}</bdi></p>
          {["localhost","127.0.0.1","[::1]"].includes(site.data.hostname)&&<p role="alert">{t("booth.local")}</p>}
          <div className="flex flex-wrap gap-2"><Button variant={page<0?"primary":"secondary"} aria-pressed={page<0} onClick={()=>setPage(-1)}>{t("booth.poster")}</Button>{Array.from({length:Math.ceil(items.length/4)},(_,i)=>
            <Button key={i} variant={page===i?"primary":"secondary"} aria-pressed={page===i} onClick={()=>setPage(i)}>{4*i+1}–{Math.min(4*i+4,items.length)}</Button>)}</div>
        </div>
        {page<0?<Poster item={items[0]}/>:<Sheet key={page} items={items.slice(page*4,page*4+4)} offset={page*4} origin={site.data.origin}/>}
      </>:<p>{t("common.loading")}</p>}
    </div>
  </>;
}
export const Route=createFileRoute("/booth")({component:Booth,validateSearch:(s:Record<string,unknown>):{sample?:number}=>s.sample===undefined?{}:{sample:Number(s.sample)}});
