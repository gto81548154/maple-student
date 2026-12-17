import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { fetchTextWithTimeout } from "../../core/net.jsx";
import { TAP, UI } from "../../theme/tokens.jsx";
import { fileUrl } from "./files.mjs";
import { emptyRecord, progressKey, readExam, selectItems } from "./logic.mjs";
import { useProgress } from "./useProgress.jsx";
import { useClip } from "./useClip.jsx";
import { AudioStatus, useExamAudio } from "./useExamAudio.jsx";

const green = "#14783f", purple = "#6933ba";
const card = { background: UI.card, border: "1px solid " + UI.line, borderRadius: 16, padding: 16, color: UI.text };
const row = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 };
const button = { minHeight: TAP, borderRadius: 10, border: "1px solid " + UI.line, background: UI.card,
  color: UI.text, font: "inherit", fontWeight: 700, cursor: "pointer", padding: "8px 12px" };
const primary = { ...button, background: green, color: "#fff", width: "100%" };
const link = { ...button, border: 0, color: purple, background: "transparent" };

function SentenceText({ parts, shown }) {
  return <p lang="en" style={{ fontSize: 21, lineHeight: 1.95, overflowWrap: "anywhere" }}>
    {parts.map((part, i) => typeof part === "string" ? part : <Fragment key={i}>
      {part.map((word, j) => <Fragment key={j}>{j > 0 && " "}
        <strong aria-label={shown ? undefined : "빈칸"} style={{ display: "inline-block", minWidth: "2.5em",
          textAlign: "center", lineHeight: 1.4, color: green, borderBottom: "2px solid currentColor" }}>
          {shown ? word : "\u00a0"}
        </strong></Fragment>)}
    </Fragment>)}
  </p>;
}

function Practice({ studentId, examId, exam, query, back }) {
  const { records, record, reset, storageError } = useProgress(progressKey(studentId, examId));
  const clip = useClip(record);
  const source = useExamAudio(clip.audioRef, studentId, examId);
  const items = selectItems(exam.items, query);
  const steps = items.flatMap(item => item.sentences.map((sentence, i) => ({ item, sentence, i })));
  const [position, setPosition] = useState(null);
  const [shown, setShown] = useState(false);
  function move(next) { clip.leaveSentence(); setShown(false); setPosition(next); }
  const step = steps[position];
  const entry = records[step?.sentence.id] || emptyRecord;
  const remaining = 2 - entry.plays;
  function reveal() {
    if (shown) setShown(false);
    else { setShown(true); record(step.sentence.id, "reveal"); }
  }
  return <section style={card} aria-label="듣기 빈칸 받아쓰기">
    <audio ref={clip.audioRef} preload="metadata"
      onLoadedMetadata={clip.onMetadata} onEnded={clip.stop} onPause={event => { if (event.currentTarget.paused) clip.stop(); }} onError={clip.fail} />
    <AudioStatus source={source} />
    {storageError && <p role="alert">{storageError}</p>}
    {!step ? <>
      {back}
      <h2 style={{ fontSize: 20, marginTop: 0 }}>{exam.title} · 듣기 빈칸</h2>
      <div style={{ ...card, marginBottom: 12 }}>
        <b>책에 적으면서 들어요</b>
        <div style={{ marginTop: 6 }}>마더텅 책의 {exam.page || "딕테이션 쪽"}을 펴 두세요. 한 문장씩 두 번까지 들어요.</div>
      </div>
      {items.map(item => {
        const count = item.sentences.length;
        const done = item.sentences.filter(s => records[s.id]?.done).length;
        const first = item.sentences.find(s => !records[s.id]?.done) || item.sentences[0];
        return <button key={item.no} type="button" style={{ ...button, ...row, width: "100%", border: 0,
          borderRadius: 0, borderBottom: "1px solid " + UI.line }} onClick={() => move(steps.findIndex(s => s.sentence === first))}>
          <span>{item.no}번</span><span style={{ color: done === count ? green : purple }}>{done} / {count}문장 끝</span>
        </button>;
      })}
      {items.length ? <button style={{ ...primary, marginTop: 16 }} onClick={() => move(0)}>처음부터 하기</button>
        : <p>선택한 번호에는 빈칸 문장이 없어요.</p>}
      <button style={{ ...link, fontSize: 14 }} onClick={reset}>처음부터 다시</button>
    </> : <>
      <div style={row}><h2 style={{ margin: 0, fontSize: 20 }}>{step.item.no}번 · {step.i + 1} / {step.item.sentences.length}</h2>
        <button style={link} onClick={() => move(null)}>닫기</button></div>
      <progress aria-label="문항 안 문장 순서" value={step.i + 1} max={step.item.sentences.length}
        style={{ width: "100%", accentColor: purple, height: 10 }} />
      <p style={{ color: UI.sub }}>{step.sentence.speaker}</p>
      <SentenceText parts={step.sentence.parts} shown={shown} />
      <div style={{ display: "grid", gap: 8 }}>
        {source.status !== "ready" ? null : clip.phase !== "idle" ? <>
          <button style={primary} onClick={clip.stop}>{clip.phase === "starting" ? "재생 준비 중 · 취소" : "■ 멈춤"}</button>
          {clip.phase === "playing" && remaining > 0 && <button style={button} onClick={() => clip.play(step.sentence, entry.plays, source.current)}>처음부터 다시 듣기 (남은 {remaining}번)</button>}
        </> : <button style={{ ...primary, ...(remaining ? {} : { background: "#e4e6e9", color: "#565b63", cursor: "default" }) }}
          disabled={!remaining} onClick={() => clip.play(step.sentence, entry.plays, source.current)}>
          {remaining ? "▶ 듣기 (남은 " + remaining + "번)" : "▶ 듣기 (다 들었어요)"}</button>}
        {source.status === "ready" && clip.error && <p role="alert">{clip.error}</p>}
        <button style={{ ...button, ...(shown ? { background: purple, color: "#fff" } : {}) }}
          aria-pressed={shown} onClick={reveal}>{shown ? "정답 숨기기" : "정답 보기"}</button>
        {shown && <p style={{ color: UI.sub, margin: 0 }}>책에 적은 답과 맞춰 보세요.</p>}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button style={{ ...button, flex: 1, opacity: position ? 1 : 0.5 }} disabled={!position} onClick={() => move(position - 1)}>‹ 이전</button>
          <button style={{ ...primary, flex: 1 }} onClick={() => move(position + 1 < steps.length ? position + 1 : null)}>
            {position + 1 < steps.length ? "다음 ›" : "목록으로"}</button>
        </div>
      </div>
    </>}
  </section>;
}

function Exam({ studentId, examId, query, onBack }) {
  // [검토] 회차 화면으로 돌아가는 단추 — 아이폰 홈 화면 앱에는 브라우저 뒤로 가기가 없다.
  const back = onBack && <button type="button" style={{ ...link, padding: "0 8px 0 0" }} onClick={onBack}>‹ 모의고사로</button>;
  const [exam, setExam] = useState(null);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    const url = fileUrl(WORKER_ORIGIN, examId, ".dictation.json");
    async function load() {
      if (!url) { setStatus("missing"); return; }
      setStatus("loading");
      try {
        const { resp, text } = await fetchTextWithTimeout(url, {}, 15000, "듣기 자료");
        if (!current) return;
        if (resp.status === 404) { setStatus("missing"); return; }
        if (!resp.ok) throw new Error();
        setExam(readExam(JSON.parse(text), examId));
      } catch { if (current) setStatus("error"); }
    }
    load();
    return () => { current = false; };
  }, [examId, attempt]);
  if (exam) return <Practice key={query} studentId={studentId} examId={examId} exam={exam} query={query} back={back} />;
  if (status === "missing") return <div style={card}>{back}<p style={{ margin: 0 }}>이 회차는 빈칸 받아쓰기 자료가 아직 없어요</p></div>;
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
  return <Exam key={progressKey(studentId, examId)} studentId={studentId} examId={examId} query={params.get("q")} onBack={onBack} />;
}
