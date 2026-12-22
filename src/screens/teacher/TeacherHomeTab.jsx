import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { teacherWorkOn } from "../../domain/teacher.jsx";
import { fmtDateKR, fmtDateShort, fmtTime, shiftYmd } from "../../domain/time.jsx";
import { fmtLecRange } from "../../domain/voca.jsx";
import { TabIcon } from "../../ui/StudentChrome.jsx";
import { WordSearch } from "../home/WordSearch.jsx";
import { renderCheckinBox } from "./TeacherCheckin.jsx";
import { renderTeacherCalTab } from "./TeacherCalTab.jsx";
import { staffItems, teacherWordTask } from "./teacherPlan.mjs";

function Arrow() {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none"><path d="m9 5 7 7-7 7"/></svg>;
}

function startWords(C, mode, task=null) {
  C.setVocaTask(task);
  C.setVocaHwTask(null);
  C.setVocaMode(mode);
  C.setTab("voca");
}

function QuickActions({C}) {
  const [search, setSearch] = useState(false);
  const box = useRef(null);
  function toggleSearch() {
    flushSync(() => setSearch(!search));
    if (!search) box.current.querySelector("input")?.focus({preventScroll:true});
  }
  return <>
    <div className="mh-quick" role="group" aria-label="바로가기">
      <button type="button" className="mh-review" onClick={()=>startWords(C,"pick")}><TabIcon name="books"/>단어 선별</button>
      <button type="button" onClick={toggleSearch} aria-expanded={search} aria-controls="th-search">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>
        </svg>단어 검색
      </button>
      {C.tabletLink}
    </div>
    <div id="th-search" ref={box} hidden={!search}>
      {search && <WordSearch studentId={"staff:"+C.teacher.id} student={{}} studentVideos={[]}
        goTab={(_,options)=>startWords(C,"study",options.vocaTask)}/>}
    </div>
  </>;
}

function WordHomework({C, task}) {
  const hw=C.home.hw;
  const {pick,range,done,total,saved,left}=task;
  const open=()=>{
    if(pick) startWords(C,"pick");
    else { startWords(C,"study"); C.startTeacherHwTest(); }
  };
  const status=done ? (hw.done?.late?"늦게 완료":"완료") : pick ? left+"개 남음" : "시험 전";
  return <button type="button" className={done?"mh-row":"mh-task-card mh-voca-task"} onClick={open}>
    <span>
      <b>{pick?"단어 선별 "+total+"개":"단어 숙제 TEST"}</b>
      <small>{hw.title} · {hw.unit} {fmtLecRange(range)}{hw.atEnd && " · 마지막 범위"}</small>
      <small>{pick && saved>0 && saved+"개 선별 · "}{status}</small>
    </span>
    <span className={done?"th-toggle":"mh-primary"}>{done?"다시 보기":pick?"선별하기":"시험 보기"}</span>
  </button>;
}

function TodoFlow({C}) {
  const {session,isWorkday,toggleTodo,busyItem}=C;
  const task=teacherWordTask(C.home?.hw);
  const todos=staffItems(session);
  if(task) todos.unshift({word:task,done:task.done});
  const rest=todos.filter(x=>!x.done), done=todos.filter(x=>x.done);
  return <>
    <div className="mh-title">
      <h2 aria-live="polite">{todos.length&&!rest.length ? "오늘 할 일을 마쳤어요" : <>오늘 할 일 {rest.length>0&&<em>{rest.length}개</em>}</>}</h2>
      {todos.length>0 && <small>{done.length} / {todos.length} 완료</small>}
    </div>
    {!todos.length ? <div className="mh-links"><p>{isWorkday ? "아직 등록된 할 일이 없습니다." : "오늘은 등록된 할 일이 없습니다."}</p></div> :
      <ol className="mh-flow">{[...rest,...done].map((it,i) =>
        <li key={it.word?"words":it.sec+":"+it.id} data-done={!!it.done}>
          <span className="mh-step" aria-hidden="true">{it.done?"✓":i+1}</span>
          {it.word ? <WordHomework C={C} task={it.word}/> :
          <button type="button" className={!i&&!it.done ? "mh-task-card" : "mh-row"}
            aria-pressed={!!it.done} disabled={!!busyItem} onClick={()=>toggleTodo(it.sec,it)}>
            <span><b>{it.text}</b><small>{it.sec==="always"?"매일":"오늘"} · {it.done?"완료":"할 일"}</small></span>
            <span className="th-toggle">{busyItem===it.id?"저장 중":it.done?"되돌리기":"완료"}</span>
          </button>}
        </li>)}</ol>}
  </>;
}

export function TeacherTasks({C,studentList}) {
  const sessions=C.home?.stafftodo?.sessions || {};
  const past=Object.keys(sessions).filter(d=>d<C.today).sort().reverse()
    .map(d=>({date:d,items:staffItems(sessions[d])})).filter(x=>x.items.length);
  return <main className="mh-home th-home">
    <div className="th-day">{fmtDateKR(C.today)}</div>
    <TodoFlow C={C}/>
    <h3>학생 찾기</h3>
    {studentList}
    {past.length>0 && <><h3>지난 할 일</h3><div className="mh-links">
      {past.map(({date,items})=><details key={date} className="th-history">
        <summary>{fmtDateKR(date)} · {items.filter(x=>x.done).length}/{items.length} 완료</summary>
        {items.map(it=><p key={it.sec+":"+it.id}>{it.done?"완료":"미완료"} · {it.text}</p>)}
      </details>)}
    </div></>}
  </main>;
}

export function TeacherSettings({C,children}) {
  return <main className="mh-home th-home">
    <div className="mh-title"><h2>설정</h2></div>
    <div className="mh-links">
      <button className="mh-row" onClick={()=>C.openCalendar(C.today)}><b>근무 달력 · 출근 기록</b><Arrow/></button>
      <button className="mh-row" onClick={()=>C.goTab("tasks")}><b>학생 찾기</b><Arrow/></button>
    </div>
    {(C.alertEntry || children) && <><h3>내 계정</h3>{C.alertEntry}{children}</>}
  </main>;
}

export function TeacherHomeTab({C}) {
  const calendar=useRef(null);
  const {holidayName,setBriefDay,setDateStr,setTab,teacher,today}=C;
  const workOn=ds=>{
    const w=teacherWorkOn(teacher,ds);
    return holidayName(ds) && w?.kind!=="추가" ? null : w;
  };
  const work=workOn(today), closed=holidayName(today);
  let next=null;
  for(let i=1;i<=30&&!next;i++){
    const date=shiftYmd(today,i), w=workOn(date);
    if(w)next={date,...w};
  }
  const todayRoll=C.rosterOn(today);
  const brief=()=>{setDateStr(today);setBriefDay(today);};
  return <main className="mh-home th-home">
    <QuickActions C={C}/>
    <div className="mh-date">
      <span>{fmtDateKR(today)}{closed&&<strong className="th-closed"> · {closed==="휴원"?closed:"휴원 · "+closed}</strong>}
        {work && <> · {work.kind==="추가"?"추가 근무 ":""}{fmtTime(work.time)} 출근</>}
      </span>
      <button className="mh-calendar-jump" onClick={()=>{calendar.current.scrollIntoView();calendar.current.focus({preventScroll:true});}}>
        <span><TabIcon name="cal"/>근무 달력</span>
      </button>
    </div>
    {renderCheckinBox(C)}
    <TodoFlow C={C}/>
    <button className="mh-todo" onClick={()=>C.goTab("tasks")}><TabIcon name="tasks"/>오늘의 투두리스트 보기<Arrow/></button>
    <section ref={calendar} tabIndex={-1} className="mh-cal mh-schedule th-schedule" aria-label="월간 근무 달력">
      <div className="mh-arrival">
        <strong><TabIcon name="cal"/>{next ? "다음 출근 · "+fmtDateShort(next.date)+(next.time?" "+fmtTime(next.time):"") : "근무 달력"}</strong>
        <button type="button" onClick={()=>C.openCalendar(today)}>근무 기록 ›</button>
      </div>
      {renderTeacherCalTab(C,true)}
    </section>
    <h3>수업 준비</h3>
    <div className="mh-links">
      <button className="mh-row" onClick={brief}><span><b>오늘 수업 요약</b>
        <small>{!C.roster ? "학생 명단을 다시 불러와 주세요." : todayRoll.length ? todayRoll.slice(0,6).map(r=>r.student.name).join(" · ")+(todayRoll.length>6?" …":"") : "오늘 수업하는 학생이 없습니다."}</small></span><Arrow/></button>
      <button className="mh-row" onClick={()=>{C.setStuQ("");setDateStr(today);setTab("students");}}><b>학생 찾기</b><Arrow/></button>
      <button className="mh-row" onClick={()=>C.setNsOpen(true)} data-testid="ns-upload-card"><b>내신 단어 올리기</b><Arrow/></button>
    </div>
  </main>;
}
