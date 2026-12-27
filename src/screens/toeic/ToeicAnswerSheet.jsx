import { useEffect, useState } from "react";
import { TAP, UI } from "../../theme/tokens.jsx";
import { toeicChoices } from "../../domain/toeicAnswerKeys.mjs";

// [250차수] 답안지 — 답 보관·저장·채점은 useToeicAnswers.jsx가 하고 여기는 보여 주기만 한다.
//   채점 결과가 맨 위, 같은 답을 한 번 더 누르면 지워진다(지움 단추를 없애 답 단추가 커졌다). 자주 안 쓰는 것은 [더 보기]에 넣었다.
const PURPLE = "#6b3fa0", GREEN = "#1f7a4d";
const btn = on => ({ minHeight: TAP, padding: "8px 10px", borderRadius: 9, fontFamily: "inherit", fontSize: 14, fontWeight: 800, cursor: "pointer", border: "1px solid " + (on ? PURPLE : UI.line), background: on ? PURPLE : "#fff", color: on ? "#fff" : "#344054" });
const box = { background: "#fff", border: `1px solid ${UI.line}`, borderRadius: 14, padding: 14 };
export function ToeicAnswerSheet({ sheet, num, onNum, onListen, listening, children }) {
  const { section, numbers, answers, count, grade, unchanged, isPending, busy, message, confirm, error, onlyHere, saved, edit, send, restore, cancel } = sheet;
  const [page, setPage] = useState(Math.floor((num - numbers[0]) / 10));
  useEffect(() => { setPage(Math.floor((num - numbers[0]) / 10)); }, [num, numbers[0]]);   // eslint-disable-line react-hooks/exhaustive-deps
  const turn = n => { cancel(); setPage(n); onNum?.(numbers[n * 10]); };
  const empty = answers.indexOf(null);
  return <section aria-label="토익 답안지" style={{ display: "flex", flexDirection: "column", gap: 11 }}>
    {grade && <div aria-label="최근 채점 결과" style={{ ...box, border: `1.5px solid ${GREEN}` }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: GREEN }}>채점 결과</div>
      <div style={{ fontSize: 30, fontWeight: 900, color: UI.text }}>{grade.score} / 100</div>
      {!unchanged && <p style={{ fontSize: 13, color: PURPLE, fontWeight: 700 }}>답이 바뀌었어요. 이건 바꾸기 전 결과예요.</p>}
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>{grade.parts.map(p => <div key={p.part} style={{ flex: 1, textAlign: "center", padding: "8px 0", borderRadius: 10, background: "#f4f6f9", fontSize: 12, color: UI.sub, fontWeight: 700 }}>파트{p.part}<div style={{ fontSize: 16, fontWeight: 900, color: UI.text }}>{p.correct}<span style={{ fontSize: 12, color: UI.sub }}>/{p.total}</span></div></div>)}</div>
      <p style={{ fontSize: 12, color: UI.sub, marginTop: 9 }}>토익 점수가 아니라 맞은 개수예요.{grade.unanswered ? ` 안 고른 ${grade.unanswered}개는 틀린 것으로 셌어요.` : ""}</p>
      {grade.score < 100 && <details style={{ marginTop: 6 }}><summary style={{ minHeight: TAP, lineHeight: TAP + "px", cursor: "pointer", fontSize: 14.5, fontWeight: 800, color: PURPLE }}>틀린 {100 - grade.score}문제 보기</summary>
        {grade.correct.map((ok, i) => !ok && <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderTop: `1px solid ${UI.line}`, fontSize: 14, fontWeight: 700 }}>
          <span style={{ flex: 1 }}>{numbers[i]}번 <span style={{ color: PURPLE }}>내 답 {grade.answers[i] || "없음"}</span> <span style={{ color: GREEN }}>정답 {grade.correctAnswers[i]}</span></span>
          {onListen && <button aria-label={numbers[i] + "번 " + (listening === numbers[i] ? "멈춤" : "듣기")} onClick={() => onListen(numbers[i])} style={{ ...btn(false), borderColor: PURPLE, color: PURPLE }}>{listening === numbers[i] ? "❚❚ 멈춤" : "▶ 듣기"}</button>}
        </div>)}
      </details>}
    </div>}
    <div style={box}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, fontWeight: 900, fontSize: 16, color: UI.text }}><span>답 고르기{onListen && <span style={{ fontSize: 12.5, fontWeight: 700, color: UI.sub }}> · ▶ 번호 = 그 문제만 듣기</span>}</span><span style={{ fontSize: 14, color: UI.sub }}>{count} / 100</span></div>
      {error && <p role="alert" style={{ fontSize: 13, color: PURPLE, marginTop: 6 }}>{error}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 5, margin: "10px 0" }}>
        {Array.from({ length: 10 }, (_, n) => { const full = answers.slice(n * 10, n * 10 + 10).every(Boolean);
          return <button key={n} style={{ ...btn(page === n), padding: "8px 2px", fontSize: 12, whiteSpace: "nowrap", ...(full && page !== n ? { background: "#e3f3ea", color: GREEN } : {}) }} aria-label={numbers[n * 10] + "번부터 " + numbers[n * 10 + 9] + "번" + (full ? " 다 고름" : "")} aria-pressed={page === n} onClick={() => turn(n)}>{numbers[n * 10]}–{numbers[n * 10 + 9]}</button>; })}
      </div>
      {numbers.slice(page * 10, page * 10 + 10).map(number => {
        const index = number - numbers[0], mine = answers[index];
        return <div key={number} role="group" aria-label={number + "번 답"} style={{ padding: "4px 0", display: "flex", alignItems: "center", gap: 6 }}>
          {onListen ? <button aria-label={number + "번 소리 " + (listening === number ? "멈춤" : "듣기")} onClick={() => onListen(number)} style={{ ...btn(listening === number), width: 58, flexShrink: 0, padding: 0, whiteSpace: "nowrap", border: "1px solid " + PURPLE, color: listening === number ? "#fff" : PURPLE }}>{listening === number ? "❚❚" : "▶"} {number}</button>
            : <span style={{ width: 34, flexShrink: 0, fontSize: 14.5, fontWeight: 900, color: number === num ? PURPLE : UI.text }}>{number}</span>}
          {toeicChoices(section, number).split("").map(choice => <button key={choice} disabled={busy || !!error} aria-label={number + "번 " + choice} aria-pressed={mine === choice} onClick={() => edit(index, mine === choice ? null : choice)} style={{ ...btn(mine === choice), flex: 1, fontSize: 15 }}>{choice}</button>)}
        </div>;
      })}
      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        {empty >= 0 && Math.floor(empty / 10) !== page && <button style={{ ...btn(false), flex: 1 }} onClick={() => turn(Math.floor(empty / 10))}>안 고른 {numbers[empty]}번으로</button>}
        {page < 9 && <button style={{ ...btn(false), flex: 1 }} onClick={() => turn(page + 1)}>다음 10문제 ›</button>}
      </div>
    </div>
    <button style={{ ...btn(true), minHeight: 56, fontSize: 17, opacity: busy || error || isPending || unchanged || count === 0 ? .45 : 1 }} disabled={busy || !!error || isPending || unchanged || count === 0} onClick={() => send(true)}>{isPending ? "채점하는 중이에요" : unchanged ? "채점했어요" : "채점하기"}</button>
    {confirm && <div role="alert" style={{ ...box, borderColor: PURPLE, background: "#f8f5fc" }}>
      <p style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>안 고른 {100 - count}개를 틀린 것으로 하고 채점할까요?</p>
      <div style={{ display: "flex", gap: 6 }}><button style={{ ...btn(true), flex: 1 }} disabled={busy} onClick={() => send(true)}>채점하기</button><button style={{ ...btn(false), flex: 1 }} onClick={cancel}>더 풀기</button></div>
    </div>}
    {message && <p role="status" style={{ fontSize: 13, lineHeight: 1.6, color: UI.sub }}>{message}</p>}
    <details style={box}><summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 800, color: UI.sub }}>더 보기</summary>
      <p style={{ fontSize: 13, color: UI.sub, lineHeight: 1.6, margin: "10px 0" }}>고른 답은 이 기기에 저절로 남아요. 다른 기기에서 이어 풀 때만 [답 저장]을 눌러 주세요.{onlyHere ? " 지금은 이 기기에만 있는 답이 있어요." : ""}</p>
      <div style={{ display: "flex", gap: 6 }}>
        <button style={{ ...btn(false), flex: 1 }} disabled={busy || !!error || saved} onClick={() => send(false)}>답 저장</button>
        <button style={{ ...btn(false), flex: 1 }} disabled={busy || isPending} onClick={restore}>저장된 답 불러오기</button>
      </div>
      {children}
    </details>
  </section>;
}
