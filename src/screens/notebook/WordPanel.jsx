import { useEffect, useState } from "react";
import { request } from "./journal.mjs";
import { wordForms } from "./wordForms.mjs";

const normalize = text=>text.toLowerCase().replace(/’/g,"'");
export function WordCard({box, meta, page, events, append, replay, speechNote, close}) {
  const candidates=wordForms(box.text,meta.material);
  const [choice,choose]=useState(candidates.length===1 ? candidates[0].base : "");
  const selected=candidates.find(c=>c.base===choice);
  const saved=events.some(e=>e.kind==="word" && e.page===page && normalize(e.surface)===normalize(box.text) && e.base===choice);
  return <section className="nb-word-panel" aria-label="낱말 뜻">
    <div><button type="button" onClick={replay}><strong lang="en">{box.text}</strong> 발음 다시 듣기</button>
    {speechNote && <small role="status">{speechNote}</small>}</div>
    {candidates.length>1 ? <label>본문에 맞는 기본형 <select value={choice} onChange={e=>choose(e.target.value)}>
      <option value="">선택해 주세요</option>{candidates.map(c=><option key={c.base} value={c.base}>{c.base} · {c.meaning || "뜻 확인 필요"}</option>)}</select></label> :
      <span>{selected ? selected.base+" · "+(selected.meaning || "뜻 확인 필요") : "기본형과 뜻 확인 필요"}</span>}
    <div><button disabled={saved || (candidates.length>1 && !choice)} onClick={()=>
      append({kind:"word",page,surface:box.text,base:choice,meaning:selected?.meaning||""})}>{saved?"내 단어에 담음":"내 단어에 담기"}</button>
      <button onClick={close} aria-label="낱말 뜻 닫기">닫기</button></div>
  </section>;
}

export function WordList({meta,auth,assignment,events,close,onDenied,replay,speechNote}) {
  const [rows,setRows]=useState(null), [error,setError]=useState(false), [reload,setReload]=useState(0);
  useEffect(()=>{
    const c=new AbortController();
    request(auth,assignment,"words?v="+encodeURIComponent(meta.version),null,c.signal).then(result=>{
      if (c.signal.aborted) return;
      if (result.student!==auth.student || result.version!==meta.version) return onDenied("계정과 교재를 다시 확인해 주세요.");
      setRows(result.words); setError(false);
    }).catch(err=>{
      if (c.signal.aborted) return;
      if ([401,403,404,409].includes(err.status)) onDenied(err.message); else setError(true);
    });
    return ()=>c.abort();
  },[auth.student,auth.token,assignment,meta.version,reload]);
  const unique=new Map();
  for (const row of [...(rows||[]), ...events.filter(e=>e.kind==="word").map(e=>({...e,material:meta.material,version:meta.version,title:meta.title}))]) {
    const key=JSON.stringify([row.material,row.version,row.page,normalize(row.surface),row.base]);
    if (!unique.has(key)) unique.set(key,row);
  }
  return <section className="nb-list" aria-label="내 단어 목록"><div><h2>내 단어</h2><button onClick={close}>본문으로</button></div>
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
