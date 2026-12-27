import { useEffect, useState, useSyncExternalStore } from "react";
import { WordFolders, FolderFilter } from "../words/WordFolders.jsx";
import { inFolder } from "../../domain/personalWords.mjs";
import { request } from "./journal.mjs";
import {contextMeaning} from "./contextMeaning.mjs";
import {lookupEnglish,mapleBelow,plainLatin,withoutPos} from "../../domain/english.mjs";

import {getWordIndex,startWordIndex,subscribeWordIndex} from "../../core/wordIndex.jsx";
import {WORKER_ORIGIN} from "../../core/config.jsx";
import {DictionaryCredit,loadEnglish,useEnglish} from "../../core/english.jsx";

const normalize = text=>plainLatin(text).toLowerCase().replace(/’/g,"'");
// 홈의 단어장 자료를 공유한다. 부분 일치나 철자가 비슷한 다른 단어의 뜻을 보여 주지 않는다.
let indexed, dictionary;
function definitions(sources) {
  if(indexed!==sources){
    indexed=sources;
    dictionary=new Map();
    for(const source of sources)for(const [word,meaning] of source.rows) {
      const key=normalize(word.trim());
      if(meaning&&!dictionary.has(key))dictionary.set(key,meaning.slice(0,300));
    }
  }
  return dictionary;
}

export function WordCard({box, meta, auth, page, events, append, replay, speechNote, close}) {
  const [filing,file]=useState(false),[notice,notify]=useState("");
  const index=useSyncExternalStore(subscribeWordIndex,getWordIndex);
  useEffect(()=>{
    if(["idle","error"].includes(getWordIndex().status)) startWordIndex({origin:WORKER_ORIGIN});
  },[]);
  const english=useEnglish();
  const candidates=lookupEnglish(box.text,meta.material,definitions(index.sources),english.data);
  const [picked,choose]=useState("");
  const choice=candidates.length===1 ? candidates[0].base : picked;
  const loading=index.status==="idle"||index.status==="loading"||english.status==="loading";
  const selected=candidates.find(c=>c.base===choice);
  const hint=contextMeaning(box.context,withoutPos(selected?.meaning),meta.material);
  // [251차수] 교재 뜻이 있으면 마플 사전은 그 아래 한 줄로 붙인다.
  const below=selected?.meaning&&!selected.maple&&!selected.extra ? mapleBelow(selected.base,selected.meaning,english.data) : null;
  const saved=events.some(e=>e.kind==="word" && e.page===page && normalize(e.surface)===normalize(box.text) && e.base===choice);
  return <section className="nb-word-panel" aria-label="낱말 뜻">
    <div className="nb-word-content">
      <button className="nb-replay" type="button" onClick={replay} aria-label={box.text+" 발음 다시 듣기"} title="발음 다시 듣기">
        <strong lang="en">{box.text}</strong>
        <svg className="nb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 4 5 9H2v6h3l6 5zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>
        </svg>
      </button>
      {speechNote && <small role="status">{speechNote}</small>}
      {hint&&<div className="nb-context">
        <div className="nb-cue">
          <span>{hint.phrase?"이 문장의 표현":hint.fromNote?"이 문장에서":"해석에서 찾은 뜻"}</span>
          {hint.phrase&&<b lang="en">{hint.phrase}</b>}
        </div>
        <strong>{hint.first}</strong>
        {hint.other&&<small>{hint.phrase?choice+"의 뜻":"다른 뜻"} · {hint.other}</small>}
      </div>}
      {candidates.length>1 ? <label>본문에 맞는 기본형 <select value={choice} onChange={e=>{choose(e.target.value);notify("");}}>
        <option value="">선택해 주세요</option>{candidates.map(c=><option key={c.base} value={c.base}>{c.base} · {c.meaning || "뜻 확인 필요"}</option>)}</select></label> : hint ? null :
        selected?.meaning ? <span>{selected.base} · {selected.meaning}</span> :
        loading ? <span role="status">뜻을 찾고 있어요…</span> :
        english.status==="error" ? <span>영한사전을 열지 못했어요. <button onClick={loadEnglish}>다시 시도</button></span> :
        <span>아직 뜻을 찾지 못했어요. 단어를 목록에 담아 둘 수 있어요.</span>}
      {selected?.maple&&<small className="nb-maple">마플 사전</small>}
      {below&&<small className="nb-maple">마플 사전 · {below.meaning}</small>}
      {candidates.some(c=>c.extra)&&<DictionaryCredit/>}
      {candidates.length>1&&!hint&&<span>{selected?.meaning || candidates.map(c=>c.base+" · "+c.meaning).join(" / ")}</span>}
    </div>
    {filing&&<WordFolders auth={auth} w={choice||plainLatin(box.text)} close={()=>file(false)} saved={()=>{
      if(!saved)append({kind:"word",page,surface:plainLatin(box.text),base:choice,meaning:hint?.save||withoutPos(selected?.meaning)});
      file(false);notify("목록에 반영했어요");
    }}/>}
    <div className="nb-actions"><button className="nb-save-word" disabled={(loading&&!selected?.meaning)||(candidates.length>1&&!choice)} onClick={()=>file(true)}>
      {saved?"✓ 내 단어 · 목록 변경":"내 단어에 담기"}</button>
      {notice&&<small role="status">{notice}</small>}
      <button onClick={close} aria-label="낱말 뜻 닫기">닫기</button></div>
  </section>;
}

export function WordList({meta,auth,assignment,events,close,onDenied,replay,speechNote}) {
  const [folders,setFolders]=useState(null),[folder,filter]=useState("");
  const [rows,setRows]=useState(null), [error,setError]=useState(false), [reload,setReload]=useState(0);
  useEffect(()=>{
    const c=new AbortController();
    request(auth,assignment,"words?v="+encodeURIComponent(meta.version),null,c.signal).then(result=>{
      if (c.signal.aborted) return;
      if (result.student!==auth.student || result.version!==meta.version) return onDenied("계정과 교재를 다시 확인해 주세요.");
      setFolders(result.folders);setRows(result.words); setError(false);
    }).catch(err=>{
      if (c.signal.aborted) return;
      if ([401,403,404,409].includes(err.status)) onDenied(err.message); else setError(true);
    });
    return ()=>c.abort();
  },[auth.student,auth.token,assignment,meta.version,reload]);
  const unique=new Map();
  for (const row of [...(rows||[]), ...events.filter(e=>e.kind==="word").map(e=>({...e,material:meta.material,version:meta.version,title:meta.title}))]) {
    const key=JSON.stringify([row.material,row.version,row.page,normalize(row.surface),row.base]);
    if (inFolder(folders,folder,row.base||row.surface)&&!unique.has(key)) unique.set(key,row);
  }
  return <section className="nb-list" aria-label="내 단어 목록"><div><h2>내 단어</h2><button onClick={close}>본문으로</button></div>
    <FolderFilter folders={folders} selected={folder} pick={filter}/>
    {error ? <p role="status">계정 목록을 받지 못했어요. <button onClick={()=>setReload(n=>n+1)}>다시 받기</button></p> :
      !rows ? <p role="status">계정 목록을 읽고 있어요…</p> : null}
    {!unique.size && rows && <p>본문에서 낱말을 누르고 ‘내 단어에 담기’를 눌러 주세요.</p>}
    {speechNote && <p role="status">{speechNote}</p>}
    <ul>{[...unique].map(([key,r])=><li key={key}>
      <button type="button" onClick={()=>replay(r.surface)}><strong lang="en">{r.surface}</strong>발음 듣기</button>{" "}
      {normalize(r.surface)!==r.base && <span>{r.base || "기본형 확인 필요"} · </span>}{r.meaning || "뜻 확인 필요"}
      <small>{r.title} · {r.page}쪽</small></li>)}</ul>
  </section>;
}
