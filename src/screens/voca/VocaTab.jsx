import { useState } from "react";
import { studentParams, isTablet, tabletVocaSrc } from "../../core/tablet.js";
import { IS_STAFF_VIEW, IS_TEACHER_MODE } from "../../core/auth.jsx";
import { VOCA_APP_URL, WORKER_ORIGIN } from "../../core/config.jsx";
import { getNaesinVocaParams } from "../../domain/examRange.jsx";
import { studentShelf } from "../../domain/voca.jsx";
import { schoolPictures } from "../../domain/bookDrawer.mjs";
import { TAB_BAR_H, UI } from "../../theme/tokens.jsx";
import { VocaFrame } from "./VocaFrame.jsx";

// 같은 학생의 교재 배정이 바뀌더라도 풀고 있는 문제와 완료 전송은 끊지 않는다.
// QR 종료나 학생 교체 시에는 바깥 컴포넌트와 함께 즉시 사라진다.
function StudyFrame({ scope, src, onHwState, ...props }) {
  const [active, setActive] = useState(null);
  const pending = active && (active.scope !== scope || active.src !== src);
  return <>
    {pending && <div role="status" style={{margin:"0 16px 8px",color:"#1c5681",fontSize:14}}>
      교재 배정이 바뀌었어요. 공부를 마치면 새 목록을 보여 드려요.
    </div>}
    <VocaFrame {...props} key={active?.scope ?? scope} src={active?.src ?? src}
      onHwState={(busy, studying) => {
        onHwState(busy);
        setActive(previous => busy || studying ? previous ?? { scope, src } : null);
      }} />
  </>;
}

// [119차수] 단어 탭 그리기 — App.jsx의 `tab === "voca"` 덩어리를 그대로 옮긴 것(동작·모양 그대로).
export function renderVocaTab(C) {
  const { examDdays, examRanges, setVocaHwTask, setVocaOpenLast, setVocaOpenTask, student, studentId, taskVoca, vocaHwBusyRef, vocaHwRec, vocaHwTask, vocaOpenLast, vocaOpenTask, vocaPassLabel } = C;
          // ─── [단어 TEST] 마플보카 임베드 ───
          // 학생 링크의 id/t 를 그대로 넘겨 이름표(학생 식별)와 학원 서버 저장을 자동 연결한다.
          const sp = studentParams();
          const { ids: books, plus, pictures } = studentShelf(C);
          const q = new URLSearchParams();
          q.set("id", String(studentId || sp.get("id") || ""));
          if (sp.get("t")) q.set("t", sp.get("t"));
          if (student?.name) q.set("n", student.name);
          if (WORKER_ORIGIN) q.set("api", WORKER_ORIGIN);
          // [171차수] 원장님이 학생 화면을 열어 볼 때는 "보기 전용" — 단어장에서 무엇을 눌러도 그 학생 기록이 바뀌지 않는다.
          if (IS_STAFF_VIEW) q.set("ro", "1");
          if (books.length) q.set("books", books.join(","));
          if (plus) q.set("plus", plus);   // [248차수] 전체 책장에 더할 숙제 책 한 권
          const nsp = getNaesinVocaParams(student, examRanges, examDdays);   // [내신 4차수] 내 학교·이번 시험범위
          if (nsp.sc && nsp.nsl.length) pictures.school = schoolPictures(student, C.drawer);
          if (nsp.sc) q.set("sc", nsp.sc);
          if (nsp.nsl.length) q.set("nsl", nsp.nsl.join(","));
          if (nsp.year && nsp.exam) { q.set("nsy", String(nsp.year)); q.set("nse", nsp.exam); }   // [128차수] 지금 준비하는 시험 — 올린 내신 단어 중 이 시험 것을 먼저 보여 준다
          const src = isTablet() ? tabletVocaSrc(q) : `${VOCA_APP_URL}?${q.toString()}`;
          // 공용 기기의 주소는 항상 같다. 실제 교재·시험 범위가 바뀔 때만 새 범위를 읽는다.
          const frameKey = isTablet() ? JSON.stringify([[...books].sort(), plus, nsp.sc, nsp.nsl, nsp.year, nsp.exam]) : "personal";
          // [107차수 09-08] 통과 안내 = 부모가 이미 아는 확실한 도장(vocaHwRec)으로만 표시(계획서 8.5 — 새 판정 문·저장소 없음).
          //   확인 중(null)·조회 실패·선생님 화면(IS_TEACHER_MODE)은 통과로 취급하지 않는다. 숙제가 없는 날은 아무 말도 안 한다.
          const hwPassed = !!taskVoca && !!vocaHwRec && !IS_TEACHER_MODE;
          return (
            <div>
              {hwPassed && (
                <div role="status" style={{ display: "flex", alignItems: "center", gap: 8, background: UI.okBg, border: "1px solid #BFE5CE", borderRadius: 12, padding: "11px 14px", marginBottom: 12, fontSize: 14, fontWeight: 800, color: UI.okFg }}>
                  <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: "50%", background: UI.okFg, color: "#fff", fontSize: 12, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>✓</span>
                  {vocaPassLabel}
                </div>
              )}
              {/* [107차수] 마플보카가 학생앱 안에서는 같은 배경색(새 디자인)을 쓰므로 흰 테두리 상자를 없애고 그대로 이어 붙인다 */}
              <div style={{ margin: "0 -16px" }}>
                <StudyFrame key={studentId} scope={frameKey} title="단어장" pictures={pictures} src={src} topOffset={TAB_BAR_H + 12} openLast={vocaOpenLast} onOpenLastDone={() => setVocaOpenLast(false)}
                onHwState={(busy) => { vocaHwBusyRef.current = !!busy; }}
                  openTask={vocaOpenTask} onOpenTaskDone={() => setVocaOpenTask(null)}
                  hwTask={vocaHwTask} onHwTaskDone={() => setVocaHwTask(null)} />
              </div>
            </div>
          );
}
