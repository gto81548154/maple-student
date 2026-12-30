import {useEffect,useState} from "react";
import {ReadingContents} from "./ReadingContents.jsx";
import {StudyIcon} from "./StudyIcon.jsx";
import {request} from "../notebook/journal.mjs";
import {motherExam,wrongQuery} from "../../rooms/listen/logic.mjs";
import {ScriptStudy} from "../../rooms/listen/ListenEntry.jsx";
import {motherFeedback} from "../../domain/motherFeedback.mjs";
import {reviewState} from "./roundStudy.mjs";

export function RoundStudy({book,studentId,cover,auth,slot,store,sheet,onRounds,onBooks,onSheet,onResult}){
  const [page,set]=useState("menu");
  const move=next=>{set(next);window.scrollTo(0,0);};
  const {round,first,homeworkId}=slot;
  const {code}=book.omr;
  const [linked,link]=useState("");
  const mapped=motherExam(code,round);
  useEffect(()=>{
    if(mapped||!auth||code!=="r3"||first!==1)return;
    const ctrl=new AbortController();
    request(auth,"shelf-"+code,"contents",null,ctrl.signal).then(data=>{
      const id=data.rows?.find(r=>r.round===round)?.exam;
      if(!ctrl.signal.aborted&&/^20\d\d-\d\d-g3$/.test(id))link(id);
    }).catch(()=>{});
    return ()=>ctrl.abort();
  },[code,round,first,mapped,auth?.student,auth?.token]);
  const examId=mapped||linked;
  const state=reviewState(slot,store.box,store.list(),examId);
  const {attempt,locked}=state;
  const wrong=attempt?wrongQuery(attempt.wrong):"";
  const score=attempt?motherFeedback({...attempt,code,count:attempt.answers.length}).shown:null;
  const back=()=>move("menu");
  const header=<div className="ms-line">
    <button type="button" className="ms-link" onClick={onRounds}>‹ 회차 선택</button>
    <button type="button" className="ms-link" onClick={onBooks}>내 교재</button>
  </div>;
  if(page==="listen"&&!locked)return <ScriptStudy key={examId} studentId={studentId} examId={examId}
    query={wrong||null} onBack={back} backLabel="‹ 학습 선택"/>;
  if(page==="notes")return <section className="ms-books">
    <button className="ms-link" onClick={back}>‹ 학습 선택</button>
    <div className="ms-panel"><small>{book.name}</small><h2>{round}회 본문노트 + TEST</h2>
      <ReadingContents book={book} auth={auth} onBooks={onBooks} selectedRound={round}/>
    </div>
  </section>;
  return <section className="ms-books ms-study">{header}
    <div className="round-summary">
      {cover}
      <div><small>{homeworkId?"숙제":"연습"} · {first===1?"듣기 포함":"독해만"} {first}~45번</small>
        <h2>{book.name}</h2>
        <div className="round-details"><b>{round}회</b>{attempt&&<span>{score}점</span>}</div>
      </div>
    </div>
    <h3>학습 선택</h3>
    <div className="round-grid">
      <Action icon="book" title="본문노트 + TEST" detail="지문별 학습" go={()=>move("notes")}/>
      <Action icon="sheet" title="OMR 답안지" detail={sheet.detail} go={onSheet} disabled={!sheet.action}/>
      <Action icon="sound" title="듣기 복습" detail={locked||(wrong?"스크립트 · 오답 "+wrong.split(",").length+"문제":"전체 스크립트")} go={()=>move("listen")} disabled={!!locked}/>
      <Action icon="result" title="채점 결과" detail={attempt?"점수와 틀린 번호":"제출 후 확인"} go={onResult} disabled={!attempt}/>
    </div>
    {sheet.message&&<p role="alert">{sheet.message} {sheet.retry&&<button className="ms-link" onClick={()=>store.load(true)}>다시 불러오기</button>}</p>}
  </section>;
}
function Action({icon,title,detail,go,disabled}){
  return <button type="button" className={"round-action ra-"+icon} onClick={go} disabled={disabled}>
    <span className="study-symbol"><StudyIcon name={icon}/></span>
    <strong>{title}</strong>
    <small>{detail}</small>
  </button>;
}
