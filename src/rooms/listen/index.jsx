import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { TAP, UI } from "../../theme/tokens.jsx";
import { loadExam } from "./exam.mjs";
import { emptyRecord, gluedParts, progressKey, selectItems } from "./logic.mjs";
import { useProgress } from "./useProgress.jsx";
import { useClip } from "./useClip.jsx";
import { SPEEDS, loadSpeed, saveSpeed } from "./speed.mjs";
import { AudioStatus, useExamAudio } from "./useExamAudio.jsx";

const green = "#14783f", purple = "#6933ba";
const card = { background: UI.card, border: "1px solid " + UI.line, borderRadius: 16, padding: 16, color: UI.text };
const row = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 };
const button = { minHeight: TAP, borderRadius: 10, border: "1px solid " + UI.line, background: UI.card,
  color: UI.text, font: "inherit", fontWeight: 700, cursor: "pointer", padding: "8px 12px" };
const primary = { ...button, background: green, color: "#fff", width: "100%" };
const link = { ...button, border: 0, color: purple, background: "transparent" };

const name = no => (/^\d+$/.test(no) ? Number(no) : no) + "번";
const who = speaker => /남자|여자/.exec(speaker || "")?.[0] || speaker;

function SentenceText({ parts, shown }) {
  return <p lang="en" style={{ fontSize: 21, lineHeight: 1.95, overflowWrap: "anywhere" }}>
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

function Practice({ studentId, examId, exam, query, back }) {
  const { records, record, reset, storageError } = useProgress(progressKey(studentId, examId));
  const clip = useClip(record);
  const source = useExamAudio(clip.audioRef, studentId, exam.audio);
  // [254차수] 틀린 번호를 받아 오면 그 번호만 보여 준다. 원하면 전체로 바꿀 수 있다.
  const [whole, setWhole] = useState(false), [speed, setSpeed] = useState(loadSpeed);
  const items = selectItems(exam.items, whole ? null : query);
  const steps = items.flatMap(item => item.sentences.map((sentence, i) => ({ item, sentence, i })));
  const [position, setPosition] = useState(null);
  const [shown, setShown] = useState(false);
  function move(next) { clip.leaveSentence(); setShown(false); setPosition(next); }
  const step = steps[position];
  const entry = records[step?.sentence.id] || emptyRecord;
  const remaining = 2 - entry.plays, how = { plays: entry.plays, free: shown, rate: speed };
  const speeds = <div role="group" aria-label="빠르기" style={{ display: "flex", gap: 8 }}>{SPEEDS.map(([v, label]) =>
    <button key={v} type="button" aria-pressed={speed === v} style={{ ...button, flex: 1, ...(speed === v ? { background: UI.navy, color: "#fff" } : {}) }}
      onClick={() => { setSpeed(v); saveSpeed(v); if (clip.audioRef.current) clip.audioRef.current.playbackRate = v; }}>{label}</button>)}</div>;
  function reveal() {
    if (shown) setShown(false);
    else { setShown(true); record(step.sentence.id, "reveal"); }
  }
  return <section style={card} aria-label="듣기 스크립트 공부">
    <audio ref={clip.audioRef} preload="metadata"
      onLoadedMetadata={clip.onMetadata} onEnded={clip.stop} onPause={event => { if (event.currentTarget.paused) clip.stop(); }} onError={clip.fail} />
    <AudioStatus source={source} />
    {storageError && <p role="alert">{storageError}</p>}
    {!step ? <>
      {back}
      <h2 style={{ fontSize: 20, margin: "0 0 4px" }}>{query && !whole ? "틀린 듣기 스크립트" : "듣기 스크립트"}</h2>
      <div style={{ color: UI.sub, fontSize: 14, marginBottom: 12 }}>{exam.title}</div>
      {!exam.checked && <p role="note" style={{ color: purple, fontWeight: 700 }}>원장님 확인 전 자료예요. 학생에게는 안 보여요.</p>}
      <div style={{ ...card, marginBottom: 12, lineHeight: 1.6 }}>
        <b>듣고 적은 뒤에 정답을 봐요</b>
        <div style={{ marginTop: 6 }}>{exam.page ? `마더텅 책 ${exam.page}이나 종이에 적어요. ` : "책이나 종이에 적어요. "}정답을 보기 전에는 두 번까지 듣고, 정답을 본 뒤에는 몇 번이든 들어요.</div>
      </div>
      {query && <button type="button" style={{ ...button, marginBottom: 8 }} onClick={() => setWhole(!whole)}>{whole ? "틀린 번호만 보기" : "전체 문제 보기"}</button>}
      {items.map(item => {
        const count = item.sentences.length;
        const done = item.sentences.filter(s => records[s.id]?.done).length;
        const first = item.sentences.find(s => !records[s.id]?.done) || item.sentences[0];
        return <button key={item.no} type="button" style={{ ...button, ...row, width: "100%", border: 0,
          borderRadius: 0, borderBottom: "1px solid " + UI.line }} onClick={() => move(steps.findIndex(s => s.sentence === first))}>
          <span>{name(item.no)}</span><span style={{ color: done === count ? green : purple }}>{done} / {count}문장 끝</span>
        </button>;
      })}
      {items.length ? <button style={{ ...primary, marginTop: 16 }} onClick={() => move(0)}>처음부터 하기</button>
        : <p>선택한 번호에는 빈칸 문장이 없어요.</p>}
      <button style={{ ...link, fontSize: 14 }} onClick={reset}>공부한 기록 지우기</button>
    </> : <>
      <div style={row}><h2 style={{ margin: 0, fontSize: 22 }}>{name(step.item.no).slice(0, -1)}-{step.i + 1} <span style={{ fontSize: 14, fontWeight: 500, color: UI.sub }}>{name(step.item.no)} 문장 {step.item.sentences.length}개 중 {step.i + 1}</span></h2>
        <button style={link} onClick={() => move(null)}>닫기</button></div>
      <progress aria-label={`전체 ${steps.length}문장 중 ${position + 1}`} value={position + 1} max={steps.length}
        style={{ width: "100%", accentColor: purple, height: 10 }} />
      <p style={{ color: UI.sub }}>{who(step.sentence.speaker)}</p>
      <SentenceText parts={step.sentence.parts} shown={shown} />
      <div style={{ display: "grid", gap: 8 }}>
        {shown && step.sentence.say && <div style={{ background: "#f5f1fb", borderRadius: 12, padding: "12px 14px", lineHeight: 1.6 }}>
          <b style={{ display: "block", fontSize: 18, color: purple }}>[{step.sentence.say}]</b>{step.sentence.why}</div>}
        {source.status !== "ready" ? null : clip.phase !== "idle" ? <>
          <button style={primary} onClick={clip.stop}>{clip.phase === "starting" ? "재생 준비 중 · 취소" : "■ 멈춤"}</button>
          {clip.phase === "playing" && (shown || remaining > 0) && <button style={button} onClick={() => clip.play(step.sentence, how, source.current)}>처음부터 다시 듣기{shown ? "" : ` (남은 ${remaining}번)`}</button>}
        </> : <button style={{ ...primary, ...(shown || remaining ? {} : { background: "#e4e6e9", color: "#565b63", cursor: "default" }) }}
          disabled={!shown && !remaining} onClick={() => clip.play(step.sentence, how, source.current)}>
          {shown ? "▶ 다시 듣기" : remaining ? "▶ 듣기 (남은 " + remaining + "번)" : "▶ 듣기 (다 들었어요)"}</button>}
        {speeds}
        {source.status === "ready" && clip.error && <p role="alert">{clip.error}</p>}
        <button style={{ ...button, ...(shown ? { background: purple, color: "#fff" } : {}) }}
          aria-pressed={shown} onClick={reveal}>{shown ? "정답 숨기기" : "정답 보기"}</button>
        {shown && !step.sentence.say && <p style={{ color: UI.sub, margin: 0 }}>적은 답과 맞춰 보세요.</p>}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button style={{ ...button, flex: 1, opacity: position ? 1 : 0.5 }} disabled={!position} onClick={() => move(position - 1)}>‹ 이전</button>
          <button style={{ ...primary, flex: 1 }} onClick={() => move(position + 1 < steps.length ? position + 1 : null)}>
            {position + 1 < steps.length ? "다음 ›" : "목록으로"}</button>
        </div>
      </div>
    </>}
  </section>;
}

// 회차 하나. 채점 결과 화면은 이것을 그 자리에 바로 연다.
export function ScriptStudy({ studentId, examId, query, onBack, backLabel = "‹ 결과로" }) {
  // [검토] 앞 화면으로 돌아가는 단추 — 아이폰 홈 화면 앱에는 브라우저 뒤로 가기가 없다.
  const back = onBack && <button type="button" style={{ ...link, padding: "0 8px 0 0" }} onClick={onBack}>{backLabel}</button>;
  const [exam, setExam] = useState(null);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setStatus("loading");
    loadExam(examId).then(data => { if (current) { setExam(data); setStatus(data ? "ready" : "missing"); } },
      () => { if (current) setStatus("error"); });
    return () => { current = false; };
  }, [examId, attempt]);
  if (exam) return <Practice key={query} studentId={studentId} examId={examId} exam={exam} query={query} back={back} />;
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
  return <ScriptStudy key={progressKey(studentId, examId)} studentId={studentId} examId={examId} query={params.get("q")} onBack={onBack} backLabel="‹ 모의고사로" />;
}
