import { holidayLabel } from "../../domain/lessonLabels.mjs";
import { DayLabel } from "../calendar/DayLabel.jsx";
import { TAP, UI } from "../../theme/tokens.jsx";
import { CheckinBox, OwnerCheckinPanel, checkinMinutes, fmtCheckinSpan, fmtMinutes } from "./TeacherCheckin.jsx";
import { TEACHER_DK_KO, teacherWorkOn } from "../../domain/teacher.jsx";
import { fmtDateKR, fmtTime, fmtYMD } from "../../domain/time.jsx";

// [122차수] 선생님 캘린더 탭 그리기. TeacherHome.jsx에서 그대로 옮김.
export function renderTeacherCalTab(C, inline = false) {
  const { calSel, calYm, checkIn, checkinBusy, checkinMsg, home, schedPressRef, setHome, setCalSel, setCalYm, setSchedEdit, teacher, today } = C;
          const first = new Date(calYm.y, calYm.m, 1);
          const firstDow = first.getDay();
          const daysInMonth = new Date(calYm.y, calYm.m + 1, 0).getDate();
          // [85차수 08-31 · 원장 요청] 앞뒤 빈칸을 전달·다음달 날짜(연회색)로 채운다 — 누르면 달력이 그 달로 넘어간다
          const cells = [];
          for (let i = firstDow; i > 0; i--) cells.push(new Date(calYm.y, calYm.m, 1 - i));
          for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(calYm.y, calYm.m, d));
          for (let d = 1; cells.length % 7 !== 0; d++) cells.push(new Date(calYm.y, calYm.m + 1, d));
          const move = (diff) => setCalYm(p => { const d = new Date(p.y, p.m + diff, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
          const { allHol } = C;
          const holName = (v) => (typeof v === "string" ? v : (v && v.name) || "휴원");
          const editDay = ds => {
            if(inline) C.openCalendar(ds);
            setCalSel(ds);
            setSchedEdit({ date: ds, openId: "" });
          };
          const navBtn = { width: TAP, height: TAP, borderRadius: 11, border: "1px solid #e5e0d8", background: "#f5f8fc", cursor: "pointer", fontSize: 13, fontWeight: 800, color: UI.sub };
          const selWorkRaw = teacherWorkOn(teacher, calSel);
          const selWork = (allHol[calSel] && !(selWorkRaw && selWorkRaw.kind === "추가")) ? null : selWorkRaw;   // [135차수 f] 휴원일은 근무일이 아님(추가 근무는 예외)
          // [181차수] 출근 기록 — 내 것(선생님). 원장이 보는 선생님 기록은 OwnerCheckinPanel 이 그린다.
          const myCheckins = (home && home.checkins) || {};
          // "기록 없음"은 처음 출근을 적은 날 뒤의 근무일에만 띄운다 — 이 기능이 생기기 전 날짜까지 빨갛게 뜨면 안 된다
          const firstCheckin = Object.keys(myCheckins).sort()[0] || "";
          const missed = (ds, isWork) => !!firstCheckin && isWork && ds > firstCheckin && ds < today && !myCheckins[ds];
          // [180차수] 보고 있는 달의 근무일 — 달력 칸과 같은 규칙(휴원일은 빼고, 추가 근무는 넣는다)
          const monthWork = [];
          for (let d = 1; d <= daysInMonth; d++) {
            const dObj = new Date(calYm.y, calYm.m, d), ds = fmtYMD(dObj);
            const w = teacherWorkOn(teacher, ds);
            const work = (w && !(allHol[ds] && w.kind !== "추가")) ? w : null;
            if (work || myCheckins[ds]) monthWork.push({ ds, d: dObj, w: work, rec: myCheckins[ds] || null });   // [181차수] 근무일이 아닌데 출근을 적은 날도 넣는다
          }
          const selHol = allHol[calSel];
          const monthMin = monthWork.reduce((a, x) => a + checkinMinutes(x.rec), 0);   // [182차수] 이 달 근무 시간(퇴근까지 적힌 날만)
          return (
            <div>
              <div style={inline ? {paddingTop:10} : { background: "#fff", borderRadius: 14, border: `1px solid ${UI.line}`, padding: "14px 12px", boxShadow: "0 1px 4px rgba(0,0,0,.04)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, padding: "0 4px" }}>
                  <button aria-label="이전 달" onClick={() => move(-1)} style={navBtn}>◀</button>
                  <div style={{ fontSize: 16, fontWeight: 800, color: UI.text }}>{calYm.y}년 {calYm.m + 1}월</div>
                  <button aria-label="다음 달" onClick={() => move(1)} style={navBtn}>▶</button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", marginBottom: 4 }}>
                  {TEACHER_DK_KO.map((w, i) => (
                    <div key={w} style={{ textAlign: "center", fontSize: 11.5, fontWeight: 700, color: i === 0 ? "#D2402E" : i === 6 ? UI.blue : UI.dim, padding: "4px 0" }}>{w}</div>
                  ))}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 3 }}>
                  {cells.map((dObj, idx) => {
                    if (!dObj) return <div key={"e" + idx} />;
                    const out = dObj.getMonth() !== calYm.m;   // [85차수] 전달·다음달 날짜 — 연하게, 누르면 그 달로
                    const ds = fmtYMD(dObj);
                    const hol = allHol[ds];
                    const wRaw = teacherWorkOn(teacher, ds);
                    const w = (hol && !(wRaw && wRaw.kind === "추가")) ? null : wRaw;   // [135차수 f] 휴원일에는 "출근" 표시를 안 한다(일부러 넣은 추가 근무는 예외)
                    const isSel = ds === calSel;
                    const isToday = ds === today;
                    return (
                      <button key={ds} aria-label={[fmtDateKR(ds),hol && holName(hol),w && (w.kind==="추가"?"추가 근무":"출근"),w?.time].filter(Boolean).join(" ")}
                        aria-current={isToday?"date":undefined} aria-pressed={isSel}
                        onClick={() => { if (inline) return C.openCalendar(ds); if (out) setCalYm({ y: dObj.getFullYear(), m: dObj.getMonth() }); setCalSel(ds); }}
                        // [근무표 수정 15차수] 원장만 — 길게 누르기(폰) / 우클릭(PC)으로 근무 고치기 창
                        onContextMenu={home?.isOwner ? (e) => { e.preventDefault(); editDay(ds); } : undefined}
                        onTouchStart={home?.isOwner ? () => { schedPressRef.current = setTimeout(() => { editDay(ds); }, 550); } : undefined}
                        onTouchCancel={() => clearTimeout(schedPressRef.current)}
                        onTouchEnd={home?.isOwner ? () => { clearTimeout(schedPressRef.current); } : undefined}
                        onTouchMove={home?.isOwner ? () => { clearTimeout(schedPressRef.current); } : undefined}
                        style={{
                        minWidth: 0, containerType: "inline-size", minHeight: inline ? 46 : 52, padding: "5px 1px 4px", borderRadius: 9, cursor: "pointer",
                        opacity: out ? 0.5 : 1,
                        border: isSel ? `1.8px solid ${UI.blue}` : isToday ? "1.5px solid #b9cff2" : w && w.kind === "추가" ? "1.5px solid #F2C14E" : "1px solid transparent",
                        background: hol ? "#fff0f0" : w ? UI.blueBg : "#fff",
                        display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
                      }}>
                        <span style={{ fontSize: 12.5, fontWeight: isToday ? 800 : 600, color: out ? "#b6bac4" : hol ? "#ff4757" : dObj.getDay() === 0 ? "#D2402E" : dObj.getDay() === 6 ? UI.blue : "#333" }}>{dObj.getDate()}</span>
                        {/* [12차수 원장 지시] 칸에 사람 수를 적지 않는다 — 근무일이면 "출근"만 */}
                        <DayLabel text={w ? (hol ? "추가" : "출근") : holidayLabel(hol)} color={w ? UI.blue : UI.warnFg}/>
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10, padding: "8px 4px 0", borderTop: "1px solid #f2efe9" }}>
                  {[[UI.blueBg, "근무일"], ["#fff0f0", "휴원"]].map(([c, label]) => (
                    <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: UI.sub, fontWeight: 600 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: c, border: "1px solid #e0dcd4", display: "inline-block" }} />{label}
                    </span>
                  ))}
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: UI.sub, fontWeight: 600 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: "#fff", border: "1.5px solid #F2C14E", display: "inline-block" }} />추가 근무
                  </span>
                  {home?.isOwner && <span style={{ fontSize: 11, color: UI.sub, fontWeight: 700 }}>날짜를 길게 누르면 근무를 고칠 수 있어요</span>}

                </div>
              </div>

              {!inline && <div style={{ background: "#fff", borderRadius: 14, border: `1px solid ${UI.line}`, padding: "14px 16px", marginTop: 12, boxShadow: "0 1px 4px rgba(0,0,0,.04)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 9 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 800, color: UI.text }}>{fmtDateKR(calSel)}</div>
                  {calSel === today && <span style={{ fontSize: 11, fontWeight: 800, color: "#0c5a9e", background: UI.blueBg, borderRadius: 999, padding: "2px 8px" }}>오늘</span>}
                </div>
                {selHol && <div style={{ fontSize: 13, fontWeight: 700, color: "#ff4757", marginBottom: 7 }}>휴원 · {holName(selHol)}</div>}
                <div style={{ fontSize: 13.5, fontWeight: 700, color: selWork ? UI.blue : UI.dim, marginBottom: 10 }}>
                  {selWork ? `${selWork.kind === "추가" ? "추가 근무" : "근무"} · ${selWork.time ? `${fmtTime(selWork.time)} 출근` : "시간 미정"}` : "근무일이 아닙니다"}
                </div>
                <button type="button" className="th-roster" onClick={() => { C.setDateStr(calSel); C.setStuQ(""); C.setTab("students"); }}>이날 수업 학생 보기 ›</button>
                {/* [181차수] 출근 기록 — 오늘이면 [출근] 단추, 다른 날이면 그 날 기록. 원장에게는 그 날 출근한 선생님 목록 */}
                {/* [183차수] 고른 날의 내 출근 기록 — 오늘이면 단추, 지난 날이면 기록 + 고치기(미래 날짜에는 안 나온다) */}
                {home?.checkin === true && calSel <= today && (
                  <div style={{ marginBottom: 12 }}>
                    <CheckinBox key={calSel} home={home} setHome={setHome} today={today} date={calSel} checkIn={checkIn} checkinBusy={checkinBusy} checkinMsg={checkinMsg} missed={missed(calSel, !!selWork)} />
                  </div>
                )}
                {/* [182차수] 원장: 그 날 선생님 출근 기록(고치기) + 그 달 모아보기 */}
                <OwnerCheckinPanel home={home} setHome={setHome} calSel={calSel} calYm={calYm} today={today} />
                {/* [180차수 원장 요청 11-19] 수업 학생 명단은 뺐다(학생은 [학생] 탭에서 본다). 대신 보고 있는 달의 근무일을 모아 보여준다. */}
                <div style={{ borderTop: `1px solid ${UI.line}`, paddingTop: 11 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: UI.sub }}>{calYm.m + 1}월 근무</span>
                    <span style={{ fontSize: 13.5, fontWeight: 800, color: UI.text }}>{monthWork.filter(x => x.w).length}일</span>
                    {home?.checkin === true && <span style={{ fontSize: 12, fontWeight: 700, color: UI.okFg }}>출근 기록 {monthWork.filter(x => x.rec).length}일{monthMin ? ` · ${fmtMinutes(monthMin)}` : ""}</span>}
                  </div>
                  {monthWork.length === 0 ? (
                    <div style={{ fontSize: 13, color: UI.dim }}>이 달에는 근무일이 없습니다.</div>
                  ) : (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {monthWork.map(({ ds, d, w, rec }) => (
                        <button key={ds} type="button" onClick={() => setCalSel(ds)}
                          style={{ minHeight: TAP, padding: "6px 10px", borderRadius: 10, cursor: "pointer", fontFamily: "inherit", textAlign: "left",
                            border: `1px solid ${ds === calSel ? UI.blue : w && w.kind === "추가" ? "#F2C14E" : UI.line}`, background: ds < today ? UI.bg : "#fff" }}>
                          <span style={{ display: "block", fontSize: 12.5, fontWeight: 800, color: ds < today ? UI.sub : UI.text }}>{d.getDate()}일 ({TEACHER_DK_KO[d.getDay()]})</span>
                          <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: UI.blue, marginTop: 2 }}>{w ? `${w.time ? fmtTime(w.time) : "시간 미정"}${w.kind === "추가" ? " · 추가" : ""}` : "근무일 아님"}</span>
                          {home?.checkin === true && (rec || missed(ds, !!w)) && <span style={{ display: "block", fontSize: 11, fontWeight: 800, color: rec ? UI.okFg : UI.warnFg, marginTop: 2 }}>{rec ? `✓ ${fmtCheckinSpan(rec)}` : "기록 없음"}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>}
            </div>
          );
}
