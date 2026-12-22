import { DK, isToday } from "../../domain/time.jsx";
import { buildStepGroups } from "../../domain/todo.jsx";
import { demoTasks, isTabletDemo } from "../../domain/studentDemo.mjs";
import { StepSection } from "../homework/StepSection.jsx";
import "./tasks.css";

function shortDate(date) {
  const [,m,d]=date.split("-");
  return Number(m)+"/"+Number(d);
}

function dateLabel(date) {
  return isToday(date) ? "오늘 "+shortDate(date) : shortDate(date)+" ("+DK[new Date(date+"T00:00:00").getDay()]+")";
}

export function renderTasksTab(C) {
  const { activeDate, allDates, getFailReason, isCheckedView, isFailed, setSelectedDate, stepGroups,
    studentVideos, todayStrForTab, todoRevealHeld, toggleVideo, viewingVideo, goTab, notebookAuth } = C;
  const when=isToday(activeDate)?"오늘의":activeDate<todayStrForTab?"지난":"다음";
  const filled=allDates.length>0;
  const example=!filled&&isTabletDemo(C.student);
  return <section className="td-page" aria-labelledby="td-title">
    <div className="td-head">
      <button type="button" aria-label="홈으로 돌아가기" onClick={()=>goTab("home")}>
        <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H4m7 7-7-7 7-7"/></svg>
      </button>
      <h2 id="td-title">{filled && when+" "}투두리스트</h2>
    </div>
    {filled ? <>
      <div className="td-dates" role="group" aria-label="수업 날짜">
        {allDates.map(date=><button key={date} type="button" aria-pressed={date===activeDate}
          onClick={()=>setSelectedDate(date)}>{dateLabel(date)}</button>)}
      </div>
      {C.motherLookupFailed&&<p className="td-reveal" role="status">마더텅 제출 확인 중이에요. 새로고침해 주세요.</p>}
      <div className="td-list">
        {stepGroups.map((step,idx)=><StepSection key={step.key+":"+activeDate}
          step={step} onBooks={()=>goTab("books")} displayNum={idx+1} stampDate={shortDate(activeDate)}
          isChecked={isCheckedView} {...{notebookAuth,isFailed,getFailReason,studentVideos,viewingVideo,toggleVideo}}/>)}
        <p className="td-hint"><span aria-hidden="true">✓</span>앱에서 완료하거나 선생님이 확인하면 체크돼요.</p>
      </div>
      {todoRevealHeld && <p className="td-reveal">다음 숙제는 오늘 밤 10시에 열려요</p>}
    </> : example ? <div className="td-list">
      <p className="td-example">고1 수업 예시 · 연습용</p>
      {buildStepGroups({steps5:demoTasks}).map((step,i)=><StepSection key={step.key} step={step} displayNum={i+1}
        isChecked={()=>false} studentVideos={studentVideos} viewingVideo={viewingVideo} toggleVideo={toggleVideo}/>)}
      <p className="td-hint">실제 숙제나 성적에 반영되지 않아요.</p>
    </div> : <p className="td-empty">등록된 과제가 아직 없어요</p>}
  </section>;
}
