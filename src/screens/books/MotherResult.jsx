import {sameRoundDrafts} from "./roundStudy.mjs";
import {Suspense,useEffect,useRef,useState} from "react";
import {MotherFeedback} from "../../ui/MotherFeedback.jsx";
import {motherFeedback} from "../../domain/motherFeedback.mjs";
import {request} from "../notebook/journal.mjs";
import {Notebook,examLesson,examQuestion} from "./ReadingContents.jsx";
import {MotherReview} from "./MotherReview.jsx";
import {ListenEntry,ScriptStudy} from "../../rooms/listen/ListenEntry.jsx";
import {motherExam} from "../../rooms/listen/logic.mjs";
import {TRIES,count as filled} from "./motherDrafts.mjs";

export const dayName=day=>Number(day.slice(5,7))+"월 "+Number(day.slice(8,10))+"일";
const sentOn=iso=>dayName(new Date(Date.parse(iso)+9*3600000).toISOString());

// 되돌릴 수 없는 일을 하기 전에 한 번 묻는 창.
export function Ask({title,children,actions,close}){
  const box=useRef(null);
  useEffect(()=>{const el=box.current;el.showModal();return ()=>el.close();},[]);
  return <dialog ref={box} className="ms-ask" aria-label={title} onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{if(e.target===box.current)close();}}>
    <div><h3>{title}</h3><p>{children}</p>
      {actions.map(([label,run],i)=><button type="button" key={label} className={i?"":"ms-main"} onClick={run}>{label}</button>)}</div>
  </dialog>;
}

// 내가 쓴 답. 정답 번호는 서버도 보내지 않는다.
function MyAnswers({attempt,first}){
  return <div className="ms-review ms-mine">{attempt.answers.map((v,i)=>{
    const wrong=attempt.wrong.includes(first+i);
    return <div key={i} className={!v?"missing":wrong?"wrong":""}>{first+i}번<b>{v?v+(wrong?" ✕":""):"안 씀"}</b></div>;
  })}</div>;
}

// 낸 회차를 다시 열면 나오는 결과표. 연습과 숙제는 응시 횟수를 따로 세므로 묶음도 따로 보여 준다.
export function MotherResult({showAnswers=false,studentId,book,store,round,first,start,done,tasks,auth,onBack,onBooks,openSheet}){
  const {code,count}=book.omr,len=count-first+1;
  const sets=new Map();
  for(const a of store.box.attempts)if(a.round===round&&a.first===first){
    if(!sets.has(a.homeworkId))sets.set(a.homeworkId,[]);
    sets.get(a.homeworkId).push(a);
  }
  const [chosen,choose]=useState(start),[seen,look]=useState(null);
  const [mine,showMine]=useState(showAnswers),[asking,ask]=useState(false);
  const [paper,setPaper]=useState(null),[lesson,openLesson]=useState(null);
  const [script,setScript]=useState("");   // [254차수] 틀린 듣기 번호만 스크립트 공부
  const shelf="shelf-"+code;
  useEffect(()=>{
    if(!auth)return;
    const ctrl=new AbortController();
    request(auth,shelf,"contents",null,ctrl.signal).then(data=>{
      if(!ctrl.signal.aborted)setPaper(data.rows?.find(row=>row.round===round&&Array.isArray(row.numbers))||null);
    }).catch(()=>{});   // 목차를 못 받아도 결과표는 그대로 보인다.
    return ()=>ctrl.abort();
  },[auth?.student,auth?.token,shelf,round]);
  const head=<div className="ms-title"><button className="ms-link" onClick={onBack}>‹ {book.exam?"학습 선택":"회차 선택"}</button>
    <small>{book.name} · {round}회</small></div>;
  const home=sets.has(chosen)?chosen:[...sets.keys()].at(-1),list=sets.get(home);
  if(!list){
    const wait=store.box.phase==="wait";
    return <section className="ms-books">{head}<div className="ms-panel">
      <p role={wait?"status":"alert"}>{wait?"결과를 불러오고 있어요…":"결과를 불러오지 못했어요. "+store.box.why}</p>
      {!wait&&<button className="ms-main" onClick={()=>store.load(true)}>다시 불러오기</button>}</div></section>;
  }
  const at=Math.min(seen??list.length-1,list.length-1),attempt=list[at];
  const task=home&&tasks.find(t=>t.id===home),slot={round,first,homeworkId:home};
  const name=(id,rows)=>!id?"연습":rows[0].homeworkDay?dayName(rows[0].homeworkDay)+" 숙제":"숙제";
  const others=list.filter(a=>a!==attempt),again=new Set(attempt.wrong.filter(n=>others.some(a=>a.wrong.includes(n))));
  const report=a=>motherFeedback({...a,code,count:len});
  const canTry=list.length<TRIES&&(!home||!!task),writing=filled(store.get(slot));
  // 지난 숙제는 다시 낼 수 없다. 그때는 연습으로 풀 수 있게 한다.
  const practice={round,first,homeworkId:null},drafted=home?filled(store.get(practice)):0;
  const canPractice=!!home&&!task&&!sets.has(null);
  const lessons=paper&&(n=>{
    const num=n===42?41:n;
    return paper.numbers.includes(num)?["note","test"].map(kind=>({label:examQuestion(num)+" "+(kind==="note"?"본문노트":"TEST"),
      open:()=>openLesson(examLesson(shelf,paper,num,kind))})):null;
  });
  const linked=code==="r3"&&/^20\d\d-\d\d-g3$/.test(paper?.exam)?paper.exam:"";
  const exam=first===1?(motherExam(code,round)||linked):"",missed=!!exam&&attempt.wrong.some(n=>n<=17);
  // [258차수] 같은 회차 답을 새로 쓰는 동안에는 듣기 정답이 나오는 스크립트를 잠근다.
  const rewriting=!!exam&&(store.box.failed||store.box.phase==="wait"||sameRoundDrafts(slot,store.list()).length>0);
  if(script&&exam&&!rewriting)return <ScriptStudy studentId={studentId} examId={exam} query={script==="all"?null:script} onBack={()=>setScript("")}/>;
  return <section className="ms-books">{head}
    {sets.size>1&&<div className="ms-ranges ms-sets" role="group" aria-label="응시한 곳">{[...sets].map(([id,rows])=>
      <button key={id||"p"} aria-pressed={id===home} onClick={()=>{choose(id);look(null);}}>{name(id,rows)}</button>)}</div>}
    <div className="ms-panel ms-result" role={done?"status":undefined}>
      {list.length>1?<div className="ms-tries" role="group" aria-label="응시별 점수">{list.map((a,i)=>{
        const {shown,band}=report(a);
        return <button key={i} type="button" aria-current={i===at||undefined} onClick={()=>look(i)}>
          <small>{i+1}번째 응시</small><strong>{shown}점</strong><small>{sentOn(a.at)}{band!==null&&" · "+band+"등급"}</small></button>;
      })}</div>:<small>{done?"제출 완료":sentOn(attempt.at)+" 응시"} · {first}~{count}번</small>}
      <MotherFeedback key={home+"-"+at} attempt={{...attempt,code,round,first,count:len}} again={again} lesson={lessons} bare={list.length>1}/>
      {attempt.wrong.length>0&&<div className="ms-restored"><p><b>틀린 번호를 책에서 다시 풀어 보세요.</b>{missed?"독해 정답은 알려 주지 않아요. 듣기는 스크립트로 공부해요.":"정답은 알려 주지 않아요."}</p></div>}
      {rewriting&&<p className="ms-note">{store.box.failed||store.box.phase==="wait"?"제출 기록을 확인한 뒤에 복습할 수 있어요.":"지금 쓰는 답을 내면 듣기 스크립트 공부가 열려요."}</p>}
      {exam&&!rewriting&&<ListenEntry key={exam} examId={exam} wrong={attempt.wrong} onOpen={(_,q)=>setScript(q||"all")} style={{width:"100%",padding:"12px 14px"}}/>}
      <button className="ms-soft" aria-expanded={mine} onClick={()=>showMine(!mine)}>{mine?"내가 쓴 답 접기 ⌃":"내가 쓴 답 보기 ⌄"}</button>
      {mine&&<MyAnswers attempt={attempt} first={first}/>}
      {done&&<p className="ms-note">{home?name(home,list)+"로 제출했어요.":"연습 결과를 저장했어요. 숙제에는 반영되지 않아요."}</p>}
      {done&&<MotherReview {...{store,book,first}}/>}
      {!done&&canTry&&(writing?<button className="ms-main" onClick={()=>openSheet(slot)}>이어 쓰기 · {writing}개 씀</button>:
        <button className="ms-main" onClick={()=>ask(true)}>{round}회 다시 응시</button>)}
      {!canTry&&list.length>=TRIES&&<p className="ms-note">두 번 모두 응시했어요.</p>}
      {canPractice&&!drafted&&<button onClick={()=>openSheet(practice)}>{round}회 연습으로 풀기</button>}
      {drafted>0&&<button onClick={()=>openSheet(practice)}>연습으로 쓰던 답 이어 쓰기 · {drafted}개 씀</button>}
      {done&&<button className="ms-main" onClick={onBooks}>내 교재로</button>}
    </div>
    {asking&&<Ask title={round+"회를 다시 응시할까요?"} close={()=>ask(false)}
      actions={[["다시 응시하기",()=>openSheet(slot)],["돌아가기",()=>ask(false)]]}>
      빈칸 {len}개로 새로 시작해요. 처음 점수 {report(list[0]).shown}점은 그대로 남아요. 이번이 마지막 응시예요.</Ask>}
    {lesson&&<Suspense fallback={<p role="status">본문노트를 열고 있어요…</p>}>
      <Notebook assignment={lesson} auth={auth} close={()=>openLesson(null)} onBooks={onBooks}/></Suspense>}
  </section>;
}
