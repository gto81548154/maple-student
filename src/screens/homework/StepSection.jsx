import { useState } from "react";
import { LESSON_SESSION_COLORS, groupTodoLessonSessionItems } from "../../domain/todo.jsx";
import { NotebookLinks } from "../notebook/NotebookLinks.jsx";
import { HomeworkItem } from "./HomeworkItem.jsx";
import { UI } from "../../theme/tokens.jsx";

const stepIcons = [
  "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  "M4 5q0-2 2-2h12q2 0 2 2v14q0 2-2 2H6q-2 0-2-2zM8 8h8m-8 4h4m-4 4h2m3 0 1.5 1.5L18 14",
  "M3 4h18v13H3zM8 21l4-4 4 4M7 12l3-3 3 3 4-4",
  "M5 15 16 4q1-1 2 0l2 2q1 1 0 2L9 19l-5 1zm9-9 4 4M13 20h7",
  "M3 7V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm9 3v6m-3-3 3 3 3-3"
];

export function StepSection({ step, notebookAuth, onBooks, displayNum, stampDate, isChecked, isFailed, getFailReason, studentVideos = [], viewingVideo, toggleVideo }) {
  const { label, notice, items } = step;
  const [open, setOpen] = useState(true);
  const books = notebookAuth ? step.notebooks || [] : [];
  const hasItems = items.length > 0 || books.length > 0;
  // [108차수 · 검토 2번] 확인 전·재시·완료를 따로 센다. 재시가 하나라도 있으면 "확인 완료"라고 쓰지 않는다.
  const failN = hasItems ? items.filter(it => isFailed && isFailed(it)).length : 0;
  const doneN = hasItems ? items.filter(it => !(isFailed && isFailed(it)) && isChecked(it)).length : 0;
  const pending = hasItems ? items.length - failN - doneN : 0;
  const foldSummary = [pending > 0 ? `검사할 항목 ${pending}개` : "", failN > 0 ? `재시 ${failN}개` : ""].filter(Boolean).join(" · ") || (items.length ? `${items.length}개 모두 확인` : `본문노트 ${books.length}권`);
  const headId = `step-head-${step.key}`;
  const bodyId = `step-body-${step.key}`;
  return (
    <div className="td-step">
      <button type="button" id={headId} className="td-label" onClick={()=>setOpen(o=>!o)}
        aria-expanded={hasItems ? open : undefined} aria-controls={hasItems && open ? bodyId : undefined} disabled={!hasItems}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" fill="none">
          <path d={stepIcons[displayNum-1]}/>
        </svg>
        {label}
        {!hasItems && <small>없음</small>}
        {hasItems && !open && <small>{foldSummary}</small>}
      </button>
      {hasItems && open && (
        <div id={bodyId} role="region" aria-labelledby={headId}>
          {books.length > 0 && <NotebookLinks onBooks={onBooks} key={notebookAuth.student} books={books} auth={notebookAuth}/>}
          {notice && <p className="td-note">{notice.replace(/^→\s*/, "")}</p>}
          {(() => {
            // [112차수] ③오늘 수업을 원장앱에서 1차·2차로 나눴으면 이름 줄을 넣어 칸별로 묶는다(보여 주는 순서만 바뀜, 체크는 그대로)
            const sessGroups = step.key === "step3" ? groupTodoLessonSessionItems(items) : null;
            const renderItem = (item) => (
              <HomeworkItem
                key={item.key || item.legacyKey || `${item.type}_${item.idx}`}
                item={item}
                stampDate={stampDate} paperTest={step.key==="step2"}
                isCheckedFn={isChecked}
                isFailedFn={isFailed}
                getFailReasonFn={getFailReason}
                studentVideos={studentVideos}
                viewingVideo={viewingVideo}
                toggleVideo={toggleVideo}
              />
            );
            if (!sessGroups) return items.map(renderItem);
            return sessGroups.map((g, gi) => {
              const col = LESSON_SESSION_COLORS[g.session] || LESSON_SESSION_COLORS[3];
              return (
                <div key={`sess-${g.session}`} role="group" aria-label={`${g.session}차 수업`} data-lesson-group={g.session}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", background: col.soft, borderLeft: `4px solid ${col.main}`, borderTop: gi ? "1px solid #EEF1F5" : "none" }}>
                    <span style={{ fontSize: 14, fontWeight: 800, color: col.text }}>{g.session}차 수업</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: UI.sub }}>{g.entries.length}개</span>
                  </div>
                  {g.entries.map(e => renderItem(e.item))}
                </div>
              );
            });
          })()}
        </div>
      )}
    </div>
  );
}
