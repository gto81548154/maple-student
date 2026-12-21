import { useRef, useState } from "react";
import { IS_STAFF_VIEW, IS_TEACHER_MODE } from "../../core/auth.jsx";
import { VOCA_TAB_ENABLED } from "../../core/config.jsx";
import { attTag, fmtAttDayParen } from "../../domain/attendance.jsx";
import { fmtPhonicsDueShort, pendingPhonicsTasks, phonicsRemaining } from "../../domain/phonics.jsx";
import { fmtDateKR, fmtTime, isToday } from "../../domain/time.jsx";
import { stripBox } from "../../domain/todo.jsx";
import { TASK_VIDEO_DONE_PCT, watchPctOf } from "../../domain/videoMatch.jsx";
import { VOCA_UNIT_WORDS, fmtLecRange, studentShelf, vocaFullLabel, vocaShortLabel } from "../../domain/voca.jsx";
import { UI, TAP } from "../../theme/tokens.jsx";
import { StudentMonthCalendar } from "../calendar/StudentMonthCalendar.jsx";
import { WordSearch } from "./WordSearch.jsx";
import { DusikWelcome } from "./DusikWelcome.jsx";

import { flushSync } from "react-dom";
import { HomeDialog, HomeMother, HomePractice } from "./HomeReview.jsx";
import { planHome, practiceList, reviewBooks } from "./homePlan.mjs";
import "./home.css";

const paths = {
  search:"M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5",
  calendar:"M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v5m10-5v5M3 11h18M8 15h2m4 0h2",
  arrow:"m9 6 6 6-6 6", chart:"M4 20h16M6 16v-4m6 4V5m6 11V9",
};
function Icon({name="arrow"}) {
  return <svg aria-hidden="true" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function studyText(item) {
  const [head,...detail] = String(item.text || "").split(/\s*(?:->|→)\s*/);
  return {title:stripBox(head || item.text || "") || "숙제 확인", detail:detail.join(" → ")};
}

function Row({title, detail, stamp, progress, onClick, ...rest}) {
  return <button type="button" className="mh-row" onClick={onClick} {...rest}>
    <span><b>{title}</b>{detail && <small>{detail}</small>}
      {progress!=null && <progress aria-label="시청 진도" value={progress} max={100}/>}
    </span>
    {stamp && <span className="mh-stamp">{stamp}</span>}<Icon/>
  </button>;
}

function videoTasks(picker, watchBySid) {
  const tasks = picker.tasks || [];
  const videos = tasks.length ? tasks : picker.main?.kind==="task" ? [picker.main.video] : [];
  return videos.map((video,i)=>{
    const pct=watchPctOf(watchBySid[video.id]);
    return {video, n:i+1, pct:Math.floor(pct), complete:pct>=TASK_VIDEO_DONE_PCT};
  });
}

export function renderHomeTab(C) {
  return <StudentHome key={C.studentId} C={C}/>;
}

function StudentHome({C}) {
  const { studentId, student, goTab, activeDate, allDates, todayStrForTab, stepGroups, isFailed, isCheckedView,
    getFailReason, picker, studentVideos, watchBySid, hasVocabWrong, wrongCount, vocabWarn, taskVoca, vocaHwDue, vocaHwRec,
    vocaPassLabel, phonicsTasks, drawer, pinnedMessages, unansweredSurveys, attNoticeAll, calSub,
    makeups, customHolidays, exams, attLog, attStatus } = C;
  const [search, showSearch] = useState(false);
  const [panel, open] = useState(null);
  const searchBox = useRef(null), calendar = useRef(null);
  const close = () => open(null);
  const today = isToday(activeDate);
  const dateKind = today ? "오늘" : activeDate < todayStrForTab ? "지난" : "다음";
  const paper = stepGroups.find(s=>s.key==="step1")?.items || [];
  const videos = studentVideos.length ? videoTasks(picker,watchBySid) : [];
  const phonics = IS_STAFF_VIEW ? [] : pendingPhonicsTasks(phonicsTasks,todayStrForTab);
  const {tasks, done, pending, countable} = planHome({
    paper, checked:isCheckedView, failed:isFailed, vocab:vocaHwDue, vocaSource:C.vocaSource, videos, phonics, today, review:hasVocabWrong
  });
  const registered = paper.length || (VOCA_TAB_ENABLED && taskVoca) || videos.length;
  const books = IS_STAFF_VIEW ? [] : reviewBooks(student,drawer);
  const range = taskVoca ? (taskVoca.ns ? `내신 단어 ${fmtLecRange(taskVoca.lessons)}과` :
    `${vocaShortLabel(taskVoca.book)} ${VOCA_UNIT_WORDS[taskVoca.book] || "DAY"} ${fmtLecRange(taskVoca.lecs)}`) : "";
  const openVoca = () => goTab("voca",{openLast:true});
  const openVideo = video => goTab("videos",{videoBook:null, ...(video?{playVideo:video}:{})});
  const openTest = () => {close();goTab("vocabWrong");};
  const openPractice = () => open({kind:"practice",words:practiceList(C.vocabWrongWords)});
  const toggleSearch = () => {
    // 저장 단어 시험은 검색 단추로 갑자기 닫지 않는다.
    if(search && searchBox.current.querySelector(".sw-panel")){
      searchBox.current.scrollIntoView({block:"start"});return;
    }
    flushSync(()=>showSearch(!search));
    if(!search) searchBox.current.querySelector("input")?.focus({preventScroll:true});
  };
  function jumpToCalendar(){
    const top=calendar.current.getBoundingClientRect().top+window.scrollY;
    const header=document.querySelector("[data-student-header]")?.offsetHeight || 0;
    window.scrollTo({top:Math.max(0,top-header-8),behavior:"auto"});
    calendar.current.focus({preventScroll:true});
  }
  const due = vocabWarn.overdue>0 ?
    <><strong>기한 지남{vocabWarn.overdue<wrongCount?" "+vocabWarn.overdue+"개":""}</strong> · {vocabWarn.multipleDeadlines ? "첫 마감 "+vocabWarn.overdueSundayLabel : vocabWarn.overdueSundayLabel+"까지"}</> :
    vocabWarn.dueThisWeek>0 ? `이번 주 ${vocabWarn.dueThisWeek}개 · ${vocabWarn.sundayLabel}까지 (${vocabWarn.ddayLabel})` : "틀린 단어 복습";
  const wrongRow = <div className="mh-lead mh-task-card">
    <div><b>오답 단어 {wrongCount}개</b><small>{due}</small></div>
    <button type="button" aria-label={`오답 단어 ${wrongCount}개 연습하기`} className="mh-primary" onClick={openPractice}>연습하기</button>
  </div>;
  const videoRow = ({video,n,pct,complete}) => <Row key={video.id} data-task-video={n}
    title={complete?"숙제 강의 다시 보기":pct?"숙제 강의 이어 보기":"숙제 강의 보기"}
    detail={video.title || video.subject || "강의"} progress={pct} stamp={complete?"다 봄":pct+"%"} onClick={()=>openVideo(video)}/>;
  const phonicsRow = task => <Row key={task.id} data-testid="home-phonics" title={phonics.length>1 ? "파닉스 녹음 · "+task.title : "파닉스 녹음하기"}
    detail={`${phonicsRemaining(task)}개 남음`+(task.due?` · ${fmtPhonicsDueShort(task.due)}`:"")}
    stamp={task.due && todayStrForTab>task.due?"마감 지남":""} onClick={()=>goTab("phonics",{phonicsTask:task.id})}/>;
  const toTasks = () => goTab("tasks");
  function taskRow({kind,item,retry}) {
    switch(kind){
      case "review": return wrongRow;
      case "video": return videoRow(item);
      case "phonics": return phonicsRow(item);
      case "vocab": return <button type="button" className="mh-task-card mh-voca-task" onClick={openVoca}>
        <span>
          <b>{retry?"단어 TEST 다시 하기":today?"오늘 단어 TEST":"단어 숙제 TEST"}</b>
          <small>{[range,retry && getFailReason?.(item)].filter(Boolean).join(" · ")}</small>
          {retry && <span className="mh-stamp">재시</span>}
        </span>
        <span className="mh-primary">숙제하기</span>
      </button>;
      case "redo": {
        const {title,detail}=studyText(item);
        return <Row title={title+" 다시 하기"} detail={[detail,getFailReason?.(item)].filter(Boolean).join(" · ")}
          stamp="재시" onClick={toTasks}/>;
      }
      default: return <Row {...studyText(item)} stamp="검사 전" onClick={toTasks}/>;
    }
  }

  return <div className="mh-home">
    <div className="mh-quick">
      <button type="button" aria-expanded={search} aria-controls="mh-word-search" onClick={toggleSearch}>
        <Icon name="search"/>{search?"단어 검색 중":"단어 찾기"}
      </button>
      {C.tabletLink}
      <button type="button" onClick={jumpToCalendar}><Icon name="calendar"/>수업 달력</button>
    </div>
    <div id="mh-word-search" ref={searchBox} hidden={!search}>
      {search && <WordSearch {...{drawer,student,studentId,goTab,studentVideos}}
        examRanges={C.examRanges} examDdays={C.examDdays} progressTree={C.progressTree}/>}
    </div>
    <div className="mh-date">
      <span>{fmtDateKR(allDates.length?activeDate:todayStrForTab)}{!today && " · "+dateKind+" 숙제"}</span>
      <button type="button" onClick={toTasks}>숙제 전체<Icon/></button>
    </div>
    <div className="mh-title">
      <h2>{tasks.length ? <>{today?"오늘":"이날"} 할 일 <em>{tasks.length}개</em></> :
        registered ? (today?"오늘":"이날")+" 할 일을 마쳤어요" : "등록된 할 일이 없어요"}</h2>
      {pending>0 && <button type="button" onClick={()=>open({kind:"pending"})}>검사 전 {pending}개 포함<Icon/></button>}
    </div>
    {tasks.length>0 && <ol className="mh-flow" data-testid="home-plan">
      {tasks.map((task,i)=><li key={task.kind+":"+i} data-kind={task.kind}>
        <span className="mh-step" aria-hidden="true">{i+1}</span>{taskRow(task)}
      </li>)}
    </ol>}
    {done.length>0 && <details className="mh-completed" key={activeDate}>
      <summary>검사 완료 {done.length}/{countable}개</summary>
      {done.map((item,i)=><Row key={item.key||i} {...studyText(item)} onClick={toTasks}/>)}
    </details>}
    {!today && (hasVocabWrong || phonics.length>0) && <>
      <h3>오늘 따로 할 공부</h3>{hasVocabWrong && wrongRow}{phonics.map(phonicsRow)}
    </>}
    {books.length>0 && <>
      <h3>더 공부하고 싶다면<small>선택 학습</small></h3>
      <button type="button" className="mh-mother" onClick={()=>open({kind:"mother"})}>
        <span><Icon name="chart"/></span><span><b>마더텅 틀린 문제 다시 보기</b>
          <small>최근 3개 회차 · 다시 풀 번호 확인</small></span><Icon/>
      </button>
    </>}
    <div ref={calendar} tabIndex={-1} className="mh-cal">
      <HomeNextClassCard attNoticeAll={attNoticeAll} calSub={calSub} cardStyle={{background:UI.card,borderRadius:22,overflow:"hidden"}}
        titleColor="#5B3FB8" {...{student,makeups,customHolidays,exams,attLog,attStatus}}/>
    </div>
    <HomeNews C={C}/>
    <div className="mh-links">
      {hasVocabWrong && <Row title="월별 오답 TEST" detail={`복습할 단어 ${wrongCount}개`} onClick={openTest}/>}
      {VOCA_TAB_ENABLED && <Row title={vocaHwDue?"단어 숙제 TEST":"단어 공부"} onClick={openVoca}
        detail={vocaHwDue ? range+" · 아직 안 봄" : vocaHwRec && !IS_TEACHER_MODE ? vocaPassLabel+" ✓ · "+lastVoca(C) :
          taskVoca && IS_STAFF_VIEW ? range+" · 확인은 원장앱에서" : lastVoca(C)}/>}
      {videos.filter(v=>v.complete).map(videoRow)}
      {studentVideos.length ? <Row title={picker.main?.kind==="resume"?"보던 강의":"강의 목록"}
        detail={picker.main?.kind==="resume"?picker.main.video.title:`강의 ${studentVideos.length}개`}
        onClick={()=>openVideo(picker.main?.kind==="resume"?picker.main.video:null)}/> : <p>등록된 강의가 없어요.</p>}
    </div>
    {!IS_STAFF_VIEW && <DusikWelcome studentId={studentId} noticeCount={pinnedMessages.length}
      unansweredCount={unansweredSurveys.length} onOpen={goTab}/>}
    <button type="button" className="mh-top" onClick={()=>window.scrollTo(0,0)}>↑ 할 일로 돌아가기</button>
    {panel && <HomeDialog close={close} title={panel.kind==="pending"?"검사 전 숙제":panel.kind==="practice"?"오답 단어 연습":"마더텅 틀린 문제 다시 보기"}>
      {panel.kind==="practice" && <HomePractice words={panel.words} openTest={openTest}/>}
      {panel.kind==="mother" && <HomeMother studentId={studentId} books={books}/>}
      {panel.kind==="pending" && <>
        <p>검사 전 숙제도 할 일에 포함돼요. 이미 끝냈다면 수업에 책을 가져오세요.</p>
        {tasks.filter(t=>t.kind==="paper").map(({item},i)=><Row key={i} {...studyText(item)} onClick={toTasks}/>)}
        <button className="mh-primary" onClick={toTasks}>숙제 전체 보기</button>
      </>}
    </HomeDialog>}
  </div>;
}

function lastVoca(C){
  const ids=studentShelf(C).ids;
  let last="";
  try { last=localStorage.getItem("maplevoca_lastbook_s"+C.studentId)||localStorage.getItem("maplevoca_lastbook")||""; } catch {}
  const id=ids.includes(last)||last==="toeic_hk"?last:ids[0];
  return (id && vocaFullLabel(id)) || "내 단어장";
}

function HomeNews({C}){
  const { nearestExam, pinnedMessages, unansweredSurveys, activeSurveys, pointsPeek, progressTree, goTab }=C;
  const news=[
    ["examInfo","시험 정보",nearestExam?nearestExam.name+" "+nearestExam.ddayLabel:"다가오는 시험 없음"],
    ["notices","공지·설문"+(pinnedMessages.length?" "+pinnedMessages.length+"개":""),
      unansweredSurveys.length?"응답할 설문 "+unansweredSurveys.length+"개":activeSurveys.length?"설문 "+activeSurveys.length+"개 응답 완료":pinnedMessages.length?"공지 보기":"새 공지가 없어요"],
    ...(pointsPeek?.on?[["points","마플 포인트",Math.round(pointsPeek.balance||0).toLocaleString("ko-KR")+"P"]]:[]),
    ...(progressTree?.lanes?.length?[["progress","마플 로드맵","교재별 진행 상황"]]:[]),
  ];
  return <><h3>학원 소식</h3><div className="mh-links">
    {news.map(([key,title,detail])=><Row key={key} title={title} detail={detail} onClick={()=>goTab(key)}/>)}
  </div></>;
}

// ─── [141차수] 홈 ⑤ 카드 [다음 수업 안내] ───
//   윗줄 글(오늘 n시까지 등원입니다 / 다음 수업 · …)은 전과 같고, 그 아래에 수업 일정 화면과 같은 한 달 달력(StudentMonthCalendar)을 넣었다.
//   "수업 일정 ›" 글자는 뺐다(달력이 바로 보이므로). 날짜를 누르면 그 날 정보가 카드 안 아래에 뜬다.
//   [접기 ▲ / 펼치기 ▼]: 접으면 오늘이 든 주 + 다음 주(2주)만, 펼치면 한 달 전부. 처음은 펼침. 폰에 기억(localStorage "home_cal_fold" = "1"이면 접힘).
const HOME_CAL_FOLD_KEY = "home_cal_fold";
function HomeNextClassCard({ attNoticeAll, calSub, cardStyle, titleColor, student, makeups, customHolidays, exams, attLog, attStatus }) {
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem(HOME_CAL_FOLD_KEY) === "1"; } catch (e) { return false; } });
  const toggleFold = () => setFolded((f) => { const next = !f; try { localStorage.setItem(HOME_CAL_FOLD_KEY, next ? "1" : "0"); } catch (e) {} return next; });
  return (
    <div style={{ ...cardStyle, padding: "16px 18px 0" }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: titleColor }}>다음 수업 안내</div>
        <div style={{ fontSize: 16, fontWeight: 800, color: UI.text, marginTop: 3, lineHeight: 1.35, wordBreak: "keep-all" }}>
          {attNoticeAll.today
            ? `오늘 ${fmtTime(attNoticeAll.today.time)}까지 등원입니다${attTag(attNoticeAll.today)}`
            : attNoticeAll.next
              ? `다음 수업은 ${fmtAttDayParen(attNoticeAll.next.dateObj)} ${fmtTime(attNoticeAll.next.time)}입니다${attTag(attNoticeAll.next)}`
              : calSub}
        </div>
        {attNoticeAll.today && attNoticeAll.next && (
          <div style={{ fontSize: 12.5, fontWeight: 600, color: UI.sub, marginTop: 2 }}>
            다음 수업 · {fmtAttDayParen(attNoticeAll.next.dateObj)} {fmtTime(attNoticeAll.next.time)}{attTag(attNoticeAll.next)}
          </div>
        )}
      </div>
      <div data-testid="home-month-calendar" data-folded={folded ? "1" : "0"} style={{ marginTop: 14 }}>
        <StudentMonthCalendar student={student} makeups={makeups} customHolidays={customHolidays} exams={exams} attLog={attLog} attStatus={attStatus} frame="plain" folded={folded} />
      </div>
      <button type="button" onClick={toggleFold} aria-expanded={!folded} data-testid="home-cal-fold"
        style={{ display: "block", width: "calc(100% + 36px)", margin: "12px -18px 0", minHeight: TAP, border: "none", borderTop: `1px solid ${UI.bg}`, background: "transparent", color: UI.sub, fontSize: 13.5, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>
        {folded ? "펼치기 ▼" : "접기 ▲"}
      </button>
    </div>
  );
}
