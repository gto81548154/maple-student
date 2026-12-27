import { lazy, Suspense, useEffect, useState } from "react";
import { loadExam } from "./exam.mjs";
import { selectItems, wrongQuery } from "./logic.mjs";

const Study = lazy(() => import("./index.jsx").then(m => ({ default: m.ScriptStudy })));
// 채점 결과 화면에서 그 자리에 연다 — 닫으면 보던 결과로 돌아간다.
export const ScriptStudy = props => <Suspense fallback={<p role="status">스크립트를 여는 중이에요…</p>}><Study {...props}/></Suspense>;

// [254차수] 스크립트 공부 단추 — 자료가 있는 회차에만 나온다. 틀린 번호를 알면 그 번호의 문장만 연다.
export function ListenEntry({ examId, wrong, onOpen, style }) {
  const [state, setState] = useState({ status: "checking" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    loadExam(examId).then(exam => { if (current) setState({ status: exam ? "available" : "missing", exam }); },
      () => { if (current) setState({ status: "error" }); });
    return () => { current = false; };
  }, [examId, attempt]);
  const box = { ...style, display: "block", textAlign: "left" }, small = { display: "block", fontSize: 13, fontWeight: 400, marginTop: 3, lineHeight: 1.5 };
  if (state.status === "error") return <button type="button" style={box} onClick={() => {
    setState({ status: "checking" });
    setAttempt(n => n + 1);
  }}>스크립트 자료를 확인하지 못했어요 · 다시 확인</button>;
  if (state.status !== "available") return null;
  const query = wrongQuery(wrong || []), items = query ? selectItems(state.exam.items, query) : [];
  if (wrong && !items.length) return null;
  return <button type="button" style={{ ...box, fontSize: 15, fontWeight: 700, color: "#14783f" }} onClick={() => onOpen(examId, query || null)}>
    {items.length ? "틀린 듣기 스크립트 공부" : "듣기 스크립트 공부"}
    <span style={small}>{items.length ? items.map(q => Number.parseInt(q.no) === Number(q.no) ? Number(q.no) + "번" : q.no + "번").join(", ") + "만 나와요" : "빈칸을 듣고 적은 뒤 정답과 발음 해설을 봐요"}</span>
    {!state.exam.checked && <span style={{ ...small, color: "#6933ba" }}>확인 전 자료예요. 학생에게는 안 보여요.</span>}
  </button>;
}
