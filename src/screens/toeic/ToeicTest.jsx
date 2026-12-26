import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_W, TAP, UI } from "../../theme/tokens.jsx";
import { fmtClock, parseToeicId, toeicFileUrl } from "../../domain/toeic.jsx";
import { toeicChoices } from "../../domain/toeicAnswerKeys.mjs";
import { nextNumber, partStarts, resumeAt, unitAt, unitOf } from "../../domain/toeicSheet.mjs";
import { useLessonAudio } from "../../ui/TabletFiles.jsx";
import { ToeicAnswerSheet } from "./ToeicAnswerSheet.jsx";
import { ToeicSaveStatus } from "./ToeicSaveStatus.jsx";
import { useToeicAnswers } from "./useToeicAnswers.jsx";
import { useToeicLcData, useToeicSheetMap } from "./toeicLcStore.jsx";

const ToeicPaper = lazy(() => import("./ToeicPaper.jsx"));
// ═══ [250차수] 회차 풀기 — 온 화면. 위 = 문제지·답안지·해설, 아래 = 답 칸과 재생 단추(늘 붙어 있다) ═══
//   LC를 듣는 동안 문제지와 답 칸이 지금 나오는 번호로 저절로 옮겨 간다.
const PURPLE = "#6b3fa0";
const dark = on => ({ minHeight: TAP, padding: "0 10px", borderRadius: 10, border: "1px solid " + (on ? "#fff" : "rgba(255,255,255,.35)"), background: on ? "#fff" : "transparent", color: on ? UI.navy : "#fff", fontSize: 14, fontWeight: 800, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" });
export function ToeicTest({ id, toeic, onBack }) {
  const { tests, save } = toeic, cur = parseToeicId(id), lc = cur.part === "lc", rec = tests[id] || {};
  const sheet = useToeicAnswers(id, toeic), { numbers, answers, count, section } = sheet, firstNo = numbers[0], lastNo = numbers[99];
  const table = useToeicLcData(), spots = useToeicSheetMap().data?.tests[id] || null, units = (lc && table.data?.tests[id]?.units) || null;
  const [view, setView] = useState(rec.grade ? "answers" : "paper"), [solved, setSolved] = useState(false);
  const [num, setNum] = useState(() => { const i = answers.indexOf(null); return firstNo + (i < 0 ? 0 : i); });
  const [go, setGo] = useState(() => ({ n: num, key: 0 }));
  const [more, setMore] = useState(false), [rate, setRate] = useState(1);
  const [pos, setPos] = useState(0), [dur, setDur] = useState(0), [paused, setPaused] = useState(true), [resumed, setResumed] = useState(0), [clipNo, setClipNo] = useState(0);
  const lessonAudio = useLessonAudio(lc ? toeicFileUrl(cur.v, "lc", cur.nn, "mp3") : "");
  const audio = useRef(null), ready = useRef(false), lastSent = useRef(0), place = useRef({ sec: -1, sent: -1 }), clip = useRef(null), unit = useRef(-2), later = useRef(null);
  const show = n => { setNum(n); setGo(g => ({ n, key: g.key + 1 })); };
  useEffect(() => { if (view === "sol") setSolved(true); }, [view]);

  // ── 음원 ──
  const sendPos = force => {
    const a = audio.current;
    // [177차수] 음원 정보를 아직 못 읽었으면(지난번 듣던 곳으로 옮기기 전) 저장하지 않는다. 틀린 문제만 다시 듣는 중에도 저장하지 않는다.
    if (!a || !ready.current || clip.current) return;
    const now = Date.now(), sec = Math.floor(a.currentTime || 0);
    if (sec === place.current.sent || (!force && now - lastSent.current < 15000)) return;   // 15초에 한 번만
    lastSent.current = now; place.current = { sec, sent: sec };
    save(id, { sec });
  };
  const skip = d => { const a = audio.current; if (a) a.currentTime = Math.max(0, Math.min(a.duration || 0, a.currentTime + d)); };
  const onMeta = () => {
    const a = audio.current;
    if (!a) return;
    setDur(a.duration || 0); a.playbackRate = rate;
    if (!ready.current) {
      ready.current = true;
      const at = a.currentTime > .5 ? 0 : resumeAt(rec.sec, a.duration);   // 받는 동안 파트를 골라 뒀으면 그 자리가 먼저
      if (at) { a.currentTime = at; setResumed(at); }
    }
    try {
      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = new window.MediaMetadata({ title: `ETS 1000제 ${cur.v}권 LC TEST ${cur.nn}`, artist: "마플쌤 · 토익" });
        navigator.mediaSession.setActionHandler("seekbackward", () => skip(-5));
        navigator.mediaSession.setActionHandler("seekforward", () => skip(5));
      }
    } catch (e) {}
  };
  const onTime = e => {
    const a = e.currentTarget, t = a.currentTime || 0;
    setPos(t);
    if (clip.current) { if (t >= clip.current.to) endClip(); return; }
    if (ready.current) place.current.sec = Math.floor(t);
    sendPos(false);
    if (!units || a.paused || a.seeking) return;
    const at = unitAt(units, t);
    if (at !== unit.current) { unit.current = at; if (at >= 0) { clearTimeout(later.current); show(units[at][0]); } }
  };
  // 틀린 문제 하나만 듣기 — 끝나면 듣던 자리로 돌려놓는다.
  const endClip = () => { const a = audio.current, c = clip.current; if (!c) return; clip.current = null; setClipNo(0); a.pause(); a.currentTime = c.back; unit.current = -2; };
  const listen = n => {
    const a = audio.current, u = units && unitOf(units, n);
    if (!a || !u) return;
    if (clip.current?.n === n) { endClip(); return; }
    clip.current = { n, to: u[3], back: clip.current ? clip.current.back : a.currentTime }; ready.current = true; setClipNo(n);
    a.currentTime = u[2]; a.play().catch(() => endClip());
  };
  const seek = sec => { const a = audio.current; if (!a) return; if (clip.current) { clip.current = null; setClipNo(0); } unit.current = -2; setResumed(0); a.currentTime = sec; setPos(sec); a.play().catch(() => {}); };
  const toggle = () => { const a = audio.current; if (!a) return; if (clip.current) endClip(); if (a.paused) { unit.current = -2; setResumed(0); a.play().catch(() => {}); } else a.pause(); };
  const setSpeed = r => { setRate(r); if (audio.current) audio.current.playbackRate = r; };
  // 화면을 떠날 때 마지막 자리를 한 번 더 저장 — 이미 보낸 값이면 안 보낸다
  useEffect(() => () => { clearTimeout(later.current); const p = place.current; if (!clip.current && p.sec >= 0 && p.sec !== p.sent) save(id, { sec: p.sec }); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const old = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = old; }; }, []);

  // ── 답 칸 ──
  const mine = answers[num - firstNo];
  const pick = letter => {
    const value = mine === letter ? null : letter;
    sheet.edit(num - firstNo, value);
    clearTimeout(later.current);
    if (!value) return;
    const inUnit = units && !paused && !clip.current && unit.current >= 0 ? units[unit.current] : null, to = nextNumber(num, lastNo, inUnit && num >= inUnit[0] && num < inUnit[0] + inUnit[1] ? inUnit : null);
    if (to !== num) later.current = setTimeout(() => show(to), 260);   // 고른 답이 보인 뒤에 넘어간다
  };
  const move = d => { clearTimeout(later.current); show(Math.min(lastNo, Math.max(firstNo, num + d))); };
  const title = `${cur.v}권 ${lc ? "LC" : "RC"} TEST ${cur.nn}`, starts = units && partStarts(units);
  const nowPart = starts ? starts.filter(s => pos >= s - .3).length : 0;
  const tab = (key, label) => <button key={key} role="tab" aria-selected={view === key} onClick={() => setView(key)} style={{ flex: 1, minHeight: TAP, border: 0, borderBottom: `3px solid ${view === key ? PURPLE : "transparent"}`, background: "transparent", color: view === key ? PURPLE : UI.sub, fontSize: 14.5, fontWeight: 900, fontFamily: "inherit", cursor: "pointer" }}>{label}</button>;
  const pane = on => ({ flex: 1, minHeight: 0, display: on ? "flex" : "none", flexDirection: "column", position: "relative" });
  const wait = <div style={{ flex: 1, padding: 40, textAlign: "center", color: UI.sub, fontSize: 14 }}>불러오는 중이에요...</div>;
  const pdf = kind => toeicFileUrl(cur.v, cur.part, cur.nn, kind);
  return createPortal(<div role="dialog" aria-modal="true" aria-label={title} style={{ position: "fixed", inset: 0, zIndex: 60, background: "#F5F6FA", color: UI.text, display: "flex", flexDirection: "column", paddingTop: "env(safe-area-inset-top)" }}>
    <header style={{ display: "flex", alignItems: "center", gap: 6, background: "#fff", padding: "4px 8px 0" }}>
      <button onClick={onBack} style={{ minHeight: TAP, padding: "0 12px 0 6px", border: 0, background: "transparent", color: UI.text, fontSize: 15, fontWeight: 800, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" }}>‹ 나가기</button>
      <b style={{ flex: 1, textAlign: "center", fontSize: 16 }}>{title}</b>
      <span style={{ minWidth: 70, textAlign: "right", paddingRight: 6, fontSize: 13, fontWeight: 800, color: UI.sub }}>{count} / 100</span>
    </header>
    <div role="tablist" style={{ display: "flex", background: "#fff", borderBottom: `1px solid ${UI.line}` }}>{tab("paper", "문제지")}{tab("answers", rec.grade ? "답안지·결과" : "답안지")}{tab("sol", "해설")}</div>
    <div style={pane(view === "paper")}><Suspense fallback={wait}><ToeicPaper url={pdf("q")} label="문제지" section={section} firstNumber={firstNo} spots={spots} go={go} firstPage={2}/></Suspense></div>
    {(solved || view === "sol") && <div style={pane(view === "sol")}><Suspense fallback={wait}><ToeicPaper url={pdf("a")} label="해설" section="sol"/></Suspense></div>}
    <div style={{ ...pane(view === "answers"), overflow: "auto" }}><div style={{ width: "100%", maxWidth: MAX_W, margin: "0 auto", padding: "12px 14px 24px", flexShrink: 0 }}>
      <ToeicSaveStatus toeic={toeic}/>
      <ToeicAnswerSheet sheet={sheet} num={num} onNum={show} onListen={units ? listen : null} listening={clipNo}>
        <ByHand rec={rec} save={patch => save(id, patch)}/>
      </ToeicAnswerSheet>
    </div></div>
    {(lc || view === "paper") && <footer style={{ background: UI.navy, color: "#fff", padding: "8px 10px calc(8px + env(safe-area-inset-bottom))" }}><div style={{ maxWidth: 760, margin: "0 auto", display: "flex", flexDirection: "column", gap: 8 }}>
      {view === "paper" && <div role="group" aria-label={num + "번 답"} style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button aria-label="앞 번호" disabled={num <= firstNo} onClick={() => move(-1)} style={{ ...dark(false), border: 0, padding: "0 8px", fontSize: 20 }}>‹</button>
        <b style={{ minWidth: 42, textAlign: "center", fontSize: 16 }}>{num}번</b>
        <button aria-label="다음 번호" disabled={num >= lastNo} onClick={() => move(1)} style={{ ...dark(false), border: 0, padding: "0 8px", fontSize: 20 }}>›</button>
        {toeicChoices(section, num).split("").map(letter => <button key={letter} aria-label={num + "번 " + letter} aria-pressed={mine === letter} disabled={sheet.busy || !!sheet.error} onClick={() => pick(letter)} style={{ ...dark(false), flex: 1, padding: 0, minHeight: 48, fontSize: 18, fontWeight: 900, background: mine === letter ? PURPLE : "#fff", color: mine === letter ? "#fff" : UI.navy, borderColor: "#fff" }}>{letter}</button>)}
      </div>}
      {view === "paper" && /보관하지 못했어요/.test(sheet.message + sheet.error) && <p role="alert" style={{ fontSize: 13 }}>{sheet.message || sheet.error}</p>}
      {lc && more && <>
        <input type="range" aria-label="음원 자리" min={0} max={Math.max(1, Math.floor(dur))} value={Math.floor(pos)} onChange={e => { const a = audio.current; if (a) { unit.current = -2; a.currentTime = Number(e.target.value); } }} style={{ width: "100%", height: 32, margin: 0, accentColor: "#b79ae0" }}/>
        <div style={{ display: "flex", gap: 6 }}>{(starts || []).map((s, i) => <button key={i} onClick={() => { seek(s); setMore(false); }} aria-pressed={nowPart === i + 1} style={{ ...dark(nowPart === i + 1), flex: 1, padding: 0 }}>파트{i + 1}</button>)}</div>
        <div style={{ display: "flex", gap: 6 }}>{[.8, 1, 1.2].map(r => <button key={r} onClick={() => setSpeed(r)} aria-pressed={rate === r} style={{ ...dark(rate === r), flex: 1, padding: 0 }}>{r === 1 ? "보통 속도" : r < 1 ? "느리게" : "빠르게"}</button>)}
          <button onClick={() => seek(0)} style={{ ...dark(false), flex: 1, padding: 0 }}>처음부터</button></div>
      </>}
      {lc && <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <audio ref={audio} src={lessonAudio.src} preload="metadata" onLoadedMetadata={onMeta} onTimeUpdate={onTime} onPlay={() => setPaused(false)} onPause={() => { setPaused(true); sendPos(true); }} onEnded={() => { setPaused(true); sendPos(true); }} style={{ display: "none" }}/>
        <button aria-label="5초 뒤로" onClick={() => skip(-5)} style={dark(false)}>◀ 5초</button>
        <button disabled={!lessonAudio.src} onClick={toggle} style={{ ...dark(true), flex: 1, minHeight: 48, fontSize: 16 }}>{lessonAudio.failed ? "소리를 못 불러왔어요" : !lessonAudio.src ? "불러오는 중" : !paused ? "❚❚ 멈춤" : resumed ? `▶ ${fmtClock(resumed)}부터 이어 듣기` : "▶ 듣기"}</button>
        <button aria-label="5초 앞으로" onClick={() => skip(5)} style={dark(false)}>5초 ▶</button>
        <button aria-expanded={more} onClick={() => setMore(v => !v)} style={{ ...dark(more), minWidth: 72 }}><span style={{ display: "block", fontSize: 12, lineHeight: 1.3 }}>{fmtClock(pos)}</span><span style={{ fontSize: 11 }}>{more ? "접기 ▾" : "파트 ▴"}</span></button>
      </div>}
    </div></footer>}
  </div>, document.body);
}

// 앱에서 채점하지 않고 책으로 푼 회차 — 맞은 개수와 완료 표시를 손으로 적는다.
function ByHand({ rec, save }) {
  const locked = !!rec.grade || !!rec.gradePending, [text, setText] = useState(rec.score != null ? String(rec.score) : "");
  useEffect(() => { setText(rec.score != null ? String(rec.score) : ""); }, [rec.score]);
  const keep = () => {
    if (locked) return;
    const t = text.trim();
    if (t === "") { if (rec.score != null) save({ score: null }); return; }
    const n = Number(t);
    if (!Number.isInteger(n) || n > 100) { window.alert("맞은 개수는 0~100 사이 숫자로 적어 주세요"); return; }
    if (n !== rec.score) save({ score: n });
  };
  return <div style={{ borderTop: `1px solid ${UI.line}`, marginTop: 14, paddingTop: 12 }}>
    <div style={{ fontSize: 14, fontWeight: 800 }}>책으로 풀었을 때</div>
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
      <span style={{ fontSize: 14, fontWeight: 700 }}>맞은 개수</span>
      <input disabled={locked} aria-label="맞은 개수 직접 적기" value={text} onChange={e => setText(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} onBlur={keep} inputMode="numeric" placeholder="0" style={{ width: 66, minHeight: TAP, borderRadius: 8, border: `1px solid ${UI.line}`, fontSize: 16, fontWeight: 800, fontFamily: "inherit", textAlign: "center" }}/>
      <button onClick={() => save({ done: !rec.done })} aria-pressed={!!rec.done} style={{ flex: 1, minHeight: TAP, borderRadius: 9, border: "1px solid #1f7a4d", background: rec.done ? "#e3f3ea" : "#fff", color: "#1f7a4d", fontSize: 14, fontWeight: 800, fontFamily: "inherit", cursor: "pointer" }}>{rec.done ? "✓ 다 푼 회차" : "다 풀었어요"}</button>
    </div>
  </div>;
}
