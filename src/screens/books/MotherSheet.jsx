import {useEffect,useRef,useState} from "react";
import {getSelfAccessToken} from "../../core/bundle.jsx";
import {IS_STAFF_VIEW} from "../../core/auth.jsx";
import {WORKER_ORIGIN} from "../../core/config.jsx";
import {fetchWithTimeout} from "../../core/net.jsx";
import {isTablet} from "../../core/tablet.js";

const top=()=>window.scrollTo({top:0,behavior:"auto"});
const size=8;
const list=n=>Array.from({length:n},(_,i)=>i+1);

export function MotherSheet({studentId,book,busyRef,onBack,drafts}){
  const {rounds,count}=book.omr;
  const [round,setRound]=useState(null);
  const [reading,setReading]=useState(count===45);
  if(round)return <Answers key={round} {...{studentId,book,round,reading,busyRef,drafts}}
    back={()=>{setRound(null);top();}} onBack={onBack}/>;
  return <section className="ms-books">
    <button className="ms-link" onClick={onBack}>‹ 내 교재</button>
    <h2>{book.name}</h2>
    <div className="ms-panel"><h3>풀어 온 범위</h3>
      {count===45?<div className="ms-modes">{[true,false].map(v=>
        <button key={String(v)} aria-pressed={v===reading} onClick={()=>setReading(v)}>
          {v?"독해만":"듣기 포함"}<span>{v?"18~45번":"1~45번"}</span></button>)}</div>:<p>1~{count}번</p>}
      <h3>회차를 선택하세요</h3>
      <div className="ms-rounds">{list(rounds).map(n=><button key={n}
        onClick={()=>{setRound(n);top();}}>{n}회</button>)}</div>
    </div>
  </section>;
}

function Answers({studentId,book,round,reading,busyRef,drafts,back,onBack}){
  const {code,count}=book.omr;
  const first=reading?18:1,len=count-first+1;
  const storageKey=JSON.stringify(["mother-omr",String(studentId),book.bookId,code,round,first]);
  const canStore=!isTablet()&&!IS_STAFF_VIEW;
  const [draft,update]=useState(()=>{
    try{
      const v=drafts.get(storageKey)||(canStore&&JSON.parse(sessionStorage.getItem(storageKey)));
      if(v?.answers?.length===len&&v.answers.every(x=>Number.isInteger(x)&&x>=0&&x<=5)&&v.id)return v;
    }catch{}
    return {answers:Array(len).fill(0),id:crypto.randomUUID()};
  });
  const [page,move]=useState(()=>draft.answers.includes(0)?Math.floor(draft.answers.indexOf(0)/size):Math.ceil(len/size));
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState(null);
  const flight=useRef(false);
  useEffect(()=>()=>{busyRef.current=false;},[busyRef]);
  const title=book.name+" · "+round+"회",pages=Math.ceil(len/size);
  const {answers}=draft,marked=answers.filter(Boolean).length;
  const go=p=>{move(p);top();};
  function mark(i,value){
    if(flight.current)return;
    const next={answers:answers.map((a,j)=>j===i?(a===value?0:value):a),id:crypto.randomUUID()};
    setError("");update(next);drafts.set(storageKey,next);
    if(canStore)try{sessionStorage.setItem(storageKey,JSON.stringify(next));}catch{}
  }
  async function send(){
    if(IS_STAFF_VIEW||flight.current||marked!==len||result)return;
    flight.current=busyRef.current=true;setBusy(true);setError("");
    try{
      const response=await fetchWithTimeout(WORKER_ORIGIN+"/mother/grade",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({studentId,t:getSelfAccessToken(),bookId:String(book.bookId),code,
          round,readingOnly:reading,answers,id:draft.id})
      },20000);
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.success||!Array.isArray(data.result?.wrong)){
        setError(data?.error||"제출을 확인하지 못했어요. 답은 그대로 있으니 다시 눌러 주세요.");return;
      }
      drafts.delete(storageKey);
      if(canStore)try{sessionStorage.removeItem(storageKey);}catch{}
      setResult(data.result);top();
    }catch{setError("연결이 끊겼어요. 답은 그대로 있으니 다시 제출해 주세요.");}
    finally{flight.current=busyRef.current=false;setBusy(false);}
  }
  if(result)return <section className="ms-books"><small>{title}</small>
    <div className="ms-panel" role="status"><small>제출 완료 · {first}~{count}번</small>
      <h2>{result.score}점 <small>/ {result.total}점</small></h2>
      <p>{result.wrong.length?"틀린 번호 "+result.wrong.join(", "):"모두 맞았어요!"}</p>
      <p>원장님께 채점 결과를 보냈어요.</p>
      <button className="ms-main" onClick={onBack}>내 교재로</button>
      <button className="ms-link" onClick={back}>다른 회차 풀기</button></div></section>;
  return <section className="ms-books">
    <button className="ms-link" disabled={busy} onClick={back}>‹ 회차 선택</button>
    <small>{title}</small>
    <div className="ms-line"><h2>{page===pages?"제출 전 확인":"OMR 답안지"}</h2>
      <strong aria-live="polite">{marked} / {len}개</strong></div>
    <progress max={len} value={marked} aria-label="입력한 답"/>
    {page===pages?<div className="ms-panel">
      <p>{first}~{count}번 · 번호를 누르면 답을 고칠 수 있어요.</p>
      <div className="ms-review">{answers.map((v,i)=>
        <button key={i} disabled={busy} onClick={()=>go(Math.floor(i/size))} className={!v?"missing":""}>
          {i+first}번<b>{v||"미입력"}</b></button>)}</div>
      {error&&<p role="alert">{error}</p>}
      {IS_STAFF_VIEW?<p>선생님 화면에서는 제출할 수 없어요.</p>:marked===len?
        <button className="ms-main" disabled={busy} onClick={send}>{busy?"채점 중…":"제출하고 채점하기"}</button>:
        <button className="ms-main" onClick={()=>go(Math.floor(answers.indexOf(0)/size))}>빈칸 {len-marked}개 채우기</button>}
    </div>:<>
      <p className="ms-help">답을 눌러 표시하세요. 같은 답을 다시 누르면 지워져요.</p>
      <div className="ms-sheet">{answers.slice(page*size,page*size+size).map((ans,offset)=>{
        const i=page*size+offset,n=i+first;
        return <div role="group" aria-label={n+"번"} key={n}><b>{n}</b>
          {[1,2,3,4,5].map(v=><button type="button" key={v} aria-label={n+"번 답 "+v} aria-pressed={ans===v}
            onClick={()=>mark(i,v)}>{v}</button>)}</div>;
      })}</div>
      <div className="ms-controls">
        <button disabled={!page} onClick={()=>go(page-1)}>이전</button>
        <b>{page+1} / {pages}</b>
        <button className="ms-main" onClick={()=>go(page+1)}>{page+1===pages?"답안 확인":"다음"}</button>
      </div>
    </>}
  </section>;
}
