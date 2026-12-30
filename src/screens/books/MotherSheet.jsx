import {sheetState} from "./roundStudy.mjs";
import {RoundStudy} from "./RoundStudy.jsx";
import {MotherReview} from "./MotherReview.jsx";
import {Ask,MotherResult,dayName} from "./MotherResult.jsx";
import {spans} from "./motherReview.mjs";
import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {getSelfAccessToken} from "../../core/bundle.jsx";
import {IS_STAFF_VIEW} from "../../core/auth.jsx";
import {WORKER_ORIGIN} from "../../core/config.jsx";
import {submissionId,validGrade} from "./motherSubmission.mjs";
import {TRIES,count as filled,draftStore,isDirty} from "./motherDrafts.mjs";
import {groupAttempts} from "../../domain/motherAttempts.mjs";
import {motherFeedback} from "../../domain/motherFeedback.mjs";
import {fetchTextWithTimeout} from "../../core/net.jsx";
import {motherPages,pageOf} from "./motherPages.mjs";
import {beforeTabletEnd,isTablet} from "../../core/tablet.js";

const top=()=>window.scrollTo({top:0,behavior:"auto"});

const list=n=>Array.from({length:n},(_,i)=>i+1);

const due=t=>dayName(t.day);

// 개인 폰은 누를 때마다 폰에도 적는다. 공용 태블릿과 선생님 화면은 기기에 적지 않는다.
function openStore(studentId,book,memory){
  const web=name=>{try{return isTablet()||IS_STAFF_VIEW?null:window[name];}catch{return null;}};
  return draftStore({studentId,book,memory,storage:web("localStorage"),old:web("sessionStorage"),
    post:IS_STAFF_VIEW||!getSelfAccessToken()?null:async(path,body,leaving)=>{
      const {resp,text}=await fetchTextWithTimeout(WORKER_ORIGIN+path,{
        method:"POST",cache:"no-store",keepalive:!!leaving,headers:{"Content-Type":"application/json"},
        body:JSON.stringify({studentId,t:getSelfAccessToken(),...body})
      },12000,"쓰던 답");
      let data=null;
      try{data=JSON.parse(text);}catch{}
      return {status:resp.status,data};
    }});
}
export function MotherSheet({studentId,book,busyRef,onBack,cover,drafts,tasks=[],lookupFailed,onSaved,auth}){
  const {rounds,count}=book.omr;
  const [store]=useState(()=>openStore(studentId,book,drafts));
  useSyncExternalStore(store.subscribe,store.version);
  useEffect(()=>{
    store.load(true);
    const turn=()=>{if(document.hidden)store.flush(true);else store.load();};
    const leave=()=>{store.flush(true);},back=()=>{store.load(true);};
    document.addEventListener("visibilitychange",turn);
    window.addEventListener("pagehide",leave);
    window.addEventListener("online",back);
    const end=beforeTabletEnd(()=>store.flush(true));
    return ()=>{
      end();store.flush();
      document.removeEventListener("visibilitychange",turn);
      window.removeEventListener("pagehide",leave);
      window.removeEventListener("online",back);
    };
  },[store]);
  // 지금 연 것. sheet = 답안지, result = 낸 회차의 결과표. base = 답안지를 열 때까지 낸 횟수.
  const [chosenRound,chooseRound]=useState(null);
  const [view,show]=useState(null);
  const slotOf=(n,first,t)=>({round:n,first,homeworkId:t?t.id:null});
  const mine=tasks.filter(t=>t.code===book.omr.code&&t.bookId===String(book.bookId))
    .map(t=>t.submitted||!store.tries(slotOf(t.round,t.first,t)).length?t:{...t,submitted:true});
  const outstanding=mine.filter(t=>!t.submitted);
  const [reading,setReading]=useState(()=>(outstanding[0]||mine[0])?.first===18);
  const [practice,setPractice]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const [choice,setChoice]=useState(null);
  const scope=reading?18:1;
  const writing=slot=>filled(store.get(slot)),writingTask=t=>writing(slotOf(t.round,t.first,t));
  const homework=n=>practice?[]:mine.filter(t=>t.first===scope&&t.round===n);
  // 숙제는 여는 순간의 것을 붙들어 둔다. 푸는 사이에 숙제 목록이 바뀌어도 연습으로 잘못 내지 않게.
  function pickRound(slot){
    setChoice(null);setReading(slot.first===18);chooseRound(slot);show(null);top();
  }
  function openSheet(slot,moved){
    if(book.exam)chooseRound(slot);
    setChoice(null);setReading(slot.first===18);
    show({kind:"sheet",...slot,moved,base:store.tries(slot).length,task:slot.homeworkId?mine.find(t=>t.id===slot.homeworkId):null});top();
  }
  function openResult(slot,done){
    if(book.exam)chooseRound(slot);
    setChoice(null);show({kind:"result",...slot,done:!!done});top();
  }
  // 쓰던 답이 있거나 아직 안 낸 것은 답안지로, 이미 낸 것은 결과표로 연다.
  function open(n,t,first=scope){
    const slot=slotOf(n,first,t);
    const go=writing(slot)||!(t?t.submitted:store.tries(slot).length)?openSheet:openResult;
    if(book.exam)pickRound(slot);else go(slot);
  }
  const taken=n=>store.box.attempts.filter(a=>a.round===n&&a.first===scope);
  function select(n){
    const matches=homework(n);
    if(matches.length>1){setChoice(n);top();return;}
    if(matches.length===1){open(n,matches[0]);return;}
    // 지난 숙제로만 낸 회차는 연습 답안이 없어도 그 결과를 보여 준다.
    const slot=slotOf(n,scope),past=taken(n);
    if(!practice&&past.length&&!writing(slot)&&!store.tries(slot).length){(book.exam?pickRound:openResult)({...slot,homeworkId:past.at(-1).homeworkId});return;}
    open(n,null);
  }
  const {phase,failed,why}=store.box;
  const scores=new Map(groupAttempts(store.box.attempts.filter(a=>a.first===scope).map(a=>({...a,code:book.omr.code})))
    .map(g=>[g.first.round,[g.first,g.second].filter(Boolean).map(a=>motherFeedback({...a,count:a.answers.length}).shown).join(" · ")]));
  const begun=new Set(store.list().map(x=>x.slot.first));
  // 단추를 눌렀을 때 열리는 답안지에 쓰던 답이 몇 개인지. 여러 숙제 중에 고르는 회차는 가장 많이 쓴 것을 적는다.
  function mark(n){
    const matches=homework(n),due=matches.some(t=>!t.submitted);
    const k=matches.length?Math.max(...matches.map(writingTask)):writing(slotOf(n,scope));
    if(k)return {className:"is-draft",notes:[due&&"숙제",k+"개 씀"].filter(Boolean)};
    if(due)return {notes:["숙제"]};
    return scores.has(n)?{className:"is-done",notes:[scores.get(n)+"점"]}:{notes:[]};
  }
  const back=()=>{show(null);top();};
  if(view){
    const slot={round:view.round,first:view.first,homeworkId:view.homeworkId};
    // 답안지를 연 뒤에 낸 것이 늘었고 쓰던 답이 없으면 = 방금 냈거나, 다른 기기에서 냈거나, 냈는데 답장만 못 받은 것이다.
    const sent=view.kind==="sheet"&&!store.get(slot)&&store.tries(slot).length>view.base;
    if(view.kind==="result"||sent)return <MotherResult showAnswers={view.showMine} key={JSON.stringify(slot)} {...{studentId,book,store,auth,openSheet,onBack:back,onBooks:onBack}}
      round={view.round} first={view.first} start={view.homeworkId} done={view.kind==="result"?view.done:!!view.done}
      tasks={mine.filter(t=>t.round===view.round&&t.first===view.first)}/>;
    return <Answers key={JSON.stringify(slot)} {...{studentId,book,slot,busyRef,store,onSaved,back}}
      task={view.task} moved={view.moved} order={view.base+1} onSend={()=>show(v=>({...v,done:true}))} onResult={()=>openResult(slot)}
      onReading={slot.first===1&&count===45&&!slot.homeworkId?()=>{store.toReading(slot);openSheet({...slot,first:18},true);}:null}/>;
  }
  if(chosenRound&&book.exam){
    // 회차를 누른 뒤에야 지난 숙제 기록이 도착한 경우에도 같은 범위의 제출본을 연다.
    const {round,first,homeworkId}=chosenRound;
    const past=!practice&&!homeworkId&&!writing(chosenRound)&&!store.tries(chosenRound).length
      &&store.box.attempts.filter(a=>a.round===round&&a.first===first).at(-1);
    const slot=past?{...chosenRound,homeworkId:past.homeworkId}:chosenRound;
    const task=mine.find(t=>t.id===slot.homeworkId&&t.round===round&&t.first===first);
    const sheet=()=>sheetState(store.box,store.tries(slot).length,writing(slot),!!slot.homeworkId&&(!task||task.submitted));
    return <RoundStudy key={JSON.stringify(slot)} {...{studentId,book,cover,auth,store,slot}}
      sheet={sheet()} onRounds={()=>{chooseRound(null);top();}} onBooks={onBack}
      onSheet={()=>{
        const {action}=sheet();
        if(action==="write")openSheet(slot);
        if(action==="result"){show({kind:"result",...slot,showMine:true});top();}
      }}
      onResult={()=>openResult(slot)}/>;
  }
  return <section className="ms-books">
    <div className="ms-line">
      <button className="ms-link" onClick={onBack}>‹ 내 교재</button>
    </div>
    <h2>{book.name}</h2>
    {lookupFailed&&<p role="alert">숙제 연결을 확인하지 못했어요. 새로고침 후 다시 열어 주세요.</p>}
    {mine.length>0&&<div className="ms-panel ms-homework">
      <h3>{choice?choice+"회 숙제가 여러 개예요":"배정된 숙제"}</h3>
      {mine.filter(t=>choice?(t.round===choice&&t.first===(reading?18:1)):(!t.submitted||expanded)).map(t=>
        <button key={t.id} onClick={()=>open(t.round,t,t.first)}><span>{due(t)} · {t.round}회
          <small>{t.first===18?"독해 18~45번":"듣기 포함 1~45번"}{writingTask(t)>0&&<b className="ms-going"> · {writingTask(t)}개 씀</b>}</small></span>
          <b>{book.exam?"학습 선택":writingTask(t)?"이어 쓰기":t.submitted?"결과 보기":"숙제 풀기"} ›</b></button>)}
      {!choice&&mine.length>outstanding.length&&<button className="ms-link" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {expanded?"제출 기록 접기":"제출한 숙제 "+(mine.length-outstanding.length)+"개 보기"}</button>}
      {choice&&<><button onClick={()=>open(choice,null)}>연습으로 풀기 · 숙제에 반영 안 됨</button>
        <button className="ms-link" onClick={()=>setChoice(null)}>돌아가기</button></>}
    </div>}
    {!choice&&<div className="ms-panel"><h3>풀어 온 범위</h3>
      {count===45?<div className="ms-modes">{[false,true].map(v=>
        <button key={String(v)} aria-pressed={v===reading} onClick={()=>setReading(v)}>
          {v?"독해만":"듣기 포함"}<span>{v?"18~45번":"1~45번"}{begun.has(v?18:1)&&" · 쓰는 중"}</span></button>)}</div>:<p>1~{count}번</p>}
      <MotherReview store={store} book={book} first={scope}/>
      <div className="ms-line ms-pick"><h3>회차를 선택하세요</h3>{phase==="wait"&&<small role="status">쓰던 답 확인 중…</small>}</div>
      {failed&&<p className="ms-lost" role="status">다른 기기에서 쓴 답과 점수를 불러오지 못했어요. {why}
        {phase!=="off"&&<button className="ms-link" onClick={()=>store.load(true)}>다시 불러오기</button>}</p>}
      {mine.length>0&&<label className="ms-practice"><input type="checkbox" checked={practice} onChange={e=>setPractice(e.target.checked)}/>연습으로만 풀기</label>}
      <div className="ms-rounds">{list(rounds).map(n=>{
        const {className,notes}=mark(n);
        return <button key={n} className={className} onClick={()=>select(n)}>{n}회{notes.map(v=><small key={v}>{v}</small>)}</button>;
      })}</div>
    </div>}
  </section>;
}

function Answers({studentId,book,slot:opened,busyRef,store,back,task,moved,onSaved,order,onSend,onResult,onReading}){
  const {code,count}=book.omr;
  const [slot]=useState(opened),{round,first}=slot,reading=first===18,len=count-first+1;
  const [blank]=useState(()=>Array(len).fill(0));
  const draft=store.get(slot),answers=draft?.answers||blank;
  const spreads=motherPages(count,reading);
  const nextPage=list=>pageOf(spreads,list.includes(0)?first+list.indexOf(0):0);
  const [page,move]=useState(()=>nextPage(answers));
  // 답안지를 열 때 있던 답. 아무것도 안 눌렀는데 서버 답이 늦게 도착하면 이어 쓸 쪽으로 옮긴다.
  const [notice,setNotice]=useState(()=>{store.note(slot);return moved?"moved":filled(draft)?"loaded":"";});
  const [wiping,setWiping]=useState(false),[asking,ask]=useState("");
  const touched=useRef(false),before=useRef(filled(draft)),started=useRef(answers.indexOf(0));
  useEffect(()=>{
    const news=store.note(slot);
    if(!news||news==="sent")return;
    const now=store.get(slot)?.answers||blank;
    before.current=now.filter(Boolean).length;started.current=now.indexOf(0);
    setNotice(news);setWiping(false);
    if(!touched.current)move(nextPage(now));
  });
  useEffect(()=>()=>{store.save(slot);},[store,slot]);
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
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const flight=useRef(false);
  useEffect(()=>()=>{busyRef.current=false;},[busyRef]);
  const title=book.name+" · "+round+"회",pages=spreads.length,spread=spreads[page];
  const marked=filled(draft);
  const go=p=>{if(flight.current)return;touched.current=true;setNotice("");setWiping(false);store.save(slot);move(p);top();};
  function editNumber(n){
    focusNumber.current=n;
    go(pageOf(spreads,n));
  }
  function mark(i,value){
    if(flight.current)return;
    touched.current=true;
    setError("");store.mark(slot,i,value);
  }
  function wipe(){
    if(flight.current)return;
    store.clear(slot);
    setWiping(false);setNotice("");setError("");touched.current=false;before.current=0;move(0);top();
  }
  async function send(){
    if(IS_STAFF_VIEW||flight.current||!marked)return;
    ask("");
    flight.current=busyRef.current=true;setBusy(true);setError("");
    try{
      // 보내던 저장부터 끝낸다. 그 사이 다른 기기의 답이 합쳐졌으면 학생이 다시 보고 낸다.
      store.save(slot);
      await store.settle(slot);
      if(store.get(slot)?.answers.join("")!==answers.join("")){
        setError("다른 기기에서 쓴 답과 합쳤어요. 확인하고 다시 제출해 주세요.");return;
      }
      const id=await submissionId(draft);
      const {resp,text}=await fetchTextWithTimeout(WORKER_ORIGIN+"/mother/grade",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({studentId,t:getSelfAccessToken(),bookId:String(book.bookId),code,
          round,readingOnly:reading,answers,id,form:2,homeworkId:task?.id,homeworkDay:task?.day})
      },20000,"마더텅 채점");
      let data;
      try{data=JSON.parse(text);}catch{}
      if(resp.status===409)store.load(true);   // 다른 기기에서 이미 두 번 냈을 수 있다
      if(!resp.ok||data?.success!==true||(task&&data.result?.homeworkId!==task.id)||!validGrade(data.result,first,len)){
        setError(typeof data?.error==="string"&&data.error?data.error:"채점 결과를 확인하지 못했어요. 답은 그대로 있으니 다시 제출해 주세요.");return;
      }
      if(task)onSaved?.(task);
      onSend();
      store.finish(slot,data.result,task?.day??null);
      top();
    }catch{setError("연결이 끊겼어요. 답은 그대로 있으니 다시 제출해 주세요.");}
    finally{flight.current=busyRef.current=false;setBusy(false);}
  }
  const full=store.tries(slot).length>=TRIES;
  // 듣기 포함으로 열었는데 1~17번을 하나도 안 썼다. 연습이면 독해만으로 바꿀 수 있게 묻는다(숙제는 정해진 범위대로 낸다).
  const other={...slot,first:18};
  const noListening=!!onReading&&marked>0&&!answers.slice(0,17).some(Boolean)&&!filled(store.get(other))&&store.tries(other).length<TRIES;
  const blanks=answers.flatMap((v,i)=>v?[]:[first+i]);
  const {phase,failed,kept}=store.box;
  const saved=IS_STAFF_VIEW||!draft?"":kept?
    failed?"아직 서버에 저장하지 못했어요. 이 폰에는 남아 있어요.":
      phase==="off"||isDirty(draft)?"이 폰에 저장됨 · 앱을 닫아도 남아 있어요":"자동 저장됨 · 앱을 닫아도 남아 있어요":
    failed||phase==="off"?"아직 저장하지 못했어요. 인터넷을 확인해 주세요.":isDirty(draft)?"쪽을 넘기면 저장돼요":"자동 저장됨 · 앱을 닫아도 남아 있어요";
  const again=<button className="ms-link ms-wipe" disabled={busy} onClick={()=>setWiping(true)}>답 모두 지우기</button>;
  const wipeBox=<div className="ms-restored" role="alertdialog" aria-label="답 모두 지우기">
    <p><b>쓴 답 {marked}개를 모두 지울까요?</b>지우면 되돌릴 수 없어요.</p>
    <div className="ms-actions"><button onClick={()=>setWiping(false)}>그대로 두기</button><button className="ms-erase" onClick={wipe}>모두 지우기</button></div></div>;
  return <section className="ms-books ms-answer" data-update-hold="" ref={sheet}>
    <div className="ms-title">
      <button className="ms-link" disabled={busy} onClick={back}>‹ {book.exam?"학습 선택":"회차 선택"}</button>
      <small>{title}</small>
    </div>
    <div className="ms-submission">{task?due(task)+" 숙제 · "+round+"회":"연습 · 숙제에 반영 안 됨"}{order>1&&" · "+order+"번째 응시"}</div>
    {wiping&&marked>0?wipeBox:notice&&(notice==="cleared"||marked>0)&&<div className="ms-restored" role="status">
      <p><b>{notice==="cleared"?"다른 기기에서 답을 모두 지웠어요.":notice==="merged"?"다른 기기에서 쓴 답과 합쳤어요.":
        notice==="moved"?"독해만 답안지로 바꿨어요.":"전에 쓰던 답 "+before.current+"개를 불러왔어요."}</b>
        {notice==="cleared"?"처음부터 새로 쓰세요.":started.current<0?"모두 썼어요. 확인하고 제출하세요.":started.current+first+"번부터 이어서 쓰세요."}</p>
      {notice!=="cleared"&&again}</div>}
    <div className="ms-line"><h2>{page===pages?"제출 전 확인":count===45?(reading?"독해만 OMR":"듣기 포함 OMR"):"OMR 답안지"}</h2>
      <strong aria-live="polite">{marked} / {len}개</strong></div>
    <progress max={len} value={marked} aria-label="입력한 답"/>
    {page===pages?<div className="ms-panel">
      <p>{first}~{count}번 · 번호를 누르면 답을 고칠 수 있어요.</p>
      {marked<len&&<p className="ms-count">쓴 답 {marked}개 <b>안 쓴 답 {len-marked}개</b></p>}
      <div className="ms-review">{answers.map((v,i)=>
        <button key={i} disabled={busy} onClick={()=>editNumber(i+first)} className={!v?"missing":""}>
          {i+first}번<b>{v||"안 씀"}</b></button>)}</div>
      {error&&<p role="alert">{error}</p>}
      {IS_STAFF_VIEW?<p>선생님 화면에서는 제출할 수 없어요.</p>:full?<>
        <p role="alert">이 회차는 두 번 모두 응시했어요.</p><button className="ms-main" onClick={onResult}>결과 보기</button></>:marked===len?
        <button className="ms-main" disabled={busy} onClick={send}>{busy?"채점 중…":"제출하고 채점하기"}</button>:<>
        <button className="ms-main" disabled={busy} onClick={()=>editNumber(first+answers.indexOf(0))}>빈칸 {len-marked}개 채우기</button>
        {marked>0&&<button className="ms-second" disabled={busy} onClick={()=>ask(noListening?"listening":"blank")}>
          {busy?"채점 중…":"빈칸 두고 제출하기"}</button>}</>}
      {!notice&&marked>0&&again}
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
      {saved&&<p className={"ms-saved"+(failed?" is-lost":"")} role="status">{saved}</p>}
      <p className="ms-help">같은 답을 한 번 더 누르면 지워져요.</p>
    </>}
    {asking==="blank"&&<Ask title={"안 쓴 문제가 "+blanks.length+"개 있어요"} close={()=>ask("")}
      actions={[["돌아가서 채우기",()=>{ask("");editNumber(blanks[0]);}],["그대로 제출하기",send]]}>
      {spans(blanks)}은 틀린 것으로 채점돼요. 그대로 제출할까요?</Ask>}
    {asking==="listening"&&<Ask title="듣기를 안 했나요?" close={()=>ask("")}
      actions={[["독해만으로 바꾸기",onReading],["듣기 포함으로 제출하기",()=>ask("blank")],["돌아가기",()=>ask("")]]}>
      독해만으로 바꾸면 듣기 37점은 만점으로 계산해요. 듣기 포함으로 내면 1~17번은 틀린 것으로 채점돼요.</Ask>}
  </section>;
}
