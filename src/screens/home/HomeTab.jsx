import { useRef, useState } from "react";
import { IS_STAFF_VIEW, IS_TEACHER_MODE } from "../../core/auth.jsx";
import { surveyPreview } from "../../state/computeHomePopup.jsx";
import { TAP } from "../../theme/tokens.jsx";
import { VOCA_TAB_ENABLED } from "../../core/config.jsx";
import { attTag, fmtAttDayParen } from "../../domain/attendance.jsx";
import { fmtPhonicsDueShort, pendingPhonicsTasks, phonicsRemaining } from "../../domain/phonics.jsx";
import { fmtDateKR, isToday } from "../../domain/time.jsx";
import { stripBox } from "../../domain/todo.jsx";
import { TASK_VIDEO_DONE_PCT, watchPctOf } from "../../domain/videoMatch.jsx";
import { VOCA_UNIT_WORDS, fmtLecRange, studentShelf, vocaFullLabel, vocaShortLabel } from "../../domain/voca.jsx";
import { StudentMonthCalendar } from "../calendar/StudentMonthCalendar.jsx";
import { WordSearch } from "./WordSearch.jsx";
import { DusikWelcome } from "./DusikWelcome.jsx";

import { flushSync } from "react-dom";
import { HomeDialog, HomeMother, HomePractice } from "./HomeReview.jsx";
import { planHome, practiceList, reviewBooks } from "./homePlan.mjs";
import "./home.css";

const paths = {
  list:"M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zm-1 11 3 3 5-6",
  clock:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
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

function SurveyStrip({surveys, goTab}) {
  if (!surveys.length) return null;
  const deadline = surveys.map(s => s.endDate).filter(Boolean).sort()[0];
  return <button type="button" className="mh-survey" style={{minHeight:TAP}} onClick={()=>goTab("notices")}>
    <span>
      <b>설문 {surveys.length}개{deadline && " · "+deadline.slice(5,10).replace("-","/")+"까지"}</b>
      <small>{surveyPreview(surveys[0])}</small>
    </span>
    <span>응답하기</span>
  </button>;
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
  const {tasks} = planHome({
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
  const wordLabel=vocabWarn.hasClassroom?"복습 단어":"오답 단어";
  const due = vocabWarn.overdue>0 ?
    <><strong>기한 지남{vocabWarn.overdue<wrongCount?" "+vocabWarn.overdue+"개":""}</strong> · {vocabWarn.multipleDeadlines ? "첫 마감 "+vocabWarn.overdueSundayLabel : vocabWarn.overdueSundayLabel+"까지"}</> :
    vocabWarn.dueThisWeek>0 ? `이번 주 ${vocabWarn.dueThisWeek}개 · ${vocabWarn.sundayLabel}까지 (${vocabWarn.ddayLabel})` : vocabWarn.hasClassroom?"수업 중 체크한 단어 포함":"틀린 단어 복습";
  const wrongRow = <div className="mh-lead mh-task-card">
    <div><b>{wordLabel} {wrongCount}개</b><small>{due}</small></div>
    <button type="button" aria-label={`${wordLabel} ${wrongCount}개 연습하기`} className="mh-primary" onClick={openPractice}>연습하기</button>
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
      default: return <Row {...studyText(item)} onClick={toTasks}/>;
    }
  }

  return <div className="mh-home">
    <div className="mh-quick" role="group" aria-label="바로가기">
      {books.length>0 && <button type="button" className="mh-review" aria-label="마더텅 틀린 문제 다시 보기" onClick={()=>open({kind:"mother"})}>
        <Icon name="chart"/>마더텅 오답
      </button>}
      <button type="button" aria-expanded={search} aria-controls="mh-word-search" onClick={toggleSearch}>
        <Icon name="search"/>{search?"단어 검색 중":"단어 찾기"}
      </button>
      {C.tabletLink}
    </div>
    <div id="mh-word-search" ref={searchBox} hidden={!search}>
      {search && <WordSearch {...{drawer,student,studentId,goTab,studentVideos}}
        examRanges={C.examRanges} examDdays={C.examDdays} progressTree={C.progressTree}/>}
    </div>
    <SurveyStrip surveys={unansweredSurveys} goTab={goTab}/>
    <div className="mh-date">
      <span>{fmtDateKR(allDates.length?activeDate:todayStrForTab)}{!today && " · "+dateKind+" 숙제"}</span>
      <button type="button" className="mh-calendar-jump" onClick={jumpToCalendar}><span><Icon name="calendar"/>수업 달력</span></button>
    </div>
    <div className="mh-title">
      <h2>{tasks.length ? <>{today?"오늘":"이날"} 할 일 <em>{tasks.length}개</em></> :
        registered ? (today?"오늘":"이날")+" 할 일을 마쳤어요" : "등록된 할 일이 없어요"}</h2>
    </div>
    {tasks.length>0 && <ol className="mh-flow" data-testid="home-plan">
      {tasks.map((task,i)=><li key={task.kind+":"+i} data-kind={task.kind}>
        <span className="mh-step" aria-hidden="true">{i+1}</span>{taskRow(task)}
      </li>)}
    </ol>}
    <button type="button" className="mh-todo" onClick={toTasks}>
      <Icon name="list"/>{allDates.length ? (today?"오늘의 ":fmtDateKR(activeDate)+" "):""}투두리스트 보기<Icon/>
    </button>
    {!today && (hasVocabWrong || phonics.length>0) && <>
      <h3>오늘 따로 할 공부</h3>{hasVocabWrong && wrongRow}{phonics.map(phonicsRow)}
    </>}
    <div ref={calendar} tabIndex={-1} className="mh-cal">
      <HomeNextClassCard {...{attNoticeAll,calSub,student,makeups,customHolidays,exams,attLog,attStatus}}/>
    </div>
    <HomeNews C={C}/>
    <div className="mh-links">
      {hasVocabWrong && <Row title="월별 오답 TEST" detail={`복습할 단어 ${wrongCount}개`} onClick={openTest}/>}
      {VOCA_TAB_ENABLED && <Row title={vocaHwDue?"단어 숙제 TEST":"단어 공부"} onClick={openVoca}
        detail={vocaHwDue ? range+" · 아직 안 봄" : vocaHwRec && !IS_TEACHER_MODE ? vocaPassLabel+" ✓ · "+lastVoca(C) :
          taskVoca && IS_STAFF_VIEW ? range+" · 확인은 원장앱에서" : lastVoca(C)}/>}
      {videos.filter(v=>v.complete).map(videoRow)}
      {studentVideos.length>0 && <Row title={picker.main?.kind==="resume"?"보던 강의":"강의 목록"}
        detail={picker.main?.kind==="resume"?picker.main.video.title:`강의 ${studentVideos.length}개`}
        onClick={()=>openVideo(picker.main?.kind==="resume"?picker.main.video:null)}/>}
    </div>
    {!IS_STAFF_VIEW && <DusikWelcome studentName={student.name} noticeCount={pinnedMessages.length}
      unansweredCount={unansweredSurveys.length} onOpen={goTab}/>}
    <button type="button" className="mh-top" onClick={()=>window.scrollTo(0,0)}>↑ 할 일로 돌아가기</button>
    {panel && <HomeDialog close={close} title={panel.kind==="practice"?wordLabel+" 연습":"마더텅 틀린 문제 다시 보기"}>
      {panel.kind==="practice" && <HomePractice label={wordLabel} words={panel.words} openTest={openTest}/>}
      {panel.kind==="mother" && <HomeMother studentId={studentId} books={books}/>}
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

// ④ 시간표는 원장앱 수업 변경과 같이 1~9시를 오후로 표시한다. 단어 마감 판정은 바꾸지 않는다.
function arrivalTime(value){
  const m=String(value || "").trim().match(/^(\d{1,2}):(\d{1,2})(?::\d{2})?$/);
  if(!m || +m[1]>23 || +m[2]>59) return String(value || "").trim();
  const h=Number(m[1]);
  const hour=h>=1 && h<=9 ? h+12 : h;
  return (hour<12?"오전 ":"오후 ")+(hour%12||12)+":"+m[2].padStart(2,"0");
}

function HomeNextClassCard({ attNoticeAll, calSub, student, makeups, customHolidays, exams, attLog, attStatus }) {
  const {today, next}=attNoticeAll;
  const [expanded,setExpanded]=useState(false);
  const nextText=next && [fmtAttDayParen(next.dateObj),arrivalTime(next.time)].filter(Boolean).join(" ")+attTag(next);
  const time=today && arrivalTime(today.time);
  return <div className="mh-schedule">
    <div className="mh-arrival">
      <strong><Icon name="clock"/><span>{today ? "오늘 "+(time?time+"까지 ":"")+"등원"+attTag(today)
        : next ? "다음 수업 "+nextText : calSub}</span></strong>
      {today && next && <button type="button" aria-expanded={expanded} aria-controls="mh-following"
        onClick={()=>setExpanded(v=>!v)}>다음 수업<Icon/></button>}
    </div>
    {today && next && <p id="mh-following" hidden={!expanded}>{nextText}</p>}
    <div data-testid="home-month-calendar" data-folded="0">
      <StudentMonthCalendar student={student} makeups={makeups} customHolidays={customHolidays}
        exams={exams} attLog={attLog} attStatus={attStatus} frame="plain" folded={false}/>
    </div>
  </div>;
}
