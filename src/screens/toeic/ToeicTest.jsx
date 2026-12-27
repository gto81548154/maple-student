import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_W, TAP, UI } from "../../theme/tokens.jsx";
import { fmtClock, parseToeicId, toeicFileUrl } from "../../domain/toeic.jsx";
import { toeicChoices } from "../../domain/toeicAnswerKeys.mjs";
import { nextNumber, partOf, playRange, resumeAt, unitAt, unitName, unitOf } from "../../domain/toeicSheet.mjs";
import { useLessonAudio } from "../../ui/TabletFiles.jsx";
import { ToeicAnswerSheet } from "./ToeicAnswerSheet.jsx";
import { ToeicSaveStatus } from "./ToeicSaveStatus.jsx";
import { useToeicAnswers } from "./useToeicAnswers.jsx";
import { loadPlayMode, savePlayMode, useToeicLcData, useToeicSheetMap } from "./toeicLcStore.jsx";

const ToeicPaper = lazy(() => import("./ToeicPaper.jsx"));
// ═══ [250차수] 회차 풀기 — 온 화면. 위 = 문제지·답안지·해설, 아래 = 답 칸과 재생 단추(늘 붙어 있다) ═══
//   [252차수] 듣기는 한 문제·한 파트·전체 중에 골라 그만큼만 나온다. 처음에는 한 문제.
//   LC를 듣는 동안 문제지와 답 칸이 지금 나오는 번호로 저절로 옮겨 간다.
const PURPLE = "#6b3fa0";
const dark = on => ({ minHeight: TAP, padding: "0 10px", borderRadius: 10, border: "1px solid " + (on ? "#fff" : "rgba(255,255,255,.35)"), background: on ? "#fff" : "transparent", color: on ? UI.navy : "#fff", fontSize: 14, fontWeight: 800, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" });
const PART_FIRST = [1, 7, 32, 71], MODE_NAME = { one: "한 문제", part: "한 파트", all: "전체" };
const Row = ({ name, children }) => <div role="group" aria-label={name} style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 54, flexShrink: 0, fontSize: 12.5, fontWeight: 700, opacity: .8 }}>{name}</span>{children}</div>;
export function ToeicTest({ id, toeic, onBack }) {
  const { tests, save } = toeic, cur = parseToeicId(id), lc = cur.part === "lc", rec = tests[id] || {};
  const sheet = useToeicAnswers(id, toeic), { numbers, answers, count, section } = sheet, firstNo = numbers[0], lastNo = numbers[99];
  const table = useToeicLcData(), spots = useToeicSheetMap().data?.tests[id] || null, units = (lc && table.data?.tests[id]?.units) || null;
  const [view, setView] = useState(rec.grade ? "answers" : "paper"), [solved, setSolved] = useState(false);
  const [num, setNum] = useState(() => { const i = answers.indexOf(null); return firstNo + (i < 0 ? 0 : i); });
  const [go, setGo] = useState(() => ({ n: num, key: 0 }));
  const [more, setMore] = useState(false), [rate, setRate] = useState(1);
  const [pos, setPos] = useState(0), [dur, setDur] = useState(0), [paused, setPaused] = useState(true), [resumed, setResumed] = useState(0), [clipNo, setClipNo] = useState(0);
  const [mode, setMode] = useState(loadPlayMode), [running, setRunning] = useState(() => (mode === "all" ? { mode: "all", from: 0, to: Infinity } : null)), [heard, setHeard] = useState(0), [trouble, setTrouble] = useState("");
  const lessonAudio = useLessonAudio(lc ? toeicFileUrl(cur.v, "lc", cur.nn, "mp3") : "");
  const audio = useRef(null), ready = useRef(false), lastSent = useRef(0), place = useRef({ sec: -1, sent: -1 }), clip = useRef(null), unit = useRef(-2), later = useRef(null), run = useRef(running), want = useRef(null), touched = useRef(false);
  const show = n => { touched.current = true; setNum(n); setGo(g => ({ n, key: g.key + 1 })); };
  // 손으로 번호를 옮길 때 — 다른 문제로 가면 [듣기]가 그 문제를 틀도록 구간을 비운다. 한 문제씩 듣는 중이면 멈춘다.
  const turnTo = n => {
    const a = audio.current;
    show(n);
    if (!units || clip.current || !run.current || unitOf(units, n) === (units[unitAt(units, a?.currentTime || 0)] || 0)) return;
    if (a && !a.paused) { if (now !== "one") return; a.pause(); }
    setResumed(0); setRange(null);
  };
  useEffect(() => { if (view === "sol") setSolved(true); }, [view]);

  // ── 음원 ──  [252차수] 한 문제·한 파트·전체 중 고른 만큼만 나오고 멈춘다. run = 지금 트는 구간(없으면 누를 때 그 번호부터 새로 잡는다)
  const now = units ? mode : table.failed ? "all" : mode;   // 문제별 자리를 못 받으면 예전처럼 통째로
  const setRange = r => { run.current = r; setRunning(r); };
  const sendPos = force => {
    const a = audio.current;
    // [177차수] 음원 정보를 아직 못 읽었으면(지난번 듣던 곳으로 옮기기 전) 저장하지 않는다. 한 문제만 듣는 중에도 저장하지 않는다.
    if (!a || !ready.current || clip.current || now === "one") return;
    const at = Date.now(), sec = Math.floor(a.currentTime || 0);
    if (sec === place.current.sent || (!force && at - lastSent.current < 15000)) return;   // 15초에 한 번만
    lastSent.current = at; place.current = { sec, sent: sec };
    save(id, { sec });
  };
  const noSound = e => { if (e?.name !== "AbortError") setTrouble("소리를 틀지 못했어요. 인터넷을 확인하고 다시 눌러 주세요."); };
  // 그 자리부터 틀기. 소리를 받기 전에 누르면 자리 옮기기를 무시하는 폰이 있어서, 엉뚱한 곳에서 나오면 다시 옮긴다(want).
  const playAt = sec => { const a = audio.current; if (!a) return; ready.current = true; want.current = { sec, left: 3 }; setResumed(0); setTrouble(""); unit.current = -2; a.currentTime = sec; setPos(sec); a.play().catch(noSound); };
  const playFrom = (n, m = now) => { if (!units) return; clip.current = null; setClipNo(0); const r = playRange(units, m, n); setRange({ mode: m, ...r }); playAt(r.from); };
  const skip = d => { const a = audio.current, r = clip.current || run.current || (units ? null : { from: 0, to: Infinity }); want.current = null; if (a && r) a.currentTime = Math.max(r.from, Math.min(r.to, a.duration || 0, a.currentTime + d)); };
  const resume = () => { const a = audio.current, at = a ? resumeAt(rec.sec, a.duration) : 0; if (at) { a.currentTime = at; setPos(at); setResumed(at); } };
  const onMeta = () => {
    const a = audio.current;
    if (!a) return;
    setDur(a.duration || 0); a.playbackRate = rate;
    if (want.current) { if (Math.abs(a.currentTime - want.current.sec) > .5) a.currentTime = want.current.sec; }
    else if (!ready.current && now === "all") resume();
    ready.current = true;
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
    if (a.seeking) return;
    if (want.current && !a.paused) {
      if (t < want.current.sec - 1 || t > want.current.sec + 6) {
        if (want.current.left-- > 0) { a.currentTime = want.current.sec; return; }
        want.current = null; clip.current = null; setClipNo(0); setRange(null); a.pause(); setTrouble("소리를 그 문제로 옮기지 못했어요. 한 번 더 눌러 주세요."); return;
      }
      want.current = null;
    }
    setPos(t);
    if (clip.current) { if (t >= clip.current.to) endClip(); return; }
    // 잠금 화면이나 이어폰 단추로 다시 틀었을 때도 고른 만큼만 나오게 구간을 다시 잡는다.
    if (!run.current && !a.paused && units) { const at = unitAt(units, t); setRange({ mode: now, ...playRange(units, now, at < 0 ? 1 : units[at][0]) }); }
    if (run.current && t >= run.current.to) { a.pause(); setHeard(num); setRange(null); return; }
    if (ready.current && now !== "one") place.current.sec = Math.floor(t);
    sendPos(false);
    if (!units || a.paused || now === "one") return;
    const at = unitAt(units, t);
    if (at !== unit.current) { unit.current = at; if (at >= 0) { clearTimeout(later.current); show(units[at][0]); } }
  };
  // 답안지에서 문제 하나만 듣기 — 끝나거나 멈추면 듣던 자리로 돌려놓는다.
  const endClip = () => { const a = audio.current, c = clip.current; if (!c) return; clip.current = null; want.current = null; setClipNo(0); a.pause(); a.currentTime = c.back; setPos(c.back); unit.current = -2; };
  const listen = n => {
    const a = audio.current, u = units && unitOf(units, n);
    if (!a || !u) return;
    if (clip.current?.n === n) { endClip(); return; }
    clip.current = { n, from: u[2], to: u[3], back: clip.current ? clip.current.back : a.currentTime }; setClipNo(n);
    playAt(u[2]);
  };
  // 멈춘 자리에서 이어 들을 수 있나 — 같은 방식으로 듣다 멈췄고, 그 뒤에 다른 번호로 옮기지 않았을 때만
  const canResume = !!running && running.mode === now && pos >= running.from - .5 && pos < running.to - .3;
  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (clip.current) { endClip(); return; }
    if (!a.paused) { a.pause(); return; }
    if (canResume || !units) { setResumed(0); setTrouble(""); unit.current = -2; a.play().catch(noSound); } else playFrom(num);
  };
  const jump = n => { clearTimeout(later.current); setMore(false); show(n); playFrom(n); };
  // 어디까지 들을지 바꾸기. 듣는 중이면 끊지 않고 멈출 자리만 바꾼다.
  const setPlay = m => {
    const a = audio.current;
    setMode(m); savePlayMode(m);
    if (!a || !units) return;
    if (clip.current) endClip();
    const r = playRange(units, m, num);
    if (!a.paused && pos >= r.from - .5 && pos < r.to) { setRange({ mode: m, ...r }); return; }
    a.pause();
    if (m === "all" && !touched.current && resumeAt(rec.sec, a.duration)) { resume(); setRange({ mode: "all", from: 0, to: Infinity }); } else { setResumed(0); setRange(null); }
  };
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
    const inUnit = units && !paused && !clip.current && now !== "one" && unit.current >= 0 ? units[unit.current] : null, to = nextNumber(num, lastNo, inUnit && num >= inUnit[0] && num < inUnit[0] + inUnit[1] ? inUnit : null);
    if (to !== num) later.current = setTimeout(() => turnTo(to), 260);   // 고른 답이 보인 뒤에 넘어간다
  };
  const move = d => { clearTimeout(later.current); turnTo(Math.min(lastNo, Math.max(firstNo, num + d))); };
  const title = `${cur.v}권 ${lc ? "LC" : "RC"} TEST ${cur.nn}`, here = units && unitOf(units, num), part = partOf(num);
  const label = lessonAudio.failed ? "소리를 못 불러왔어요" : !lessonAudio.src || (lc && !units && !table.failed) ? "불러오는 중" : !paused ? "❚❚ 멈춤" : resumed && now === "all" ? `▶ ${fmtClock(resumed)}부터 이어 듣기` : !units ? (pos > 1 ? "▶ 이어 듣기" : "▶ 처음부터 전체 듣기") : canResume && pos > running.from + .5 ? "▶ 이어 듣기"
    : now === "one" ? `▶ ${unitName(here)} ${heard && unitOf(units, heard) === here ? "다시 듣기" : "듣기"}` : now === "part" && num === PART_FIRST[part - 1] ? `▶ 파트${part} 듣기` : now === "all" && num === 1 ? "▶ 전체 듣기" : `▶ ${here[0]}번부터 듣기`;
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
      <ToeicAnswerSheet sheet={sheet} num={num} onNum={turnTo} onListen={units ? listen : null} listening={clipNo}>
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
      {lc && (trouble || (table.failed && !units)) && <div role="alert" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, lineHeight: 1.45 }}><span style={{ flex: 1 }}>{trouble || `문제별 듣기 자료를 못 받았어요. 다시 받으면 ${num}번부터 들을 수 있어요.`}</span>{!trouble && <button onClick={table.retry} style={dark(false)}>다시 받기</button>}</div>}
      {lc && more && <div style={{ display: "flex", flexDirection: "column", gap: 8, overflowY: "auto", maxHeight: "max(96px, calc(100dvh - 330px))" }}>
        {units && <Row name="어디까지">{[["one", "한 문제"], ["part", "한 파트"], ["all", "전체"]].map(([m, name]) => <button key={m} onClick={() => setPlay(m)} aria-pressed={now === m} style={{ ...dark(now === m), flex: 1, padding: 0 }}>{name}</button>)}</Row>}
        {units && <Row name="바로 가기">{PART_FIRST.map((n, i) => <button key={n} onClick={() => jump(n)} aria-label={"파트" + (i + 1)} aria-pressed={part === i + 1} style={{ ...dark(part === i + 1), flex: 1, padding: 0 }}>파트{i + 1}</button>)}</Row>}
        <Row name="빠르기">{[.8, 1, 1.2].map(r => <button key={r} onClick={() => setSpeed(r)} aria-pressed={rate === r} style={{ ...dark(rate === r), flex: 1, padding: 0 }}>{r === 1 ? "보통" : r < 1 ? "느리게" : "빠르게"}</button>)}</Row>
        {now === "all" && <Row name={fmtClock(pos)}><input type="range" aria-label="음원 자리" min={0} max={Math.max(1, Math.floor(dur))} value={Math.floor(pos)} onChange={e => { const a = audio.current; if (!a) return; if (clip.current) endClip(); want.current = null; unit.current = -2; setResumed(0); setRange({ mode: "all", from: 0, to: Infinity }); a.currentTime = Number(e.target.value); setPos(a.currentTime); }} style={{ flex: 1, minWidth: 0, height: 36, margin: 0, accentColor: "#b79ae0" }}/>
          <button disabled={!units} onClick={() => jump(1)} style={dark(false)}>처음부터</button></Row>}
      </div>}
      {lc && <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <audio ref={audio} src={lessonAudio.src} preload="metadata" onLoadedMetadata={onMeta} onTimeUpdate={onTime} onPlay={() => setPaused(false)} onPause={() => { setPaused(true); sendPos(true); }} onEnded={() => { setPaused(true); sendPos(true); }} style={{ display: "none" }}/>
        <button aria-label="5초 뒤로" onClick={() => skip(-5)} style={dark(false)}>◀ 5초</button>
        <button disabled={label === "불러오는 중" || !lessonAudio.src} onClick={toggle} style={{ ...dark(true), flex: 1, minWidth: 0, minHeight: 48, padding: "0 4px", fontSize: 15.5, lineHeight: 1.2, whiteSpace: "normal", wordBreak: "keep-all" }}>{label.replace("▶ ", "▶\u00a0")}</button>
        {now !== "one" && <button aria-label="5초 앞으로" onClick={() => skip(5)} style={dark(false)}>5초 ▶</button>}
        <button aria-expanded={more} aria-label={`듣는 방법 바꾸기, 지금은 ${MODE_NAME[now]}`} onClick={() => setMore(v => !v)} style={{ ...dark(more), minWidth: 72 }}><span style={{ display: "block", fontSize: 13, lineHeight: 1.3 }}>{MODE_NAME[now]}</span><span style={{ fontSize: 11 }}>{more ? "접기 ▾" : "바꾸기 ▴"}</span></button>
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
