import "./dictation.css";
import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { TAP, UI } from "../../theme/tokens.jsx";
import { loadExam } from "./exam.mjs";
import { emptyRecord, gluedParts, progressKey, selectItems } from "./logic.mjs";
import { useProgress } from "./useProgress.jsx";
import { useClip } from "./useClip.jsx";
import { SPEEDS, loadSpeed, saveSpeed } from "./speed.mjs";
import { AudioStatus, useExamAudio } from "./useExamAudio.jsx";
import { checkSolved, useExamRunning } from "./lock.jsx";

const green = "#007b70", blue = "#1c59cf";
const card = { background: UI.card, border: "1px solid " + UI.line, borderRadius: 16, padding: 16, color: UI.text };
const button = { minHeight: TAP, borderRadius: 10, border: "1px solid " + UI.line, background: UI.card,
  color: UI.text, font: "inherit", fontWeight: 700, cursor: "pointer", padding: "8px 12px" };
const link = { ...button, border: 0, color: blue, background: "transparent" };

const name = no => (/^\d+$/.test(no) ? Number(no) : no) + "번";
const who = speaker => /남자|여자/.exec(speaker || "")?.[0] || speaker;

function SentenceText({ parts, shown }) {
  return <p lang="en" style={{  overflowWrap: "anywhere" }}>
    {gluedParts(parts).map((part, i) => typeof part === "string" ? part : <Fragment key={i}>
      {part.words.map((word, j) => <Fragment key={j}>{j > 0 && " "}
        <span style={{ whiteSpace: "nowrap" }}>{j === 0 && part.before}
          <strong aria-label={shown ? undefined : "빈칸"} style={{ display: "inline-block", minWidth: "2.5em",
            textAlign: "center", lineHeight: 1.4, color: green, borderBottom: "2px solid currentColor" }}>
            {shown ? word : "\u00a0"}
          </strong>{j === part.words.length - 1 && part.after}</span></Fragment>)}
    </Fragment>)}
  </p>;
}

function Practice(props) {
  const progress = useProgress(props.studentId, props.examId, props.exam);
  if (!progress.records) return <p role="status">듣기 기록을 불러오고 있어요…</p>;
  return <PracticeDesk key={progress.epoch} {...props} {...progress} />;
}

function PracticeDesk({ studentId, exam, query, back, records, record, reset, storageError, cursor, status, shared, retry }) {
  const clip = useClip(record);
  const source = useExamAudio(clip.audioRef, studentId, exam.audio);
  const missed = query ? selectItems(exam.items, query) : [];
  const [all, setAll] = useState(!missed.length), [speed, setSpeed] = useState(loadSpeed);
  const items = all ? exam.items : missed;
  const steps = items.flatMap(item => item.sentences.map((sentence, i) => ({ item, sentence, i })));
  const [position, setPosition] = useState(() => {
    const resume = steps.findIndex(s => s.sentence.id === cursor && !records[cursor]?.done);
    return resume >= 0 ? resume : Math.max(0, steps.findIndex(s => !records[s.sentence.id]?.done));
  });
  const [shown, setShown] = useState(false);
  function move(next) {
    clip.leaveSentence();
    setShown(false);
    setPosition(next);
  }
  function choose(item, full) {
    const pool = full ? exam.items : missed;
    const start = pool.slice(0, pool.indexOf(item)).reduce((n, q) => n + q.sentences.length, 0);
    const unfinished = item.sentences.findIndex(s => !records[s.id]?.done);
    setAll(full);
    move(start + Math.max(0, unfinished));
    window.scrollTo(0, 0);
  }
  const step = steps[position];
  const entry = records[step?.sentence.id] || emptyRecord;
  // [258차수] 정답을 한 번이라도 봤으면, 다시 가리거나 다른 문장에 다녀와도 횟수를 세지 않는다.
  const free = shown || entry.seen, remaining = 2 - entry.plays, how = { plays: entry.plays, free, rate: speed };
  const { item, sentence, i } = step;
  const complete = q => q.sentences.every(s => records[s.id]?.done);
  const numberCount = qs => qs.reduce((n,q) => {
    const [lo, hi = lo] = String(q.no).split("~").map(Number);
    return n + (hi - lo + 1);
  }, 0);
  const last = position === steps.length - 1;
  function reveal() {
    if (shown) setShown(false);
    else { setShown(true); record(step.sentence.id, "reveal", steps[position + 1]?.sentence.id || ""); }
  }
  return <section className="ml-dict" aria-label="듣기 스크립트 공부">
    <audio ref={clip.audioRef} preload="metadata"
      onLoadedMetadata={clip.onMetadata} onEnded={clip.stop} onPause={event => { if (event.currentTarget.paused) clip.stop(); }} onError={clip.fail} />
    {back}
    <div className="ld-heading"><h2>듣기 복습</h2><span>{exam.title}</span></div>
    {!exam.checked && <p role="note">원장님 확인 전 자료예요. 학생에게는 안 보여요.</p>}
    {storageError && <p role="alert">{storageError}{status === "offline" && " 지금은 이 화면에서만 기록돼요."}</p>}
    {status && <div role="status" style={{ fontSize: 13, color: status === "saved" ? green : UI.text, marginBottom: 8 }}>
      {status === "saving" ? "기록 저장 중…" : status === "saved" ?
        (Object.keys(records).length ? "✓ 서버에 저장됨" : "✓ 서버 연결됨") :
        status === "conflict" ? "다른 기기에서 공부한 기록이 있어요. 최신 기록을 불러왔어요." :
        status === "resetFailed" ? "기록 삭제를 확인하지 못했어요." :
        storageError || !Object.keys(records).length ? "서버 연결을 확인해 주세요." :
        shared ? "임시 기록이에요. 자리를 떠나기 전에 다시 연결해 주세요." : "이 기기에 저장했어요. 연결되면 다시 보낼게요."}
      {(status === "offline" || status === "resetFailed") &&
        <button type="button" style={link} onClick={retry}>다시 연결</button>}
    </div>}
    {missed.length>0 && <div className="ld-missed" aria-label="틀린 듣기 문제">
      <b>오답 먼저</b>
      {missed.map(q => <button key={q.no} aria-pressed={!all && item===q} onClick={()=>choose(q,false)}>
        {name(q.no)}{complete(q)?" ✓":""}</button>)}
    </div>}
    <div className="ld-desk">
      <div className="ld-line">
        <h3 aria-live="polite">{name(item.no)} <span>{who(sentence.speaker)}</span></h3>
        <span>문장 <b>{i+1}</b> / {item.sentences.length}</span>
      </div>
      <div className="ld-track" aria-hidden="true">{item.sentences.map((s,j)=>
        <span key={s.id} className={i===j?"now":records[s.id]?.done?"done":""}/>)}</div>
      <SentenceText parts={sentence.parts} shown={shown} />
      {shown && sentence.say && <div className="ld-tip">
        {sentence.say.split(" & ").map((part,j)=><b key={j}>[{part}]</b>)}{sentence.why}</div>}
      <div className="ld-hint">{free?"정답을 확인한 문장은 횟수 제한 없이 들을 수 있어요.":
        (exam.page || "책이나 종이")+"에 받아쓰세요. 정답을 보기 전에는 두 번까지 들을 수 있어요."}</div>
      <AudioStatus source={source} />
      <div className="ld-player">
        {source.status === "ready" && (clip.phase !== "idle" ?
          <button className="ld-play" onClick={clip.stop}>{clip.phase==="starting"?"재생 준비 중 · 취소":"■ 멈춤"}</button> :
          <button className="ld-play" disabled={!free && !remaining} onClick={()=>clip.play(sentence,how,source.current)}>
            {free?"▶ 다시 듣기":remaining?"▶ 듣기 · "+remaining+"회 남음":"듣기 완료"}</button>)}
        <div role="group" className="ld-speed" aria-label="빠르기">{SPEEDS.map(([v,label]) =>
          <button key={v} type="button" aria-pressed={speed===v} onClick={()=>{
            setSpeed(v);saveSpeed(v);if(clip.audioRef.current)clip.audioRef.current.playbackRate=v;
          }}>{label}</button>)}</div>
      </div>
      {clip.phase==="playing" && (free||remaining>0) &&
        <button className="ld-replay" onClick={()=>clip.play(sentence,how,source.current)}>처음부터 다시 듣기{free?"":" (남은 "+remaining+"번)"}</button>}
      {source.status==="ready" && clip.error && <p role="alert">{clip.error}</p>}
      <div className="ld-controls">
        <button disabled={!position} onClick={()=>move(position-1)}>‹ 이전</button>
        <button className="ld-reveal" aria-pressed={shown} onClick={reveal}>{shown?"정답 숨기기":"정답 보기"}</button>
        <button onClick={()=>move(last?0:position+1)}>{last?"처음으로":steps[position+1].item===item?"다음 ›":name(steps[position+1].item.no)+" ›"}</button>
      </div>
    </div>
    <div className="ld-numbers">
      <div className="ld-line"><h3>전체 듣기 문제</h3><span>{numberCount(exam.items.filter(complete))} / {numberCount(exam.items)}문제 완료</span></div>
      <div className="ld-grid">{exam.items.map(q=>
        <button key={q.no} aria-pressed={q===item} className={missed.includes(q)?"missed":""}
          aria-label={[name(q.no),missed.includes(q)?"오답":"",complete(q)?"완료":""].join(" ").trim()}
          onClick={()=>choose(q,true)}>{name(q.no).slice(0,-1)}{complete(q)?" ✓":""}</button>)}</div>
      <div className="ld-foot"><span>{missed.length>0 && <em>오답</em>}✓ 완료</span>
        <button onClick={()=>{clip.leaveSentence();setShown(false);reset();}}>공부한 기록 지우기</button></div>
    </div>
  </section>;
}

// 회차 하나. 채점 결과 화면은 이것을 그 자리에 바로 연다.
export function ScriptStudy({ studentId, examId, query, onBack, backLabel = "‹ 결과로" }) {
  // [검토] 앞 화면으로 돌아가는 단추 — 아이폰 홈 화면 앱에는 브라우저 뒤로 가기가 없다.
  const back = onBack && <button type="button" style={{ ...link, padding: "0 8px 0 0" }} onClick={onBack}>{backLabel}</button>;
  const [exam, setExam] = useState(null);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const examRunning = useExamRunning(studentId);
  useEffect(() => {
    let current = true;
    setStatus("loading");
    loadExam(examId).then(data => { if (current) { setExam(data); setStatus(data ? "ready" : "missing"); } },
      () => { if (current) setStatus("error"); });
    return () => { current = false; };
  }, [examId, attempt]);
  if (examRunning) return <div style={card} role="status">{back}<p style={{ margin: 0, lineHeight: 1.6 }}>시험을 보는 중이에요. 시험이 끝나고 답을 내면 스크립트를 볼 수 있어요.</p></div>;
  if (exam) return <Practice key={progressKey(studentId, examId) + ":" + query} studentId={studentId} examId={examId} exam={exam} query={query} back={back} />;
  if (status === "missing") return <div style={card}>{back}<p style={{ margin: 0 }}>이 회차는 스크립트 자료가 아직 없어요</p></div>;
  if (status === "error") return <div style={card}>{back}<br />듣기 자료를 열 수 없어요. <button style={button} onClick={() => setAttempt(n => n + 1)}>다시 시도</button></div>;
  return <p role="status" style={card}>듣기 자료를 여는 중이에요…</p>;
}

function subscribe(callback) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}
const getHash = () => window.location.hash;
export default function ListenRoom({ studentId, onBack }) {
  const hash = useSyncExternalStore(subscribe, getHash);
  const params = new URLSearchParams(hash.split("?")[1]);
  const examId = params.get("e") || "";
  // [258차수] 주소를 바로 쳐서 들어와도 답을 낸 회차만 연다.
  const [gate, setGate] = useState({ examId: "", status: "loading" }), [turn, setTurn] = useState(0);
  useEffect(() => {
    let current = true;
    setGate({ examId, status: "loading" });
    checkSolved(studentId, examId).then(ok => { if (current) setGate({ examId, status: ok ? "open" : "locked" }); },
      () => { if (current) setGate({ examId, status: "error" }); });
    return () => { current = false; };
  }, [studentId, examId, turn]);
  const back = <button type="button" style={{ ...link, padding: "0 8px 0 0" }} onClick={onBack}>‹ 모의고사로</button>;
  if (gate.examId !== examId || gate.status === "loading") return <p role="status" style={card}>듣기 자료를 여는 중이에요…</p>;
  if (gate.status === "locked") return <div style={card} role="status">{back}<p style={{ margin: 0, lineHeight: 1.6 }}>이 회차 답을 내면 스크립트를 볼 수 있어요.</p></div>;
  if (gate.status === "error") return <div style={card}>{back}<br />답을 낸 기록을 확인하지 못했어요. <button style={button} onClick={() => setTurn(n => n + 1)}>다시 시도</button></div>;
  return <ScriptStudy key={progressKey(studentId, examId)} studentId={studentId} examId={examId} query={params.get("q")} onBack={onBack} backLabel="‹ 모의고사로" />;
}
