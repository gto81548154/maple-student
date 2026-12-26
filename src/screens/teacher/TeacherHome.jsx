import { isTablet, endTablet, staffWindow } from "../../core/tablet.js";
import { saveTeacherLink } from "../../core/auth.jsx";
import { MyTeacherLink } from "./MyTeacherLink.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { HOLIDAYS } from "../../data/holidays.jsx";
import { computeTeacherDayRoster } from "../../domain/teacher.jsx";
import { fmtDateShort, getTodayStr } from "../../domain/time.jsx";
import { useOwnerToeic } from "../toeic/useOwnerToeic.jsx";
import { MAX_W, TAB_BAR_H, UI } from "../../theme/tokens.jsx";
import "../home/home.css";
import "./teacher.css";
import { StudentHeader, StudentTabBar, TabIcon } from "../../ui/StudentChrome.jsx";
import { useTeacherVideoWatch } from "./useTeacherVideoWatch.jsx";
import { useTeacherData } from "./useTeacherData.jsx";
import { useTeacherActions } from "./useTeacherActions.jsx";
import { renderTeacherBrief } from "./TeacherBrief.jsx";
import StaffAlert from "../../rooms/chat/StaffAlert.jsx";
import { TabletLink } from "../../ui/TabletLink.jsx";
import { TeacherHomeTab, TeacherTasks, TeacherSettings } from "./TeacherHomeTab.jsx";
import { renderTeacherCalTab } from "./TeacherCalTab.jsx";
import { renderTeacherStudentsTab } from "./TeacherStudentsTab.jsx";
import { renderTeacherVideosTab } from "./TeacherVideosTab.jsx";
import { renderStaffScheduleModal } from "./StaffScheduleModal.jsx";
import { renderTeacherVocaTab } from "./TeacherVocaTab.jsx";
import { renderTeacherToeicTab } from "./TeacherToeicTab.jsx";
import { NsUpload } from "./NsUpload.jsx";
import { readInitialRoute, replaceRoute } from "../../core/route.jsx";
import { useScreenRoute } from "../../state/useBackNav.jsx";

// 기존 주소는 유지하고, 근무 기록과 토익은 홈·교재의 상세 화면으로 표시한다.
const TEACHER_ROUTE_IDS = ["home", "brief", "ns", "cal", "sched", "voca", "videos", "book", "students", "toeic", "settings", "tasks"];
const navKey = {cal:"home", students:"tasks", videos:"books", toeic:"books"};
const teacherTabs = [
  {key:"home",label:"홈"}, {key:"tasks",label:"투두보기"}, {key:"books",label:"교재"},
  {key:"voca",label:"단어장"}, {key:"settings",label:"설정"}
];
const TEACHER_ROUTE_PARENT = { brief: "home", ns: "home", book: "videos", toeic: "videos", sched: "cal" };
const teacherBaseTab = (id) => (id === "brief" || id === "ns") ? "home" : id === "book" ? "videos" : id === "sched" ? "cal" : id;

export function TeacherHome({ auth }) {
  // [134차수] 처음 열 때 주소에 화면이 있으면 그 화면(새로고침해도 보던 탭 그대로). 세부(어느 책·어느 날)는 브라우저가 기억해 둔 칸 값에서 살린다.
  const [initialRoute] = useState(() => { let st = {}; try { st = window.history.state || {}; } catch (e) {} return { id: readInitialRoute(TEACHER_ROUTE_IDS, "home"), st }; });
  const [tab, setTab] = useState(() => teacherBaseTab(initialRoute.id));
  const [home, setHome] = useState(null);
  const [roster, setRoster] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [dateStr, setDateStr] = useState(getTodayStr());
  const [openBook, setOpenBook] = useState(null);
  const [playing, setPlaying] = useState(null);
  const [busyItem, setBusyItem] = useState("");
  const [vocaTask, setVocaTask] = useState(null);   // 숙제단어 → 마플보카로 보낼 {book, lecs} (그냥 펼쳐 보기)
  // [요약 16차수 원장 확정 C안] 홈의 "3. 오늘 수업"을 누르면 학생 명단이 아니라 요약 화면이 뜬다.
  //   값이 날짜 문자열이면 그 날 요약을 보고 있는 것, ""이면 홈 대시보드.
  const [briefDay, setBriefDay] = useState(() => initialRoute.id === "brief" ? (initialRoute.st.d || getTodayStr()) : "");
  // [127차수] 홈의 "5. 내신 단어 올리기"를 누르면 올리기 화면이 홈 자리에 뜬다(‹ 홈 또는 위 탭으로 돌아감)
  const [nsOpen, setNsOpen] = useState(() => initialRoute.id === "ns");
  const [nsRefresh, setNsRefresh] = useState(0);   // [135차수 s] 머리글 ↻를 누른 횟수 — 내신 단어 올리기 화면의 "최근 올린 것"도 같이 새로 받게
  // [14차수 원장 지시] 학생 "앱 단어"와 같은 숙제 TEST — 범위에서 10개가 자동으로 뽑혀 객관식으로 나온다.
  //   원장 선별본이 있으면 그 단어가, 없으면 그 유닛에서 10개가 나간다(학생과 완전히 같은 규칙).
  const [vocaHwTask, setVocaHwTask] = useState(null);
  // [근무표 수정 15차수 · 원장 전용] 캘린더에서 날짜를 길게 누르면 열리는 근무 고치기 창
  const [schedEdit, setSchedEdit] = useState(() => (initialRoute.id === "sched" && initialRoute.st.sd) ? { date: initialRoute.st.sd, openId: "" } : null);   // { date, openId } — [134차수] 새로고침으로 #sched 면 그 날 창 그대로
  const [schedBusy, setSchedBusy] = useState(false);
  const [schedMsg, setSchedMsg] = useState(null);
  // [10차수] 캘린더 탭 — 보고 있는 달과 고른 날
  const [calYm, setCalYm] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [calSel, setCalSel] = useState(getTodayStr());
  const calendarDay = useRef("");
  // [11차수] 단어장 탭 안 전환 — "내 단어장"(외우기) / "단어 선별"(숙제로 낼 어려운 단어 고르기)
  const [vocaMode, setVocaMode] = useState("study");
  const [stuQ, setStuQ] = useState("");   // [184차수] 학생 탭 이름 검색(원장)
  // [115차수 토익] 토익 — 기록 훅은 늘 부르고(훅 순서 고정), 받아오는 건 토익을 쓸 수 있는 사람일 때만
  // [179차수 원장 결정 11-19] 선생님도 토익을 쓴다(자기계발용, 기록은 사람마다 따로). 서버가 home.toeic 을 내려줄 때만 선생님에게 연다 —
  //   옛 서버(선생님 토익을 403으로 막는 판)에 붙으면 예전처럼 원장만 보인다. 그래서 앱·서버 어느 쪽을 먼저 올려도 깨지지 않는다.
  const [toeicPick, setToeicPick] = useState("");
  const [toeicMode, setToeicMode] = useState("lc");   // [249차수] "lc" LC 5문제(처음 화면) · "p5" 파트5 5문제 · "tests" 회차
  const [isOwnerView, setIsOwnerView] = useState(false);
  const toeic = useOwnerToeic(isOwnerView);

  // [교사] 강의 열람 기록 — 교사 전용 칸(teacher_vwatch3)에만 쌓인다. 학생 시청 통계와는 키부터 다르다.
  //   ※ 지금 재는 것은 "카드를 열어둔 시간"이다(유튜브 재생 상태를 읽지 않음).
  //     학생 화면 쪽 재생 측정기와 값의 뜻이 다르므로, 다음 차수에서 화면에 보일 때 그렇게 적어야 한다.
  const schedPressRef = useRef(null);   // [15차수] 캘린더 길게 누르기 타이머
  const { openVideo } = useTeacherVideoWatch({ setPlaying });
  const { loadAll, refreshing, reloadHome, loadError } = useTeacherData({ setDateStr, setHome, setLoading, setRoster });

  const F = "'Pretendard Variable', -apple-system, sans-serif";
  const canToeic = !!(home && (home.isOwner || home.toeic === true));
  useEffect(() => { setIsOwnerView(canToeic); }, [canToeic]);
  const teacher = home?.teacher || {};
  useEffect(() => {
    if (!staffWindow && !auth.master && auth.tid && auth.tk && String(teacher.id) === auth.tid) saveTeacherLink(auth.tid,auth.tk);
  }, [teacher.id,auth]);
  const today = home?.today || getTodayStr();
  useEffect(() => {
    if(!home || calendarDay.current===today) return;
    calendarDay.current=today;
    const d=new Date(today+"T00:00:00");
    setCalYm({y:d.getFullYear(),m:d.getMonth()});
    setCalSel(today);
  },[today,!!home]);
  const session = home?.stafftodo?.sessions?.[today] || null;
  const areas = Array.isArray(home?.areas) ? home.areas : [];
  const allHol = useMemo(() => ({ ...HOLIDAYS, ...(roster?.holidays || {}) }), [roster, home?.settings]);
  const holidayName = day => {
    const value = allHol[day];
    return !value ? "" : typeof value === "string" ? value : value.name || "휴원";
  };
  const rosterOn = day => computeTeacherDayRoster(roster?.students, roster?.makeups, day, allHol, roster?.holidayVisits);
  const roll = useMemo(
    () => rosterOn(dateStr),
    [roster, dateStr, allHol]
  );
  const isWorkday = !!(home && home.stafftodo && home.stafftodo.sessions && home.stafftodo.sessions[today]);
  const { checkIn, checkinBusy, checkinMsg, toeicStuBusy, toggleToeicStudent, openStudent, saveStaffSchedule, startTeacherHwTest, toggleTodo, vocaPickSrc, vocaSrc } = useTeacherActions({ auth, busyItem, home, reloadHome, schedBusy, session, setBusyItem, setErr, setHome, setSchedBusy, setSchedMsg, setVocaHwTask, teacher, today });

  const card = { width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 10, padding: "13px 14px", marginBottom: 8, borderRadius: 12, border: `1px solid ${UI.line}`, background: "#fff", cursor: "pointer", fontFamily: "inherit" };
  const busyBox = <div style={{ padding: 40, textAlign: "center", color: UI.dim, fontSize: 14 }}>불러오는 중...</div>;
  // [10차수] 홈 카드 — 학생앱 홈과 같은 모양·같은 글자 크기로 맞춘다.
  const cardBox = { background: "#fff", border: `1px solid ${UI.line}`, borderRadius: 14, padding: "13px 14px", cursor: "pointer", textAlign: "left", fontFamily: "inherit", display: "block", width: "100%" };
  const cardMain = { fontSize: 14.5, fontWeight: 800, color: UI.text, marginTop: 6, lineHeight: 1.35 };
  const cardSub = { fontSize: 11.5, color: UI.dim, marginTop: 4, fontWeight: 600 };

  const openCalendar = day => {
    const d = new Date(day + "T00:00:00");
    setCalYm({ y: d.getFullYear(), m: d.getMonth() });
    setCalSel(day);
    setBriefDay("");
    setNsOpen(false);
    setSchedEdit(null);
    setTab("cal");
  };

  // [122차수] 탭별 그리기 함수(screens/…)에 넘겨줄 값 묶음. 그리기 함수는 여기서 필요한 것만 꺼내 쓴다.
  // [134차수] 폰 뒤로가기·#주소 — 지금 화면 이름은 상태에서 계산한다. 뒤로가기가 오면 상태를 그 화면에 맞춘다.
  const screenId = tab === "home" ? (nsOpen ? "ns" : briefDay ? "brief" : "home") : (tab === "videos" && openBook) ? "book" : (tab === "cal" && schedEdit) ? "sched" : tab;
  useEffect(()=>{ if (screenId!=="sched") window.scrollTo(0,0); },[screenId]);
  const routeExtra = screenId === "brief" ? { d: briefDay } : screenId === "book" ? { b: String(openBook.bookId) } : screenId === "sched" ? { sd: schedEdit.date } : {};
  // 새로고침으로 #book 에 열렸을 때: 교재 목록이 온 뒤에 그 책을 다시 편다(없어진 책이면 주소를 강의 탭으로 고쳐 쓴다).
  const bookRestoredRef = useRef(false);
  useEffect(() => {
    if (initialRoute.id !== "book" || bookRestoredRef.current || !areas.length) return;
    bookRestoredRef.current = true;
    const b = areas.flatMap((a) => a.books || []).find((x) => String(x.bookId) === String(initialRoute.st.b));
    if (b && tab === "videos" && !openBook) setOpenBook(b); else if (((window.history.state || {}).pg) === "book") replaceRoute("videos");
  }, [areas]);
  // 토익을 못 쓰는 사람이 #toeic 주소로 들어오면 홈으로(주소를 먼저 고쳐 써야 한 칸이 더 안 쌓인다)
  useEffect(() => { if (home && !canToeic && tab === "toeic") { replaceRoute("home"); setTab("home"); } }, [home, canToeic, tab]);
  useScreenRoute({
    ids: TEACHER_ROUTE_IDS, parent: TEACHER_ROUTE_PARENT, screenId, extra: routeExtra,
    apply: (target, st) => {
      setTab(teacherBaseTab(target));
      setNsOpen(target === "ns");
      setBriefDay(target === "brief" ? (st.d || getTodayStr()) : "");
      if (target === "book") { const b = areas.flatMap((a) => a.books || []).find((x) => String(x.bookId) === String(st.b)); setOpenBook(b || null); if (!b) openVideo(null); }
      else { setOpenBook(null); openVideo(null); }
      setSchedEdit(target === "sched" && st.sd ? { date: st.sd, openId: "" } : null);
    },
  });
  const goTab = key => {
    setBriefDay(""); setNsOpen(false); setSchedEdit(null);
    if (openBook) {setOpenBook(null); openVideo(null);}
    if (key==="tasks") {setDateStr(today); setStuQ("");}
    if (key==="voca" && tab!=="voca") {setVocaMode("study"); setVocaTask(null); setVocaHwTask(null);}
    setTab(key==="books"?"videos":key);
  };
  const tabletLink = isTablet() ? <button type="button" onClick={()=>openCalendar(today)}><TabIcon name="cal"/>출근 기록</button>
    : <TabletLink compact staff id={auth.tid} token={auth.tk}/>;
  const C = { goTab, tabletLink, alertEntry: !staffWindow && <StaffAlert auth={auth}/>, openCalendar, toggleTodo, busyItem, allHol, holidayName, rosterOn, areas, toeicStuBusy, toggleToeicStudent, setStuQ, stuQ, setHome, checkIn, checkinBusy, checkinMsg, canToeic, briefDay, busyBox, calSel, calYm, card, cardBox, cardMain, cardSub, dateStr, home, isWorkday, loading, openBook, openStudent, openVideo, playing, reloadHome, roll, roster, saveStaffSchedule, schedBusy, schedEdit, schedMsg, schedPressRef, session, setBriefDay, setCalSel, setCalYm, setDateStr, setOpenBook, setSchedEdit, setTab, setToeicMode, setToeicPick, setVocaHwTask, setVocaMode, setVocaTask, startTeacherHwTest, teacher, today, toeic, toeicMode, toeicPick, vocaHwTask, vocaMode, vocaPickSrc, vocaSrc, vocaTask, setNsOpen };
  return (
    <div style={{ minHeight: "100vh", background: "#f4f7fb", fontFamily: F, color: UI.text }}>
      <StudentHeader home refreshing={refreshing}
        onRefresh={() => { loadAll({ manual: true }); setNsRefresh(k => k + 1); }}
        staff={{
          name: home?.isOwner ? "원장" : teacher.name ? `${teacher.name} 선생님` : "선생님",
          detail: [home?.isOwner ? "" : teacher.role, fmtDateShort(today)].filter(Boolean).join(" · "),
          action: isTablet() ? <button type="button" className="th-check" onClick={endTablet}>사용 종료</button> : <button type="button" className="th-check" onClick={() => openCalendar(today)}>
            <TabIcon name="cal"/>{home?.checkin || home?.isOwner ? "출근 기록" : "근무 달력"}
          </button>
        }}/>
      <StudentTabBar alwaysShowIcons tabs={teacherTabs} activeKey={navKey[tab] || tab} onPick={goTab}/>

      {/* 본문 아래 여백 = 아래 탭 줄 높이 + 아이폰 홈바 여백 — 맨 아래 내용이 탭 줄에 가리지 않게(학생 화면과 같은 방식) */}
      <div style={{ maxWidth: MAX_W, margin: "0 auto", padding: 16, paddingTop: screenId === "home" && !loading ? 0 : 16, paddingBottom: `calc(${40 + TAB_BAR_H}px + env(safe-area-inset-bottom))` }}>
        {loadError && <div role="alert" className="th-closed" style={{padding:"14px 0"}}>
          {loadError} {roster ? "이전 일정이 표시됩니다." : ""} 위의 새로고침을 눌러 주세요.
        </div>}
        {err && <div style={{ marginBottom: 12, padding: "9px 12px", borderRadius: 10, background: "#fff7ed", border: "1px solid #fed7aa", color: "#c2410c", fontSize: 12, fontWeight: 700 }}>⚠️ {err}</div>}

        {(!loadError || roster) && <>
        {/* ── 홈 (대시보드) ── */}
        {/* ── [오늘 수업 요약 16차수 · 원장 확정 C안] 홈의 3번 카드에서 들어온다 ──
            위: 오늘 챙길 것(오늘 메모 → 📌 고정 → 시험 → 보강) · 아래: 오는 순서(같은 시간끼리)
            사람 수(명)는 원장 지시대로 어디에도 안 띄운다. 이름을 누르면 그 학생 화면이 새 창으로 열린다. */}
        {tab === "home" && !loading && briefDay && !nsOpen && renderTeacherBrief(C)}

        {tab === "home" && !briefDay && !nsOpen && (loading ? busyBox : <TeacherHomeTab C={C}/>)}
        {tab === "tasks" && (loading ? busyBox : <TeacherTasks C={C} studentList={renderTeacherStudentsTab(C)}/>)}
        {tab === "settings" && (loading ? busyBox : <TeacherSettings C={C}>
          {!isTablet() && !auth.master && <MyTeacherLink auth={auth} teacher={teacher}/>}
        </TeacherSettings>)}

        {/* ── [127차수] 내신 단어 올리기 — 홈의 5번 칸에서 들어온다 ── */}
        {tab === "home" && nsOpen && <NsUpload onBack={() => setNsOpen(false)} refreshKey={nsRefresh} />}

        {/* ── 캘린더 (내 근무 달력) ── */}
        {tab === "cal" && (loading ? busyBox : <>
          <button className="th-back" onClick={()=>goTab("home")}>‹ 홈</button>
          {renderTeacherCalTab(C)}
        </>)}

        {/* ── 그날 수업하는 학생 ── */}
        {tab === "students" && (loading ? busyBox : (
          renderTeacherStudentsTab(C)
        ))}

        {/* ── 강의 (커리큘럼 전체) ── */}
        {tab === "videos" && (renderTeacherVideosTab(C))}

        {/* ── [근무표 수정 14차수 · 원장 전용] 캘린더에서 고른 날의 근무를 고친다 ──
            원장만 열 수 있다. 선생님 화면에서는 길게 눌러도 아무 일이 없다(원장 지시).
            날짜를 길게 누르거나(폰) 우클릭하면(PC) 이 창이 뜬다. */}
        {home?.isOwner && schedEdit && (
          renderStaffScheduleModal(C)
        )}

        {/* ── 단어장 (본인 진도) + 단어 선별 ── */}
        {tab === "voca" && (loading ? busyBox :
          renderTeacherVocaTab(C)
        )}

        {/* ── [115차수] 토익 — [179차수] 원장 + 서버가 열어 준 선생님 ── */}
        {tab === "toeic" && canToeic && (
          <><button className="th-back" onClick={()=>goTab("books")}>‹ 교재 목록</button>
          {renderTeacherToeicTab(C)}</>
        )}
        </>}
      </div>
    </div>
  );
}
