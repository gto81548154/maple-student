import {MotherFeedback} from "../../ui/MotherFeedback.jsx";
import {MotherReview} from "./MotherReview.jsx";
import {useEffect,useRef,useState} from "react";
import {getSelfAccessToken} from "../../core/bundle.jsx";
import {IS_STAFF_VIEW} from "../../core/auth.jsx";
import {WORKER_ORIGIN} from "../../core/config.jsx";
import {restoreDraft,markAnswer,submissionId,validGrade} from "./motherSubmission.mjs";
import {fetchTextWithTimeout} from "../../core/net.jsx";
import {motherPages,pageOf} from "./motherPages.mjs";
import {isTablet,setTabletExam} from "../../core/tablet.js";

const top=()=>window.scrollTo({top:0,behavior:"auto"});

const list=n=>Array.from({length:n},(_,i)=>i+1);

export function MotherSheet({studentId,book,busyRef,onBack,drafts}){
  const {rounds,count}=book.omr;
  const [round,setRound]=useState(null);
  const [reading,setReading]=useState(false);
  if(round)return <Answers key={round} {...{studentId,book,round,reading,busyRef,drafts}}
    back={()=>{setRound(null);top();}} onBack={onBack}/>;
  return <section className="ms-books">
    <button className="ms-link" onClick={onBack}>‹ 내 교재</button>
    <h2>{book.name}</h2>
    <div className="ms-panel"><h3>풀어 온 범위</h3>
      {count===45?<div className="ms-modes">{[false,true].map(v=>
        <button key={String(v)} aria-pressed={v===reading} onClick={()=>setReading(v)}>
          {v?"독해만":"듣기 포함"}<span>{v?"18~45번":"1~45번"}</span></button>)}</div>:<p>1~{count}번</p>}
      <MotherReview studentId={studentId} book={book} first={reading?18:1}/>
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
      return restoreDraft(v,len);
    }catch{return restoreDraft(null,len);}
  });
  const spreads=motherPages(count,reading);
  const [page,move]=useState(()=>pageOf(spreads,first+draft.answers.indexOf(0)));
  const focusNumber=useRef(0),sheet=useRef(null);
  useEffect(()=>{
    const number=focusNumber.current;
    if(!number)return;
    focusNumber.current=0;
    const row=sheet.current?.querySelector('[data-number="'+number+'"]');
    if(row){
      row.scrollIntoView({block:"center"});
      (row.querySelector('[aria-pressed="true"]')||row.querySelector("button"))?.focus({preventScroll:true});
    }
  },[page]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState(null);
  useEffect(()=>{
    if(result || IS_STAFF_VIEW)return;
    setTabletExam("mother",true);
    return ()=>setTabletExam("mother",false);
  },[result]);
  const flight=useRef(false);
  useEffect(()=>()=>{busyRef.current=false;},[busyRef]);
  const title=book.name+" · "+round+"회",pages=spreads.length,spread=spreads[page];
  const {answers}=draft,marked=answers.filter(Boolean).length;
  const go=p=>{if(flight.current)return;move(p);top();};
  function editNumber(n){
    focusNumber.current=n;
    go(pageOf(spreads,n));
  }
  function mark(i,value){
    if(flight.current)return;
    const next=markAnswer(draft,i,value);
    setError("");update(next);drafts.set(storageKey,next);
    if(canStore)try{sessionStorage.setItem(storageKey,JSON.stringify(next));}catch{}
  }
  async function send(){
    if(IS_STAFF_VIEW||flight.current||marked!==len||result)return;
    flight.current=busyRef.current=true;setBusy(true);setError("");
    try{
      const id=await submissionId(draft);
      const {resp,text}=await fetchTextWithTimeout(WORKER_ORIGIN+"/mother/grade",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({studentId,t:getSelfAccessToken(),bookId:String(book.bookId),code,
          round,readingOnly:reading,answers,id})
      },20000,"마더텅 채점");
      let data;
      try{data=JSON.parse(text);}catch{}
      if(!resp.ok||data?.success!==true||!validGrade(data.result,first,len)){
        setError(typeof data?.error==="string"&&data.error?data.error:"채점 결과를 확인하지 못했어요. 답은 그대로 있으니 다시 제출해 주세요.");return;
      }
      drafts.delete(storageKey);
      if(canStore)try{sessionStorage.removeItem(storageKey);}catch{}
      setResult(data.result);top();
    }catch{setError("연결이 끊겼어요. 답은 그대로 있으니 다시 제출해 주세요.");}
    finally{flight.current=busyRef.current=false;setBusy(false);}
  }
  if(result)return <section className="ms-books"><small>{title}</small>
    <div className="ms-panel" role="status"><small>제출 완료 · {first}~{count}번</small>
      <MotherFeedback attempt={{...result,code,round,first,count:len}}/>
      <p style={{fontSize:14,color:"#50647c"}}>원장님께 채점 결과를 보냈어요.</p>
      <MotherReview studentId={studentId} book={book} first={first}/>
      <button className="ms-main" onClick={onBack}>내 교재로</button>
      <button className="ms-link" onClick={back}>다른 회차 풀기</button></div></section>;
  return <section className="ms-books ms-answer" data-update-hold="" ref={sheet}>
    <div className="ms-title">
      <button className="ms-link" disabled={busy} onClick={back}>‹ 회차 선택</button>
      <small>{title}</small>
    </div>
    <div className="ms-line"><h2>{page===pages?"제출 전 확인":count===45?(reading?"독해만 OMR":"듣기 포함 OMR"):"OMR 답안지"}</h2>
      <strong aria-live="polite">{marked} / {len}개</strong></div>
    <progress max={len} value={marked} aria-label="입력한 답"/>
    {page===pages?<div className="ms-panel">
      <p>{first}~{count}번 · 번호를 누르면 답을 고칠 수 있어요.</p>
      <div className="ms-review">{answers.map((v,i)=>
        <button key={i} disabled={busy} onClick={()=>editNumber(i+first)} className={!v?"missing":""}>
          {i+first}번<b>{v||"미입력"}</b></button>)}</div>
      {error&&<p role="alert">{error}</p>}
      {IS_STAFF_VIEW?<p>선생님 화면에서는 제출할 수 없어요.</p>:marked===len?
        <button className="ms-main" disabled={busy} onClick={send}>{busy?"채점 중…":"제출하고 채점하기"}</button>:
        <button className="ms-main" onClick={()=>editNumber(first+answers.indexOf(0))}>빈칸 {len-marked}개 채우기</button>}
    </div>:<>
      {count===45&&<nav className="ms-jump" aria-label="OMR 쪽 선택">
        {spreads.map((s,i)=>{
          const complete=answers.slice(s.start-first,s.end-first+1).every(Boolean);
          return <button key={s.label} type="button" aria-current={i===page?"page":undefined}
            aria-label={s.label+" "+s.start+"~"+s.end+"번"+(complete?" 입력 완료":"")}
            className={complete?"complete":""} onClick={()=>go(i)}>{s.label}</button>;
        })}
      </nav>}
      <div className={"ms-spread"+(spread.parts.length===2?" is-pair":"")} key={page}>
        {spread.parts.map(({page:printed,start,end})=>
          <section className="ms-sheet" aria-label={printed+"쪽"} key={printed}>
            <div className="ms-paper-head">
              <strong>{printed}쪽</strong><span>{start}~{end}번</span>
            </div>
            <div className={"ms-rows"+(end-start===11?" is-long":"")}>
              {list(end-start+1).map(j=>{
                const n=start+j-1,i=n-first;
                return <div className="ms-row" role="group" aria-label={n+"번"} key={n} data-number={n}>
                  <b>{n}</b>
                  {[1,2,3,4,5].map(v=><button type="button" key={v} aria-label={n+"번 답 "+v} aria-pressed={answers[i]===v}
                    onClick={()=>mark(i,v)}>{v}</button>)}
                </div>;
              })}
            </div>
          </section>)}
      </div>
      <div className="ms-controls">
        <button disabled={!page} onClick={()=>go(page-1)}>이전</button>
        <b aria-live="polite">{page+1} / {pages}</b>
        <button className="ms-main" onClick={()=>go(page+1)}>{page+1===pages?"답안 확인":"다음 OMR"}</button>
      </div>
      <p className="ms-help">같은 답을 한 번 더 누르면 지워져요.</p>
    </>}
  </section>;
}
