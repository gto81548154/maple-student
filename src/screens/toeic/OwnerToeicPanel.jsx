import { useEffect, useState } from "react";
import { goBackRoute, pushRoute } from "../../core/route.jsx";
import { TAP, UI } from "../../theme/tokens.jsx";
import { TOEIC_BOOKS, TOEIC_TESTS, parseToeicId, toeicDoneCount, toeicId, toeicNextLc } from "../../domain/toeic.jsx";
import { ToeicTest } from "./ToeicTest.jsx";

// 토익 회차 고르기. [250차수] 고르면 회차 화면(ToeicTest)이 온 화면으로 열린다.
//   폰 뒤로가기로도 닫히게 주소 기록에 한 칸 쌓는다(화면 이름은 그대로 toeic).
const PURPLE = "#6b3fa0", GREEN = "#1f7a4d";
const opened = () => { try { return window.history.state?.toeic || ""; } catch { return ""; } };
export function OwnerToeicPanel({ toeic, pickId, onPicked }) {
  const { tests, loaded, save } = toeic;
  const [sel, setSel] = useState(""), [book, setBook] = useState(() => (parseToeicId(pickId) || {}).v || TOEIC_BOOKS[0]);
  const open = id => { pushRoute("toeic", { toeic: id }); setSel(id); setBook(parseToeicId(id).v); save(id, { open: true }); };
  const close = () => { if (opened() === sel) goBackRoute(); else setSel(""); };
  useEffect(() => {
    const pop = () => { if (!opened()) setSel(""); };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  // 홈 카드에서 "바로 듣기"로 들어오면 그 회차를 연다
  useEffect(() => { if (!pickId) return; if (parseToeicId(pickId)) open(pickId); if (onPicked) onPicked(); }, [pickId]);   // eslint-disable-line react-hooks/exhaustive-deps
  const next = toeicNextLc(tests), p = parseToeicId(next), started = !!(tests[next]?.openedAt || tests[next]?.answerDraft);
  useEffect(() => { if (loaded && !pickId && p) setBook(p.v); }, [loaded]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!loaded) return <div style={{ padding: 40, textAlign: "center", color: UI.dim, fontSize: 14 }}>불러오는 중...</div>;
  const card = { background: "#fff", border: `1px solid ${UI.line}`, borderRadius: 14, padding: "13px 14px" };
  const grid = part => <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, marginTop: 9 }}>
    {TOEIC_TESTS.map(nn => {
      const id = toeicId(book, part, nn), r = tests[id] || {}, filled = (r.answerDraft || []).filter(Boolean).length, going = !r.done && filled > 0;
      return <button key={id} onClick={() => open(id)} aria-label={`${part.toUpperCase()} TEST ${nn}${r.done ? " 다 풂" : going ? " 푸는 중" : ""}`} style={{ minHeight: 52, padding: "5px 0", borderRadius: 10, cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 900, lineHeight: 1.25,
        border: `1px solid ${r.done ? GREEN : going ? PURPLE : "#d6d9de"}`, background: r.done ? "#e3f3ea" : going ? "#f3eefa" : "#fff", color: r.done ? GREEN : going ? PURPLE : "#4a5060" }}>{nn}
        {(r.done || going) && <span style={{ display: "block", fontSize: 11, fontWeight: 800 }}>{r.done ? (r.score != null ? r.score + "개" : "✓") : filled + "/100"}</span>}</button>;
    })}
  </div>;
  const list = (part, label, color) => <div style={card}>
    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}><span style={{ fontSize: 14.5, fontWeight: 900, color }}>{label}</span><span style={{ fontSize: 12.5, color: UI.sub, fontWeight: 700 }}>{toeicDoneCount(tests, book, part)} / 10회 풀었어요</span></div>
    {grid(part)}
  </div>;
  return <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
    <button onClick={() => open(next)} style={{ minHeight: 62, borderRadius: 13, border: 0, background: PURPLE, color: "#fff", fontFamily: "inherit", fontSize: 17, fontWeight: 900, cursor: "pointer" }}>▶ {p.v}권 LC TEST {p.nn} {started ? "이어서 풀기" : "풀기"}</button>
    <div style={{ display: "flex", gap: 6 }}>
      {[1, 2, 3, 4].map(v => <button key={v} aria-pressed={book === v} onClick={() => setBook(v)} style={{ flex: 1, minHeight: TAP, borderRadius: 10, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 800, border: `1px solid ${book === v ? UI.navy : UI.line}`, background: book === v ? UI.navy : "#fff", color: book === v ? "#fff" : UI.sub }}>{v}권</button>)}
    </div>
    {list("lc", "LC 듣기", PURPLE)}
    {list("rc", "RC 읽기", GREEN)}
    {sel && <ToeicTest key={sel} id={sel} toeic={toeic} onBack={close}/>}
  </div>;
}
