import {useState} from "react";
import {shelfFor,shelves} from "../../domain/bookShelves.mjs";
import {pictures,lectureBooks,vocabSelection} from "../../domain/bookDrawer.mjs";
import {vocaBookForTitle} from "../../domain/voca.jsx";
import {MotherSheet} from "./MotherSheet.jsx";
import {ReadingContents,ChapterContents} from "./ReadingContents.jsx";
import "./books.css";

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
    const contents=!!(row.notebookShelf&&C.notebookAuth);
    const chapters=(areaId==="grammar"&&name==="문법-천일문-고등그래머")||(areaId==="syntax"&&name==="구문-천일문-기본");
    const action=paused?"일시정지":hw?"숙제 TEST":vocab?"단어 TEST":row.omr?"OMR 답안지":contents||chapters?"목차 보기":videoKey?"강의 보기":"교재 정보";
    rows.push({...row,key,shelf,vocab,contents,chapters,videoKey,hw,paused,action,urls:pictures(name,areaId,row)});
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
  const books=mine(C),selected=books.find(b=>b.key===key&&!b.paused);
  function select(book){
    if(book.hw)return C.goTab("voca");
    if(book.vocab)return C.goTab("voca",{vocaTask:{book:book.vocab,lecs:[]}});
    if(book.videoKey&&!book.omr&&!book.contents&&!book.chapters)return C.goTab("videos",{videoBook:book.videoKey});
    choose(book.key);
    window.scrollTo(0,0);
  }
  const back=()=>{choose("");window.scrollTo(0,0);};
  if(selected?.omr)return <MotherSheet key={JSON.stringify([C.studentId,selected.key,selected.omr.code])} studentId={C.studentId}
    tasks={C.motherTasks} lookupFailed={C.motherLookupFailed} onSaved={C.onMotherSaved}
    book={selected} drafts={drafts} busyRef={busyRef} onBack={back}/>;
  if(selected)return <section className="ms-books">
    <button className="ms-link" onClick={back}>‹ 내 교재</button>
    <div className="ms-panel"><small>{labels[selected.shelf]}</small><h2>{selected.name}</h2>
      {selected.chapters&&selected.videoKey&&<button className="ms-main" onClick={()=>C.goTab("videos",{videoBook:selected.videoKey})}>강의 보기</button>}
      {selected.contents?<ReadingContents key={selected.key} book={selected} auth={C.notebookAuth}/>:
        selected.chapters?<ChapterContents area={selected.areaId}/>:<p>이 교재의 공부 범위는 숙제에서 확인하세요.</p>}
      <div className="ms-actions">
        {selected.contents&&selected.videoKey&&<button onClick={()=>C.goTab("videos",{videoBook:selected.videoKey})}>강의 보기</button>}
        <button className={selected.contents||selected.chapters?"":"ms-main"} onClick={()=>C.goTab("tasks")}>숙제 확인</button>
      </div></div>
  </section>;
  return <section className="ms-books">
    <div className="ms-line"><h2>내 교재 <small>{books.length}권</small></h2>
      <button className="ms-link" onClick={()=>C.goTab("voca",{shelfOnly:true})}>단어장 전체 ›</button></div>
    {C.vocaHwDue&&!books.some(b=>b.hw&&!b.paused)&&<button className="ms-main" onClick={()=>C.goTab("voca")}>오늘의 단어 숙제 TEST</button>}
    {key&&<p role="status">교재 배정이 바뀌었어요. 목록에서 다시 골라 주세요.</p>}
    {!books.length&&<div className="ms-panel">표시할 교재가 없어요. 배정받은 교재가 있다면 새로고침해 주세요.</div>}
    <div className="ms-grid">{books.map(b=><button className="ms-book" key={b.key} disabled={b.paused} onClick={()=>select(b)}>
      <Cover book={b}/><small>{labels[b.shelf]}</small>
      <strong>{b.name.replace(/^(단어|독해|문법|구문|듣기|모의고사)-/,"").replace(/-/g," ")}</strong>
      <span className={b.hw?"ms-due":"ms-do"}>{b.action}{!b.paused&&" ›"}</span>
    </button>)}</div>
  </section>;
}
