import { holidayLabel } from "../../domain/lessonLabels.mjs";
import { DayLabel } from "../calendar/DayLabel.jsx";
import { teacherWorkOn } from "../../domain/teacher.jsx";
import { fmtDateKR, fmtDateShort, fmtTime, shiftYmd } from "../../domain/time.jsx";
import { fmtClock, parseToeicId, toeicDoneCount, toeicNextLc, toeicP5Stats } from "../../domain/toeic.jsx";
import { fmtLecRange } from "../../domain/voca.jsx";
import { TabIcon } from "../../ui/StudentChrome.jsx";
import { renderCheckinBox } from "./TeacherCheckin.jsx";

function Arrow() {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none"><path d="m9 5 7 7-7 7"/></svg>;
}

function WorkWeek({ today, workOn, holidayName, openCalendar, next }) {
  return <section className="mh-schedule th-schedule" aria-label="7일 근무 일정">
    <div className="mh-arrival">
      <strong><TabIcon name="cal"/>{next ? `다음 출근 · ${fmtDateShort(next.date)} ${fmtTime(next.time)}` : "근무 일정"}</strong>
      <button type="button" onClick={() => openCalendar(today)}>전체 보기 ›</button>
    </div>
    <div className="th-week">{Array.from({length:7}, (_,i) => {
      const ds=shiftYmd(today,i), d=new Date(ds+"T00:00:00");
      const work=workOn(ds), holiday=holidayName(ds);
      const label=work ? work.kind === "추가" ? "추가" : "출근" : holidayLabel(holiday);
      return <button key={ds} type="button" onClick={() => openCalendar(ds)}
        aria-label={[fmtDateKR(ds),holiday!==label && holiday,label,work?.time].filter(Boolean).join(" ")}
        aria-current={i===0?"date":undefined} data-closed={!!holiday} data-work={!!work}>
        {i===0?"오늘":"일월화수목금토"[d.getDay()]}<b>{d.getDate()}</b><small><DayLabel text={label} color="inherit"/></small>
      </button>;
    })}</div>
  </section>;
}

function TodoFlow({ todos, isWorkday, toggleTodo, busyItem }) {
  const rest=todos.filter(x=>!x.done), done=todos.filter(x=>x.done);
  return <>
    <div className="mh-title">
      <h2 aria-live="polite">{todos.length&&!rest.length ? "오늘 할 일을 마쳤어요" : <>오늘 할 일 {rest.length>0&&<em>{rest.length}개</em>}</>}</h2>
      {todos.length>0 && <small>{done.length} / {todos.length} 완료</small>}
    </div>
    {!todos.length ? <div className="mh-links"><p>{isWorkday ? "아직 등록된 할 일이 없습니다." : "오늘은 등록된 할 일이 없습니다."}</p></div> :
      <ol className="mh-flow">{[...rest,...done].map((it,i) =>
        <li key={it.sec+":"+it.id} data-done={!!it.done}>
          <span className="mh-step" aria-hidden="true">{it.done?"✓":i+1}</span>
          <button type="button" className={!i&&!it.done ? "mh-task-card" : "mh-row"}
            aria-pressed={!!it.done} disabled={!!busyItem} onClick={()=>toggleTodo(it.sec,it)}>
            <span><b>{it.text}</b><small>{it.sec==="always"?"매일":"오늘"} · {it.done?"완료":"할 일"}</small></span>
            <span className="th-toggle">{busyItem===it.id?"저장 중":it.done?"되돌리기":"완료"}</span>
          </button>
        </li>)}</ol>}
  </>;
}

function WordHomework({ hw, onClick }) {
  if(!hw)return <p>지금은 받은 단어 숙제가 없습니다.</p>;
  const pick=hw.mode==="pick", units=Array.isArray(hw.range)?hw.range:[];
  const filled=units.filter(u=>Number(hw.picked?.[String(u)])>0).length;
  const status=[hw.done ? hw.done.late?"늦게 완료":"완료" : "", hw.atEnd?"마지막 범위":""].filter(Boolean).join(" · ");
  return <button type="button" className="mh-row" onClick={onClick}>
    <span>
      <b>{pick?"단어 선별":"단어 시험"} · {hw.title}</b>
      <small>{hw.unit} {fmtLecRange(units)} {status}</small>
      {pick ? <>
        <span className="th-units">{units.map(u=>{
          const got=Number(hw.picked?.[String(u)])||0;
          return <i key={u} title={hw.unit+" "+u+" · "+got+"개"} data-picked={got>0}/>;
        })}</span>
        <small>{filled}/{units.length}칸 완료 · {hw.pickDone ? "오늘 몫 완료" : "칸마다 "+(hw.pickGoal||10)+"개씩 고르기"}</small>
      </> : <small>숙제 TEST 시작</small>}
    </span><Arrow/>
  </button>;
}

function ToeicLinks({ toeic, setToeicPick, setToeicMode, setTab }) {
  const id=toeicNextLc(toeic.tests), p=parseToeicId(id)||{v:3,nn:"01"};
  const sec=Number(toeic.tests[id]?.sec), n=toeicDoneCount(toeic.tests,p.v,"lc");
  const st=toeicP5Stats(toeic.p5);
  return <>
    <button className="mh-row" onClick={()=>{ setToeicPick(id); setToeicMode("tests"); setTab("toeic"); }}>
      <span><b>토익 LC · {p.v}권 TEST {p.nn}</b>
        <progress max="10" value={n} aria-label="토익 LC 진행률"/>
        <small>{n}/10회{sec>5 ? " · "+fmtClock(sec)+"까지 들음" : ""}</small></span><Arrow/>
    </button>
    <button className="mh-row" onClick={()=>{ setToeicMode("p5"); setTab("toeic"); }}>
      <span><b>토익 파트5 · 5문제 풀기</b><small>푼 문제 {st.done} / 1200{st.wrongNow?" · 다시 볼 문제 "+st.wrongNow+"개":""}</small></span><Arrow/>
    </button>
  </>;
}

export function renderTeacherHomeTab(C) {
  const { canToeic, home, holidayName, session, setBriefDay, setDateStr, setTab, setVocaMode, setVocaTask, teacher, today }=C;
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
  const todos=["always","today"].flatMap(sec=>(session?.sections?.[sec]||[]).map(x=>({...x,sec})));
  const pick=()=>{setVocaTask(null);setVocaMode("pick");setTab("voca");};
  const brief=()=>{setDateStr(today);setBriefDay(today);};
  return <main className="mh-home th-home">
    <div className="mh-quick">
      <button onClick={()=>{ C.setStuQ(""); setDateStr(today); setTab("students"); }}><TabIcon name="students"/>학생 찾기</button>
      <button className="mh-review" onClick={pick}><TabIcon name="books"/>단어 선별</button>
      <button onClick={brief}><TabIcon name="tasks"/>오늘 수업</button>
    </div>
    <div className="mh-date">
      <span>{fmtDateKR(today)}{closed&&<strong className="th-closed"> · {closed==="휴원"?closed:"휴원 · "+closed}</strong>}
        {work && <> · {work.kind==="추가"?"추가 근무 ":""}{fmtTime(work.time)} 출근</>}
      </span>
      <button className="mh-calendar-jump" onClick={()=>C.openCalendar(today)}>근무 달력<Arrow/></button>
    </div>
    {renderCheckinBox(C)}
    <TodoFlow todos={todos} isWorkday={C.isWorkday} toggleTodo={C.toggleTodo} busyItem={C.busyItem}/>
    <WorkWeek today={today} workOn={workOn} holidayName={holidayName} openCalendar={C.openCalendar} next={next}/>
    <h3>수업 준비</h3>
    <div className="mh-links">
      <button className="mh-row" onClick={brief}><span><b>오늘 수업 요약</b>
        <small>{!C.roster ? "학생 명단을 다시 불러와 주세요." : todayRoll.length ? todayRoll.slice(0,6).map(r=>r.student.name).join(" · ")+(todayRoll.length>6?" …":"") : "오늘 수업하는 학생이 없습니다."}</small></span><Arrow/></button>
      <WordHomework hw={home?.hw} onClick={()=>{if(home.hw.mode==="pick")pick();else{C.startTeacherHwTest();setVocaMode("study");setTab("voca");}}}/>
    </div>
    <h3>바로가기</h3>
    <div className="mh-links">
      <button className="mh-row" onClick={()=>C.setNsOpen(true)} data-testid="ns-upload-card"><b>내신 단어 올리기</b><Arrow/></button>
      <button className="mh-row" onClick={()=>setTab("videos")}><b>전 교재 강의</b><Arrow/></button>
      {canToeic&&<ToeicLinks toeic={C.toeic} setTab={setTab} setToeicPick={C.setToeicPick} setToeicMode={C.setToeicMode}/>}
    </div>
    <h3>내 계정</h3>
    {C.alertEntry}
  </main>;
}
