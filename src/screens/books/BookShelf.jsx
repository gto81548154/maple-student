import {useState} from "react";
import {shelfFor,shelves} from "../../domain/bookShelves.mjs";
import {pictures,lectureBooks,vocabSelection} from "../../domain/bookDrawer.mjs";
import {vocaBookForTitle} from "../../domain/voca.jsx";
import {MotherSheet} from "./MotherSheet.jsx";
import {ReadingContents,ChapterContents} from "./ReadingContents.jsx";
import "./books.css";
import "./study.css";
import {StudyIcon} from "./StudyIcon.jsx";

const labels=Object.fromEntries(shelves);
function mine(C){
  const rows=[],seen=new Set();
  const vocabIds=vocabSelection(C.student,C.drawer).ids;
  for(const row of C.drawer){
    const {areaId,bookId,name}=row, key=areaId+"::"+bookId;
    const ids=areaId==="vocab"?vocabIds:C.student.assignedBooks?.[areaId];
    if(!Array.isArray(ids)||!ids.some(id=>String(id)===String(bookId))||seen.has(key))continue;
    seen.add(key);
    const shelf=shelfFor(areaId,name);
    const vocab=areaId==="vocab" && vocaBookForTitle(name);
    const video=C.studentVideos.find(v=>v.areaId===areaId&&String(v.bookId)===String(bookId));
    const videoKey=video && lectureBooks([video],C.drawer).keys().next().value;
    const paused=C.student.pausedBooks?.includes(key);
    const hw=C.vocaHwDue && vocab && C.taskVoca?.book===vocab;
    const exam=!!C.notebookAuth&&["r1","r2","r3"].includes(row.omr?.code);
    const contents=!!(row.notebookShelf&&C.notebookAuth)||exam;
    const chapters=(areaId==="grammar"&&name==="문법-천일문-고등그래머")||(areaId==="syntax"&&name==="구문-천일문-기본");
    const choice=exam||!!(videoKey&&(contents||chapters));
    const textbook=contents&&areaId==="naesin_textbook"&&row.notebookShelf?.startsWith("tx");
    const action=paused?"일시정지":hw?"숙제 TEST":vocab?"단어 TEST":exam?"회차 선택":row.omr?"OMR 답안지":textbook?(choice?"본문노트 · TEST · 강의":"본문노트 · TEST"):choice?(contents?"본문노트 · 강의":"목차 · 강의"):contents||chapters?"목차 보기":videoKey?"강의 보기":"교재 정보";
    rows.push({...row,key,shelf,vocab,exam,textbook,contents,chapters,choice,videoKey,hw,paused,action,urls:pictures(name,areaId,row)});
  }
  const order=shelves.map(([key])=>key);
  return rows.sort((a,b)=>order.indexOf(a.shelf)-order.indexOf(b.shelf));
}

function Cover({book}){
  const [index,set]=useState(0);
  return <span className="ms-cover" aria-hidden="true">{book.urls[index]?
    <img loading="lazy" referrerPolicy="no-referrer" src={book.urls[index]} alt="" onError={()=>set(index+1)}/>:
    <b>{labels[book.shelf]}</b>}</span>;
}

export function BookShelf({C,busyRef,drafts}){
  const [key,choose]=useState("");
  const [mode,setMode]=useState("");
  function switchMode(next){setMode(next);window.scrollTo(0,0);}
  const books=mine(C),selected=books.find(b=>b.key===key&&!b.paused);
  function select(book){
    if(book.hw)return C.goTab("voca");
    if(book.vocab)return C.goTab("voca",{vocaTask:{book:book.vocab,lecs:[]}});
    if(book.videoKey&&!book.omr&&!book.contents&&!book.chapters)return C.goTab("videos",{videoBook:book.videoKey});
    switchMode("");
    choose(book.key);
  }
  const back=()=>{choose("");window.scrollTo(0,0);};
  const menu=()=>switchMode("");
  if(selected?.omr)return <MotherSheet key={JSON.stringify([C.studentId,selected.key,selected.omr.code])} studentId={C.studentId}
    tasks={C.motherTasks} lookupFailed={C.motherLookupFailed} onSaved={C.onMotherSaved}
    book={selected} drafts={drafts} busyRef={busyRef} auth={selected.exam?C.notebookAuth:null} onBack={back} cover={<Cover book={selected}/>}/>;
  if(selected?.choice&&!mode)return <section className="ms-books">
    <button className="ms-link" onClick={back}>‹ 내 교재</button>
    <div className="ms-panel ms-choice">
      <Cover book={selected}/>
      <small>{labels[selected.shelf]}</small>
      <h2>{selected.name.replace(/^[^-]+-/,"").replace(/-/g," ")}</h2>
      <div className="ms-modes">
        <button type="button" onClick={()=>switchMode("reading")}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>
          {selected.textbook?"본문노트 + TEST":selected.contents?"본문노트":"목차 보기"}
        </button>
        <button type="button" className="ms-main" onClick={()=>C.goTab("videos",{videoBook:selected.videoKey})}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4h18v16H3zM10 8l6 4-6 4Z"/></svg>
          강의 보기
        </button>
      </div>
    </div>
  </section>;
  if(selected)return <section className="ms-books">
    <div className="ms-line">
      <button className="ms-link" onClick={back}>‹ 내 교재</button>
    </div>
    <div className="ms-panel"><small>{labels[selected.shelf]}</small><h2>{selected.name.replace(/^(단어|독해|문법|구문|듣기|모의고사)-/,"").replace(/-/g," ")}</h2>
      {selected.choice&&<button className="ms-link" onClick={menu}>‹ 학습 선택</button>}
      {selected.contents?<ReadingContents onBooks={back} key={JSON.stringify([C.studentId,selected.key,selected.notebookShelf])} book={selected} auth={C.notebookAuth}/>:
        selected.chapters?<ChapterContents area={selected.areaId}/>:<p>이 교재의 공부 범위는 숙제에서 확인하세요.</p>}
      <div className="ms-actions">
        {selected.videoKey&&<button onClick={()=>C.goTab("videos",{videoBook:selected.videoKey})}>강의 보기</button>}
        <button className={selected.contents||selected.chapters?"":"ms-main"} onClick={()=>C.goTab("tasks")}>숙제 확인</button>
      </div></div>
  </section>;
  return <section className="ms-books">
    <div className="ms-line"><h2>내 교재 <small>{books.length}권</small></h2>
      <div className="ms-shortcuts">
        <button className="ms-link" onClick={()=>C.goTab("voca",{shelfOnly:true})}>단어 교재 ›</button>
        {C.studentVideos.length>0&&<button className="ms-link" onClick={()=>C.goTab("videos")}>전체 강의 ›</button>}
      </div>
    </div>
    <button type="button" className="ms-mock-entry" onClick={()=>C.goTab("mock")}>
      <span className="study-symbol"><StudyIcon name="paper"/></span>
      <span><b>일반 모의고사</b><small>시험 응시 · 채점 결과 · 듣기 복습</small></span>
      <StudyIcon name="next"/>
    </button>
    {C.vocaHwDue&&!books.some(b=>b.hw&&!b.paused)&&<button className="ms-main" onClick={()=>C.goTab("voca")}>오늘의 단어 숙제 TEST</button>}
    {key&&<p role="status">교재 배정이 바뀌었어요. 목록에서 다시 골라 주세요.</p>}
    {!books.length&&<div className="ms-panel">표시할 교재가 없어요. 배정받은 교재가 있다면 새로고침해 주세요.</div>}
    {[["regular","정규 교재"],["school","내신 교재"]].map(([id,title])=>{
      const list=books.filter(b=>(b.shelf==="nae")===(id==="school"));
      if(!list.length)return null;
      return <section className="ms-collection" key={id} aria-label={title}>
        <h3>{title} <span>{list.length}권</span></h3>
        <div className="ms-grid">{list.map(b=><button className="ms-book" key={b.key} disabled={b.paused} onClick={()=>select(b)}>
      <Cover book={b}/><small>{labels[b.shelf]}</small>
      <strong>{b.name.replace(/^(단어|독해|문법|구문|듣기|모의고사)-/,"").replace(/-/g," ")}</strong>
      <span className={b.hw?"ms-due":"ms-do"}>{b.action}{!b.paused&&" ›"}</span>
    </button>)}</div>
      </section>;
    })}
  </section>;
}
