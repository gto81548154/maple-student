import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { Pages } from "./Pages.jsx";
import { PenTray, StrokeSample } from "./PenTray.jsx";
import { arrowStep, pageLayout, readTools, penTypes, samePen } from "./readerTools.mjs";
import {loadEnglish} from "../../core/english.jsx";
import {WordCard, WordList} from "./WordPanel.jsx";
import { useWordVoice } from "../../ui/useWordVoice.jsx";
import {speakableWord} from "./wordSpeech.mjs";
import { lastPage, openJournal, request, undoTarget } from "./journal.mjs";
import "./notebook.css";
import "./reader.css";

GlobalWorkerOptions.workerSrc = worker;

const iconPaths = {
  home: "M3 11l9-8 9 8v10h-6v-7H9v7H3z",
  up: "m5 15 7-7 7 7", down:"m5 9 7 7 7-7",
  settings:"M4 8h9m4 0h3M4 16h3m4 0h9M13 6h4v4h-4zM7 14h4v4H7z",
  back: "m14 5-7 7 7 7",
  next: "m9 5 7 7-7 7",
  pen: "m4 20 4.5-1 12-12a2 2 0 0 0-3.5-3.5l-12 12L4 20Zm11-14 3.5 3.5",
  word: "M4 14v-3a8 8 0 0 1 16 0v3M4 12h3v7H5a1 1 0 0 1-1-1Zm16 0h-3v7h2a1 1 0 0 0 1-1Z",
  book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14",
};
const toolNames = {pen:"펜", move:"화면 이동", word:"단어 뜻", remove:"획 지우기", mask:"부분 지우기"};
// [194차수] 쪽 넘김 버튼 — 글씨 쓰는 손바닥이 닿아도 안 넘어가게 한다.
//   펜·마우스·키보드는 그대로 넘기고, 손 터치는 "작게 닿아 짧게 톡 누른 것"만 받는다. 펜을 쓴 직후의 손 터치도 버린다.
export function TurnButton({className,label,icon,disabled,onTurn,penAt}) {
  const press = useRef(null);
  function down(e) {
    press.current = e.pointerType !== "touch" ? {ok:true} : {
      ok: Math.max(e.width||0,e.height||0) <= 60 && e.timeStamp-(penAt.current||-1e9) >= 700,
      x:e.clientX, y:e.clientY, time:e.timeStamp,
    };
  }
  function up(e) {
    const p = press.current;
    if (p && e.pointerType === "touch" && (e.timeStamp-p.time > 450 || Math.hypot(e.clientX-p.x,e.clientY-p.y) > 12)) p.ok = false;
  }
  function click(e) {
    const p = press.current; press.current = null;
    if (e.detail === 0 || p?.ok) onTurn();
  }
  return <button className={className} disabled={disabled} aria-label={label} onPointerDown={down} onPointerUp={up}
    onPointerCancel={()=>{press.current=null;}} onClick={click}><ReaderIcon name={icon}/></button>;
}
function ReaderIcon({name}) {
  return <svg className="nb-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={iconPaths[name]}/>
  </svg>;
}

export default function Notebook({ assignment, auth, close, onBooks }) {
  useEffect(()=>{loadEnglish();},[]);
  const [doc,setDoc]=useState(null), [events,setEvents]=useState([]), [error,setError]=useState("");
  const [layout,setLayout]=useState(null),[page,setPage]=useState(1),[zoom,setZoom]=useState(100);
  const [tool,setTool]=useState("word"),[tray,setTray]=useState(false);
  const [prefs,update]=useState(()=>readTools(auth.student));
  const {direction,pen,favorites}=prefs;
  const vertical=direction==="vertical";
  const [finger,setFinger]=useState(false), [status,setStatus]=useState("자료 여는 중");
  const [moreTools,setMoreTools]=useState(false), [lastInk,inkAt]=useState(null);
  const pages=useRef(null),journal=useRef(null),opener=useRef(document.activeElement),back=useRef(null);
  const [meta,setMeta]=useState(null), [word,setWord]=useState(null), [list,setList]=useState(false);
  const { speak, stopVoice, speechNote }=useWordVoice();
  const penAt=useRef(-1e9),writing=useRef(false);
  useEffect(()=>{try{localStorage.setItem(prefs.key,JSON.stringify(prefs));}catch{}},[prefs]);
  function notePen(e){if(tray&&e.type==="pointerdown"&&e.target.closest(".nb-scroll"))setTray(false);if(e.pointerType==="pen"&&(e.type!=="pointermove"||e.buttons))penAt.current=e.timeStamp;}
  function clearWord(){stopVoice();setWord(null);}
  function readWord(text){speak(speakableWord(text),.9);}
  function pickWord(box,message){
    setTray(false);setWord(box);
    if(box)readWord(box.text);
    else stopVoice(message);
  }
  function chooseTool(id){
    clearWord();setTray(false);
    setTool(id===tool?"move":id);
    if(id==="word"||id===tool)setFinger(false);
  }
  function apply(p){
    clearWord();setTool("pen");update({...prefs,pen:p});
  }
  useEffect(() => {
    const saved = document.body.style.overflow;
    document.body.style.overflow = "hidden"; back.current?.focus();
    const dialog = back.current?.closest("dialog");
    dialog?.showModal();
    const prev = opener.current;
    return () => { document.body.style.overflow = saved; prev?.focus(); };
  }, []);
  useEffect(() => {
    let active = true, loading, initialized = false;
    const controller = new AbortController();
    const deny = message => { if (active) { stopVoice(); setError(message); journal.current?.close(); } };
    (async () => {
      const meta = await request(auth,assignment.id,"meta",null,controller.signal);
      if (meta.student !== auth.student) throw new Error("학생 계정을 다시 확인해 주세요.");
      const data = await request(auth,assignment.id,"pdf?v="+encodeURIComponent(meta.version),null,controller.signal);
      if (!active) return;
      loading = getDocument({data,isEvalSupported:false,useSystemFonts:true});
      const document = await loading.promise;
      if (!active) return;
      const layout=await pageLayout(document);
      if(!active)return;
      setLayout(layout);
      journal.current = openJournal(auth,assignment.id,meta,(list,label) => {
        if (!active) return;
        if (!initialized) { initialized=true; setPage(Math.min(document.numPages,lastPage(list))); }
        setEvents(list); setStatus(label);
      },deny);
      setMeta(meta); setDoc(document);
    })().catch(err => { if (active) deny(err.message || "자료를 열지 못했어요."); });
    function accountChanged(e) {
      if (e.key === "maple:review-account" || e.key === "mapl_student_link_v1") deny("학생 계정이 바뀌었어요. 수업 목록으로 돌아가 주세요.");
    }
    function resume(e) { if (e.persisted) location.reload(); }
    window.addEventListener("storage",accountChanged); window.addEventListener("pageshow",resume);
    return () => { active=false; controller.abort(); journal.current?.close(); loading?.destroy();
      window.removeEventListener("storage",accountChanged); window.removeEventListener("pageshow",resume); };
  }, [assignment.id,auth.student,auth.token]);
  function remember(n){
    if(n===page)return;
    setPage(n);inkAt(null);
    journal.current.append({kind:"page",page:n});
  }
  function turn(n){
    if(!doc||n<1||n>doc.numPages||writing.current)return;
    clearWord();setTray(false);remember(n);
    if(vertical)pages.current?.jump(n);
  }
  useEffect(()=>{
    if(!doc||list||error)return;
    function arrow(e){
      if(writing.current||document.querySelector(".nb-room dialog[open]"))return;
      const step=arrowStep(e);
      if(!step)return;
      e.preventDefault();turn(page+step);
    }
    window.addEventListener("keydown",arrow);
    return ()=>window.removeEventListener("keydown",arrow);
  });
  function append(event){
    if(["pen","mask","remove"].includes(event.kind))inkAt(event.page);
    journal.current.append(event);
  }
  const target=undoTarget(events,lastInk||page,journal.current?.device);
  const locked=!finger&&tool!=="word"&&tool!=="move";
  const touchHint=locked?"두 손가락으로 이동·확대":finger?"손가락 필기 중":
    tool==="word"?"눌러서 뜻 보기 · 밀어서 이동":"밀어서 이동 · 두 손가락으로 확대";
  function cancel(e){
    e.preventDefault();
    if(list){stopVoice();setList(false);}
    else if(tray)setTray(false);
    else if(word)clearWord();
    else close();
  }
  const prev=<TurnButton className="nb-turn nb-prev" disabled={page===1} onTurn={()=>turn(page-1)} label="이전 쪽" icon={vertical?"up":"back"} penAt={penAt}/>;
  const next=<TurnButton className="nb-turn nb-next" disabled={page===doc?.numPages} onTurn={()=>turn(page+1)} label="다음 쪽" icon={vertical?"down":"next"} penAt={penAt}/>;
  const backLabel=assignment.textbook?"교과서 목차":assignment.fromShelf?"지문 목차":"수업 목록";
  return createPortal(<dialog className="nb-room" aria-label="본문노트 수업실" onPointerDownCapture={notePen} onPointerMoveCapture={notePen} onPointerUpCapture={notePen} onCancel={cancel}>
    <header className="nb-head">
      <button className="nb-back" ref={back} onClick={close} aria-label={backLabel}><ReaderIcon name="back"/><span>{backLabel}</span></button>
      <div className="nb-caption"><h1 title={assignment.title}>{assignment.title}</h1>
        {doc&&!error&&!list&&<div className="nb-mode" role="status" data-locked={locked}>
          <b>{tool==="pen"?penTypes[pen.type].label:toolNames[tool]}</b><span>{touchHint}</span>
        </div>}
      </div>
      {onBooks&&<button className="nb-books" onClick={onBooks}><ReaderIcon name="home"/>교재 선택</button>}
      {!error&&<output className="nb-status" data-saved={status==="내 계정에 저장됨"} aria-live="polite">{status}</output>}
    </header>
    {error?<p role="alert" className="nb-message">{error}</p>:!doc?<p className="nb-message">본문노트를 열고 있어요…</p>:<>
      {list&&<WordList auth={auth} assignment={assignment.id} meta={meta} events={events} replay={readWord} speechNote={speechNote} close={()=>{stopVoice();setList(false);}}
        onDenied={message=>{stopVoice();journal.current?.close();setError(message);}}/>}
      <div className="nb-workspace" data-vertical={vertical} hidden={list}>
        <nav className="nb-tools" aria-label="필기 도구" data-expanded={moreTools}>
          <button aria-pressed={tool==="word"} onClick={()=>chooseTool("word")}><ReaderIcon name="word"/>단어 뜻</button>
          <button aria-pressed={tool==="pen"} onClick={()=>{apply(pen);setTray(!tray);}}>
            <ReaderIcon name="pen"/><i style={{background:pen.color}}/>펜</button>
          <button className="nb-settings" aria-label="펜 설정" title="펜 설정" aria-expanded={tray} onClick={()=>{apply(pen);setTray(!tray);}}><ReaderIcon name="settings"/></button>
          {favorites.map((p,i)=><button className="nb-extra nb-pin" key={i} title={penTypes[p.type].label+" · "+p.width}
            aria-label={"빠른 펜 "+(i+1)+" "+penTypes[p.type].label} aria-pressed={tool==="pen"&&samePen(p,pen)}
            onClick={()=>{apply(p);setTray(false);}}><StrokeSample pen={p}/></button>)}
          {["remove","mask"].map(id=><button key={id} className="nb-extra" aria-pressed={tool===id} onClick={()=>chooseTool(id)}>{toolNames[id]}</button>)}
          <button className="nb-extra" disabled={!target} onClick={()=>journal.current.append({kind:"undo",page:target.page,target:target.id})}>되돌리기</button>
          <button className="nb-finger nb-extra" aria-pressed={finger} onClick={()=>{
            if(!finger&&(tool==="word"||tool==="move"))apply(pen);
            setTray(false);setFinger(!finger);
          }}>손가락 필기</button>
          <button className="nb-extra" onClick={()=>{clearWord();setTray(false);setList(true);}}><ReaderIcon name="book"/>내 단어</button>
          <button className="nb-layout" title={vertical?"좌우로 넘기기":"상하로 넘기기"}
            onClick={()=>{clearWord();setTray(false);update({...prefs,direction:vertical?"horizontal":"vertical"});}}>
            <span>쪽 넘김</span>{vertical?"↕ 상하":"↔ 좌우"}</button>
          <button className="nb-more" aria-expanded={moreTools} onClick={()=>setMoreTools(!moreTools)}>{moreTools?"접기":"더보기"}</button>
        </nav>
        <div className="nb-reader">
          {tray&&<PenTray pen={pen} apply={apply} favorites={favorites} keep={favorites=>update({...prefs,favorites})} close={()=>setTray(false)}/>}
          {!vertical&&prev}
          <Pages ref={pages} layout={layout} doc={doc} events={events} page={page} direction={direction} tool={tool} locked={locked}
            append={append} zoom={zoom} changeZoom={setZoom} onTurn={turn} onPage={remember} onError={setError} onWord={pickWord}
            word={word} penAt={penAt} writing={writing} pen={pen}/>
          {!vertical&&next}
          {word?<WordCard key={word.page+":"+word.x+":"+word.y} box={word} page={word.page} meta={meta} auth={auth} events={events} append={append}
            replay={()=>readWord(word.text)} speechNote={speechNote} close={clearWord}/>:speechNote&&<p className="nb-speech" role="status">{speechNote}</p>}
          <footer className="nb-foot">
            <div className="nb-pager">{vertical&&prev}
              <label className="nb-position" style={{"--read":(100*page/doc.numPages)+"%"}}><strong aria-live="polite">{page} / {doc.numPages}쪽</strong>
                <select aria-label="쪽 선택" value={page} onChange={e=>{turn(Number(e.target.value));e.target.blur();}}>
                  {layout.ratios.map((_,i)=><option key={i} value={i+1}>{i+1}쪽</option>)}
                </select>
              </label>
              {vertical&&next}
            </div>
            <div className="nb-zoom">
              <button disabled={zoom<=25} onClick={()=>pages.current.scale(1/1.25)} aria-label="축소">−</button>
              <button title="기본 크기" aria-label="기본 크기" onClick={()=>pages.current.scale(100/zoom)}>{Math.round(zoom)}%</button>
              <button disabled={zoom>=275} onClick={()=>pages.current.scale(1.25)} aria-label="확대">＋</button>
            </div>
          </footer>
        </div>
      </div>
    </>}
  </dialog>,document.body);
}
