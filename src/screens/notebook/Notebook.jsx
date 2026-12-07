import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { flushSync } from "react-dom";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { InkPage } from "./InkPage.jsx";
import {WordCard, WordList} from "./WordPanel.jsx";
import {speakableWord} from "./wordSpeech.mjs";
import { lastPage, openJournal, request, undoTarget, visibleInk } from "./journal.mjs";
import "./notebook.css";

GlobalWorkerOptions.workerSrc = worker;

const iconPaths = {
  move: "M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3",
  back: "m14 5-7 7 7 7",
  next: "m9 5 7 7-7 7",
  pen: "m4 20 4.5-1 12-12a2 2 0 0 0-3.5-3.5l-12 12L4 20Zm11-14 3.5 3.5",
  word: "M4 14v-3a8 8 0 0 1 16 0v3M4 12h3v7H5a1 1 0 0 1-1-1Zm16 0h-3v7h2a1 1 0 0 0 1-1Z",
  book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14",
};
const toolNames = {pen:"펜", move:"화면 이동", word:"낱말 듣기", remove:"획 지우기", mask:"부분 지우기"};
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

export default function Notebook({ assignment, auth, close }) {
  const [doc,setDoc] = useState(null), [events,setEvents] = useState([]), [error,setError] = useState("");
  const [page,setPage] = useState(1), [zoom,setZoom] = useState(100);
  const [tool,setTool] = useState(() => Math.min(window.innerWidth,window.innerHeight) <= 580 ? "move" : "pen");
  const [finger,setFinger] = useState(false), [status,setStatus] = useState("자료 여는 중");
  const [moreTools,setMoreTools] = useState(false);
  const scroll = useRef(null), journal = useRef(null), opener = useRef(document.activeElement), back = useRef(null);
  const [meta,setMeta]=useState(null), [word,setWord]=useState(null), [list,setList]=useState(false), [speechNote,setSpeechNote]=useState("");
  const utterance=useRef(null);
  const penAt=useRef(-1e9);   // [194차수] 펜이 화면에 마지막으로 닿아 있던 때
  function notePen(e) { if (e.pointerType === "pen" && (e.type !== "pointermove" || e.buttons)) penAt.current = e.timeStamp; }
  function stopVoice() {
    const current=utterance.current; utterance.current=null;
    if (current) window.speechSynthesis?.cancel();
  }
  function clearWord() { stopVoice(); setWord(null); setSpeechNote(""); }
  function speak(text) {
    stopVoice(); setSpeechNote("");
    const engine=window.speechSynthesis;
    const voices=engine?.getVoices().filter(v=>v.localService && /^en(?:[-_]|$)/i.test(v.lang)) || [];
    if (!voices.length || !window.SpeechSynthesisUtterance) {setSpeechNote("기기의 영어 음성을 확인해 주세요.");return;}
    const u=new SpeechSynthesisUtterance(speakableWord(text));
    u.voice=voices.find(v=>/^en[-_]US/i.test(v.lang)) || voices[0]; u.lang=u.voice.lang; u.rate=.9;
    u.onerror=()=>{if(utterance.current===u) setSpeechNote("발음을 재생하지 못했어요. 다시 듣기를 눌러 주세요.");};
    utterance.current=u; engine.speak(u);
  }
  function pickWord(box,message) {
    clearWord(); setWord(box); if (box) speak(box.text); else setSpeechNote(message);
  }
  function chooseTool(id) {
    clearWord();
    setTool(id);
    if (id === "word" || id === "move" || id === "pen") setFinger(false);
  }
  useEffect(() => {
    const saved = document.body.style.overflow;
    document.body.style.overflow = "hidden"; back.current?.focus();
    const dialog = back.current?.closest("dialog");
    dialog?.showModal();
    const prev = opener.current;
    window.speechSynthesis?.getVoices();
    return () => { stopVoice(); document.body.style.overflow = saved; prev?.focus(); };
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
  function turn(next) {
    if (next < 1 || next > doc.numPages) return;
    journal.current.append({kind:"page",page:next});
    clearWord(); setPage(next); scroll.current?.scrollTo(0,0);
  }
  function scale(ratio,x,y) {
    const sc = scroll.current, paper = sc?.firstElementChild;
    if (!paper) return;
    const before = paper.getBoundingClientRect();
    const sx = x ?? sc.getBoundingClientRect().left+sc.clientWidth/2;
    const sy = y ?? sc.getBoundingClientRect().top+sc.clientHeight/2;
    const px = (sx-before.left)/before.width, py=(sy-before.top)/before.height;
    flushSync(() => setZoom(z=> Math.min(275,Math.max(100,z*ratio))));
    const after = paper.getBoundingClientRect();
    sc.scrollLeft += after.left+after.width*px-sx;
    sc.scrollTop += after.top+after.height*py-sy;
  }
  const target = undoTarget(events,page,journal.current?.device);
  const locked = !finger && tool !== "word" && tool !== "move";
  const touchHint = locked ? "한 손가락 잠금 · 두 손가락 이동·확대" : finger ? "손가락 사용 중" :
    tool === "word" ? "영어 단어를 톡 누르세요" : "밀어서 이동 · 두 손가락 확대";
  return createPortal(<dialog className="nb-room" aria-label="본문노트 수업실" onPointerDownCapture={notePen} onPointerMoveCapture={notePen} onPointerUpCapture={notePen} onCancel={e=>{e.preventDefault();close();}}>
    <header className="nb-head"><button ref={back} onClick={close} aria-label="수업 목록"><ReaderIcon name="back"/><span>수업 목록</span></button>
      <div><h1>{assignment.title}</h1>
        {doc && !error && !list && <div className="nb-mode" role="status" data-locked={locked}>
          <b>{toolNames[tool]}</b><span>{touchHint}</span>
        </div>}
      </div>
      {!error && <output className="nb-status" data-saved={status==="내 계정에 저장됨"} aria-live="polite">{status}</output>}
    </header>
    {error ? <p role="alert" className="nb-message">{error}</p> : !doc ? <p className="nb-message">본문노트를 열고 있어요…</p> : <>
      {list ? <WordList auth={auth} assignment={assignment.id} meta={meta} events={events} close={()=>setList(false)}
        onDenied={message=>{journal.current?.close();setError(message);}}/> : <>
      <nav className="nb-tools" aria-label="필기 도구" data-expanded={moreTools}>
        {Object.entries(toolNames).map(([id,label])=>
          <button key={id} className={["remove","mask"].includes(id)?"nb-extra":undefined} aria-pressed={tool===id} onClick={()=>chooseTool(id)}>{iconPaths[id] && <ReaderIcon name={id}/>}{label}</button>)}
        <button className="nb-extra" disabled={!target} onClick={()=>journal.current.append({kind:"undo",page,target:target.id})}>되돌리기</button>
        <button className="nb-finger nb-extra" aria-pressed={finger} onClick={()=>{
          if (!finger && (tool === "word" || tool === "move")) chooseTool("pen");
          setFinger(!finger);
        }}>손가락 필기</button>
        <button className="nb-extra" onClick={()=>{clearWord();setList(true);}}><ReaderIcon name="book"/>내 단어</button>
        <button className="nb-more" aria-expanded={moreTools} onClick={()=>setMoreTools(!moreTools)}>{moreTools?"도구 접기":"도구 더보기"}</button>
      </nav>
      <div className="nb-reader">
      <TurnButton className="nb-turn nb-prev" disabled={page===1} onTurn={()=>turn(page-1)} label="이전 쪽" icon="back" penAt={penAt}/>
      <div className="nb-scroll" ref={scroll} data-locked={locked}>
        <InkPage key={page} doc={doc} page={page} ink={visibleInk(events,page)} tool={tool} locked={locked}
          append={journal.current.append} zoom={zoom} setZoom={scale} scrollRef={scroll} onTurn={turn} onError={setError} onWord={pickWord} selectedBox={word} penAt={penAt}/>
      </div>
      <TurnButton className="nb-turn nb-next" disabled={page===doc.numPages} onTurn={()=>turn(page+1)} label="다음 쪽" icon="next" penAt={penAt}/>
      {word ? <WordCard key={page+":"+word.x+":"+word.y} box={word} page={page} meta={meta} events={events} append={journal.current.append}
        replay={()=>speak(word.text)} speechNote={speechNote} close={clearWord}/> : speechNote && <p className="nb-speech" role="status">{speechNote}</p>}
      <footer className="nb-foot"><strong className="nb-position" style={{"--read":(100*page/doc.numPages)+"%"}} aria-live="polite">{page} / {doc.numPages}쪽</strong>
        <div className="nb-zoom"><button disabled={zoom<=100} onClick={()=>scale(1/1.25)} aria-label="축소">−</button>
        <span>{Math.round(zoom)}%</span><button disabled={zoom>=275} onClick={()=>scale(1.25)} aria-label="확대">＋</button></div></footer>
      </div>
    </>}</>}
  </dialog>,document.body);
}
