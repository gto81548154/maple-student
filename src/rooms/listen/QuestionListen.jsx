import { useRef, useState } from "react";
import { TAB_BAR_H, TAP, UI } from "../../theme/tokens.jsx";
import { needsPrivateAudio } from "./files.mjs";
import { lengthRatio, questionCuts } from "./questions.mjs";
import { AudioStatus, useExamAudio } from "./useExamAudio.jsx";

// ═══ [253차수] 모의고사 문제별 듣기 — 누른 문제만 나오고 멈춘다. 답을 낸 뒤에만 열린다(원장 결정 12-27) ═══
const GREEN = "#14783f", PURPLE = "#6933ba";
const SPEEDS = [[.8, "느리게"], [1, "보통"], [1.2, "빠르게"]], SPEED_KEY = "maple_mock_question_speed";
const loadSpeed = () => { try { const v = Number(localStorage.getItem(SPEED_KEY)); return SPEEDS.some(s => s[0] === v) ? v : 1; } catch { return 1; } };
const dark = on => ({ minHeight: TAP, padding: "0 10px", borderRadius: 10, border: "1px solid " + (on ? "#fff" : "rgba(255,255,255,.35)"), background: on ? "#fff" : "transparent", color: on ? UI.navy : "#fff", fontSize: 14, fontWeight: 800, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" });

// rows = [{ no, note }] — no는 "1"~"15", "16~17"
export function QuestionPlayer({ studentId, round, rows }) {
  const cuts = questionCuts(round.id), audio = useRef(null), seg = useRef(null);
  // 따로 받는 큰 음원은 처음 누를 때 받는다 — 결과만 보는 학생의 데이터를 아낀다.
  const [armed, setArmed] = useState(!needsPrivateAudio(round.id));
  const source = useExamAudio(audio, studentId, round.id, round.audioPath, armed), ready = source.status === "ready";
  const [no, setNo] = useState(rows[0].no), [playing, setPlaying] = useState(false), [at, setAt] = useState(0), [speed, setSpeed] = useState(loadSpeed), [error, setError] = useState("");
  const usable = () => ready && !!source.current?.();
  // 음원 길이를 알게 되면 자리를 거기에 맞춘다. 다른 음원으로 바뀌었으면 틀지 않는다.
  const fit = a => {
    const s = seg.current, r = lengthRatio(cuts, a.duration);
    if (!r) { a.pause(); seg.current = null; setError("소리 파일이 바뀌어서 문제별로 나눌 수 없어요. 선생님께 알려 주세요."); return false; }
    if (!s.fitted) { s.from *= r; s.to *= r; s.fitted = true; }
    return true;
  };
  const start = next => {
    const a = audio.current, item = cuts.items.find(q => q.no === next);
    setNo(next); setError("");
    if (!armed) { setArmed(true); return; }
    if (!usable()) return;
    seg.current = { ...item, left: 3 };
    if (a.readyState > 0 && !fit(a)) return;
    setAt(0);
    // 아이폰에서도 누른 그 순간에 play()를 부른다.
    a.currentTime = seg.current.from; a.playbackRate = speed;
    a.play().catch(e => { if (e?.name !== "AbortError") setError("소리를 틀지 못했어요. 한 번 더 눌러 주세요."); });
  };
  const press = next => {
    const a = audio.current;
    if (seg.current?.no !== next || !usable()) { start(next); return; }
    if (!a.paused) { a.pause(); return; }
    a.playbackRate = speed;
    a.play().catch(() => setError("소리를 틀지 못했어요. 한 번 더 눌러 주세요."));
  };
  const skip = d => { const a = audio.current, s = seg.current; if (a && s && usable()) a.currentTime = Math.max(s.from, Math.min(s.to, a.currentTime + d)); };
  const onMeta = e => {
    const a = e.currentTarget, s = seg.current;
    a.playbackRate = speed;
    if (!s || !fit(a)) return;
    if (Math.abs(a.currentTime - s.from) > .5) a.currentTime = s.from;   // 받기 전에 누르면 자리 옮기기를 무시하는 폰이 있다
  };
  const onTime = e => {
    const a = e.currentTarget, s = seg.current, t = a.currentTime;
    if (a.seeking) return;
    if (!s) { if (!a.paused) a.pause(); return; }   // 끝난 뒤 잠금 화면에서 다시 틀어도 다음 문제로 이어지지 않게
    if (t < s.from - 1) {
      if (s.left-- > 0) { a.currentTime = s.from; return; }
      a.pause(); seg.current = null; setError("소리를 그 문제로 옮기지 못했어요. 한 번 더 눌러 주세요."); return;
    }
    if (t >= s.to) { a.pause(); seg.current = null; setAt(0); return; }
    setAt(Math.max(0, (t - s.from) / (s.to - s.from)));
  };
  const change = v => { setSpeed(v); if (audio.current) audio.current.playbackRate = v; try { localStorage.setItem(SPEED_KEY, String(v)); } catch { /* 이번에만 쓴다 */ } };
  const mid = !playing && at > 0;
  return <>
    <audio ref={audio} preload="metadata" onLoadedMetadata={onMeta} onTimeUpdate={onTime} onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} style={{ display: "none" }}/>
    {rows.map(r => { const on = r.no === no;
      return <div key={r.no} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 4px", borderBottom: `1px solid ${UI.line}`, background: on ? "#f0f9f4" : "transparent", color: UI.text, fontSize: 15, fontWeight: 800, textAlign: "left" }}>
        <span style={{ flex: 1 }}>{r.no}번 {r.note && <span style={{ fontSize: 13, fontWeight: 700, color: PURPLE }}>{r.note}</span>}</span>
        <button type="button" aria-label={`${r.no}번 ${on && playing ? "멈춤" : "듣기"}`} onClick={() => press(r.no)} style={{ minHeight: TAP, minWidth: 88, borderRadius: 10, border: `1.5px solid ${GREEN}`, background: on && playing ? GREEN : "#fff", color: on && playing ? "#fff" : GREEN, fontSize: 14, fontWeight: 800, fontFamily: "inherit", cursor: "pointer" }}>{on && playing ? "❚❚ 멈춤" : "▶ 듣기"}</button>
      </div>; })}
    {armed && <AudioStatus source={source}/>}
    <div role="group" aria-label="듣기 조절" style={{ position: "sticky", bottom: `calc(${TAB_BAR_H + 8}px + env(safe-area-inset-bottom))`, marginTop: 12, padding: 10, borderRadius: 14, background: UI.navy, color: "#fff", display: "flex", flexDirection: "column", gap: 8 }}>
      {error && <p role="alert" style={{ margin: 0, fontSize: 13, lineHeight: 1.5, textAlign: "left" }}>{error}</p>}
      <div style={{ height: 5, borderRadius: 5, background: "rgba(255,255,255,.2)", overflow: "hidden" }}><div style={{ width: at * 100 + "%", height: "100%", background: "#fff" }}/></div>
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" onClick={() => skip(-5)} style={dark(false)}>◀ 5초</button>
        <button type="button" onClick={() => press(no)} style={{ ...dark(true), flex: 1, minWidth: 0, padding: "0 4px", fontSize: 15, lineHeight: 1.2, whiteSpace: "normal", wordBreak: "keep-all" }}>{playing ? `❚❚ ${no}번 멈춤` : mid ? "▶ 이어 듣기" : `▶ ${no}번 듣기`}</button>
        <button type="button" onClick={() => start(no)} style={dark(false)}>처음부터</button>
      </div>
      <div style={{ display: "flex", gap: 6 }}>{SPEEDS.map(([v, name]) => <button key={v} type="button" aria-pressed={speed === v} onClick={() => change(v)} style={{ ...dark(speed === v), flex: 1, padding: 0 }}>{name}</button>)}</div>
    </div>
  </>;
}

export function QuestionListen({ studentId, round, title, wrong, onBack }) {
  const missed = new Set(wrong), rows = questionCuts(round.id).items.map(q => ({ no: q.no, note: (q.no === "16~17" ? missed.has(16) || missed.has(17) : missed.has(Number(q.no))) ? "지난번에 틀림" : "" }));
  return <div>
    <button type="button" onClick={onBack} style={{ minHeight: TAP, border: "none", background: "transparent", color: "#1C66A5", fontSize: 14, fontWeight: 700, cursor: "pointer", padding: "2px 10px 2px 0", marginBottom: 2, fontFamily: "inherit" }}>← 회차 메뉴</button>
    <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #eee", padding: "14px 14px 12px" }}>
      <div style={{ fontSize: 17, fontWeight: 800 }}>{title}</div>
      <div style={{ fontSize: 13, color: UI.sub, margin: "3px 0 6px" }}>누른 문제만 나와요. 우리말 문제는 건너뛰고 영어부터 나와요.</div>
      <QuestionPlayer studentId={studentId} round={round} rows={rows}/>
    </div>
  </div>;
}
