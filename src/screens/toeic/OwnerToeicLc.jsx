import { useMemo, useRef, useState } from "react";
import { TAP, UI } from "../../theme/tokens.jsx";
import { toeicFileUrl } from "../../domain/toeic.jsx";
import { addLcResult, lcWeek, pickToeicLc, toeicLcBank, toeicLcStats } from "../../domain/toeicLc.mjs";
import { LessonPdf } from "../../ui/TabletFiles.jsx";
import { loadLcLog, saveLcLog, useToeicLcData } from "./toeicLcStore.jsx";
import { useToeicClip } from "./useToeicClip.jsx";

// ═══ [249차수] LC 5문제 — 파트2(짧은 대화)를 책 없이 소리만 듣고 푼다 ═══
const PURPLE = "#6b3fa0", GREEN = "#1f7a4d";
const card = { background: "#fff", border: `1px solid ${UI.line}`, borderRadius: 14, padding: "14px 15px" };
const btn = (bg, fg, bd) => ({ display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", width: "100%", minHeight: 52, padding: "10px 0", borderRadius: 12, fontSize: 16, fontWeight: 900, cursor: "pointer", fontFamily: "inherit", textDecoration: "none", border: `1.5px solid ${bd || bg}`, background: bg, color: fg });
const small = { minHeight: TAP, padding: "8px 14px", borderRadius: 10, border: `1.5px solid ${PURPLE}`, background: "#fff", color: PURPLE, fontSize: 14, fontWeight: 800, fontFamily: "inherit", cursor: "pointer" };
const note = { fontSize: 13, color: UI.sub, lineHeight: 1.6, textAlign: "center" };
const bookName = q => `${q.v}권 TEST ${String(q.t).padStart(2, "0")}`;

export function OwnerToeicLc() {
  const { data, failed, retry } = useToeicLcData();
  const bank = useMemo(() => (data ? toeicLcBank(data) : null), [data]);
  const [log, setLog] = useState(loadLcLog), [kept, setKept] = useState(true);
  const [set, setSet] = useState(null), [mode, setMode] = useState("practice"), [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState(""), [results, setResults] = useState([]);
  const lock = useRef(false), clip = useToeicClip();
  const listen = (q, part = "") => clip.play(q.test, ...(part ? q.parts[part] : [q.from, q.to]), q.id + part);
  const start = next => {
    const list = pickToeicLc(bank, log, next);
    if (!list.length) return;
    lock.current = false; setMode(next); setSet(list); setIdx(0); setPicked(""); setResults([]); window.scrollTo?.(0, 0);
    listen(list[0]);
  };
  const pick = letter => {
    if (lock.current) return;
    lock.current = true;
    const q = set[idx], ok = letter === q.a, next = addLcResult(loadLcLog(), q.id, ok);
    clip.stop();
    setKept(saveLcLog(next)); setLog(next); setPicked(letter); setResults(r => [...r, { q, letter, ok }]);
  };
  const go = () => {
    if (!lock.current) return;
    lock.current = false; setPicked(""); setIdx(idx + 1);
    if (set[idx + 1]) listen(set[idx + 1]); else clip.stop();
  };
  const leave = () => { clip.stop(); setSet(null); };
  const stats = toeicLcStats(log), wrong = Math.min(5, stats.wrongNow);
  let body;
  if (failed) body = <div style={{ ...card, textAlign: "center" }}><p style={{ ...note, marginBottom: 12 }}>LC 문제를 불러오지 못했어요.<br/>인터넷을 확인해 주세요.</p><button onClick={retry} style={btn(PURPLE, "#fff")}>다시 불러오기</button></div>;
  else if (!bank) body = <div style={{ padding: 40, ...note }}>LC 문제를 불러오는 중이에요...</div>;
  else if (!set) {
    const week = lcWeek(log);
    body = <>
      <div style={card}>
        <div style={{ fontSize: 13.5, fontWeight: 800, color: PURPLE }}>파트2 짧은 대화</div>
        <div style={{ fontSize: 20, fontWeight: 900, color: UI.text, marginTop: 5 }}>푼 문제 {stats.done} / {bank.length.toLocaleString("ko-KR")}</div>
        <div style={{ height: 8, borderRadius: 8, background: UI.line, overflow: "hidden", marginTop: 11 }}><div style={{ width: stats.done / bank.length * 100 + "%", height: "100%", background: PURPLE }}/></div>
      </div>
      <button onClick={() => start("practice")} style={{ ...btn(PURPLE, "#fff"), minHeight: 64, fontSize: 19 }}>▶ 5문제 듣기</button>
      <div style={{ ...note, marginTop: -4 }}>책 없이 소리만 듣고 풀어요. 2분쯤 걸려요.</div>
      {wrong > 0 && <button onClick={() => start("wrong")} style={btn("#fff", PURPLE, PURPLE)}>틀린 문제 {wrong === stats.wrongNow ? wrong + "개" : `${stats.wrongNow}개 중 ${wrong}개`} 다시 풀기</button>}
      {week.length > 0 && <section aria-label="최근 7일" style={card}>
        <div style={{ fontSize: 14.5, fontWeight: 900, color: UI.text }}>최근 7일</div>
        {week.map(d => <div key={d.day} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "10px 0 0", fontSize: 14, fontWeight: 700, color: UI.text }}><span>{d.label}</span><span>{d.n}문제 중 {d.ok}개 맞음</span></div>)}
      </section>}
      <div style={note}>LC 5문제 기록은 이 기기에만 남아요.</div>
    </>;
  } else if (idx >= set.length) {
    const bad = results.filter(r => !r.ok), tests = [...new Map(bad.map(r => [r.q.test, r.q])).values()];
    body = <>
      <div style={{ ...card, textAlign: "center" }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: GREEN }}>{mode === "wrong" ? "틀린 문제를 다시 풀었어요" : "끝났어요"}</div>
        <div style={{ fontSize: 34, fontWeight: 900, color: UI.text, marginTop: 4 }}>{results.length - bad.length} / {set.length}</div>
      </div>
      {bad.length > 0 && <section aria-label="틀린 문제" style={card}>
        <div style={{ fontSize: 15, fontWeight: 900, color: UI.text }}>틀린 문제 다시 듣기</div>
        {bad.map(({ q, letter }) => { const on = clip.clip === q.id && (clip.playing || clip.loading);
          return <div key={q.id} style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 10, fontSize: 14, fontWeight: 700, color: UI.text }}>
            <span style={{ flex: 1 }}>{q.n}번 <span style={{ color: PURPLE }}>내 답 {letter}</span> <span style={{ color: GREEN }}>정답 {q.a}</span></span>
            <button aria-label={q.n + "번 " + (on ? "멈춤" : "듣기")} onClick={() => (on ? clip.stop() : listen(q))} style={small}>{on ? "❚❚ 멈춤" : "▶ 듣기"}</button>
          </div>; })}
        {clip.error && <p role="alert" style={{ ...note, color: PURPLE, marginTop: 10 }}>{clip.error}</p>}
        {tests.map(q => <LessonPdf key={q.test} url={toeicFileUrl(q.v, "lc", String(q.t).padStart(2, "0"), "a")} style={{ ...btn("#fff", PURPLE, PURPLE), marginTop: 12 }}>{tests.length > 1 ? bookName(q) + " " : ""}해설 보기</LessonPdf>)}
      </section>}
      {mode === "wrong" && wrong > 0 ? <button onClick={() => start("wrong")} style={btn(PURPLE, "#fff")}>▶ 틀린 문제 더 풀기</button> : <button onClick={() => start("practice")} style={btn(PURPLE, "#fff")}>▶ 5문제 더</button>}
      <button onClick={leave} style={btn("#fff", UI.sub, UI.line)}>그만하기</button>
    </>;
  } else {
    const q = set[idx], whole = clip.clip === q.id;
    body = <>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontSize: 16, fontWeight: 900, color: PURPLE }}>{idx + 1} / {set.length}</span>
        <span style={{ fontSize: 12.5, color: UI.sub, fontWeight: 700 }}>{bookName(q)}, {q.n}번</span>
      </div>
      <div style={{ ...card, textAlign: "center" }}>
        <div role="status" style={{ fontSize: 17, fontWeight: 900, color: picked ? (picked === q.a ? GREEN : PURPLE) : UI.text, minHeight: 26 }}>
          {picked ? (picked === q.a ? "맞았어요" : `틀렸어요. 정답은 ${q.a}예요`) : clip.loading ? "소리를 불러오는 중이에요" : "듣고 고르세요"}</div>
        <div style={{ height: 8, borderRadius: 8, background: UI.line, overflow: "hidden", margin: "13px 0" }}><div style={{ width: (whole ? clip.at * 100 : 0) + "%", height: "100%", background: PURPLE }}/></div>
        {picked ? <div style={{ display: "flex", gap: 6 }}>
          {[["", "이 문제"], ["q", "질문"], [q.a, "정답 " + q.a], ...(picked === q.a ? [] : [[picked, "내 답 " + picked]])].map(([part, label]) => { const color = part === q.a ? GREEN : PURPLE;
            return <button key={label} aria-label={label + " 다시 듣기"} onClick={() => listen(q, part)} style={{ ...small, flex: 1, padding: "8px 0", fontSize: 13, whiteSpace: "nowrap", borderColor: color, color }}>▶ {label}</button>; })}
        </div> : <div style={{ display: "flex", justifyContent: "center", gap: 8 }}>
          <button onClick={() => listen(q)} style={small}>▶ 다시 듣기</button>
          {whole && !clip.ended && !clip.loading && !clip.error && <button onClick={clip.toggle} style={small}>{clip.playing ? "❚❚ 멈춤" : "▶ 이어 듣기"}</button>}
        </div>}
        {clip.error && <p role="alert" style={{ ...note, color: PURPLE, marginTop: 10 }}>{clip.error}</p>}
      </div>
      {["A", "B", "C"].map(letter => { const right = picked && letter === q.a, mine = picked === letter && !right;
        return <button key={letter} disabled={!!picked} onClick={() => pick(letter)} aria-label={letter + (right ? " 정답" : mine ? " 내 답" : "")} style={{ height: picked ? 56 : 80, borderRadius: 15, cursor: picked ? "default" : "pointer", fontFamily: "inherit", fontSize: picked ? 22 : 30, fontWeight: 900, color: right ? GREEN : mine ? PURPLE : UI.text,
          border: `2px solid ${right ? GREEN : mine ? PURPLE : UI.line}`, background: right ? "#e3f3ea" : mine ? "#f3eefa" : "#fff" }}>{letter}{right && <span style={{ fontSize: 14 }}> 정답</span>}{mine && <span style={{ fontSize: 14 }}> 내 답</span>}</button>; })}
      {!kept && <p role="alert" style={{ ...note, color: PURPLE }}>이 기기에 기록을 남기지 못했어요. 브라우저 저장 공간을 확인해 주세요.</p>}
      {picked && <button onClick={go} style={{ ...btn(PURPLE, "#fff"), minHeight: 60, fontSize: 18 }}>{idx + 1 < set.length ? "다음 문제 ▶" : "결과 보기"}</button>}
      <button onClick={leave} style={{ minHeight: TAP, border: 0, background: "transparent", color: UI.sub, fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>그만하기</button>
    </>;
  }
  return <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>{clip.element}{body}</div>;
}
