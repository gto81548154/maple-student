import React from "react";
import { flushSync } from "react-dom";
import { fmtMockClock, mockAllMissing, mockCountByChoice } from "../../domain/mock.jsx";
import { pages } from "./protocol.js";
import { ExamSession } from "./session.js";
import "./exam70.css";

const labels = {
  login:["로그인 흔적이 있는 기기예요", "저장된 계정은 그대로 두고 다른 공용 태블릿을 사용하세요."],
  closed:["접속이 끝났어요", "같은 시험을 이어가려면 선생님을 불러 주세요."],
  expired:["짝 번호가 만료됐어요", "선생님과 함께 시험 주소를 다시 열어 주세요."],
  disconnected:["연결을 확인할 수 없어요", "종이에 계속 기록하고 선생님에게 알려 주세요."],
  audioError:["듣기를 확인할 수 없어요", "처음부터 다시 듣지 말고 바로 선생님을 불러 주세요."],
  startUnknown:["시작 시각을 확인할 수 없어요", "다시 시작하지 말고 선생님과 첫 재생 시각을 확인하세요."],
  hold:["선생님 확인이 필요해요", "필기를 멈추고 종이 답안지를 선생님에게 건네주세요."],
  unsaved:["저장을 확인하지 못했어요", "선생님과 다시 연결한 뒤 종이 답안과 대조하세요."],
  receipt:["접수 여부를 확인해 주세요", "다시 제출하지 말고 선생님에게 알려 주세요."],
  submitted:["제출 완료", "종이 답안지를 선생님에게 건네주세요."],
  done:["사용이 끝났어요", "태블릿을 선생님에게 건네주세요."],
  checkingReceipt:["제출 확인 중", "접수가 확인될 때까지 이 화면을 유지하세요."],
  checkingStart:["시험 시작 확인 중", "선생님과 첫 재생 시각을 확인하세요."]
};

const choices = [1,2,3,4,5];
const digits = "①②③④⑤";
const kst = ms => new Date(ms + 9 * 3600000).toISOString().slice(11,16);
const passive = busy => ["state","position","claim"].includes(busy);

function Main({v}) {
  const {mode, action, state:s, busy, until, time, code} = v;
  const [title, hint] = labels[mode] || [];
  return <main className="exam70">
    <header>
      <strong><span className="e-symbol" aria-hidden="true">M</span> 마플영어</strong>
      {action && mode !== "welcome" && <button onClick={() => action("end")}>
        {mode === "waiting" ? "대기 취소" : "사용 종료"}
      </button>}
    </header>
    {title ? <section className="e-center" role="status">
      <h1>{title}</h1><p>{hint}</p>
      {v.ending && <p>접속을 닫고 있어요.</p>}
      {v.unconfirmed && <p className="e-alert">종료 확인 전에는 기기를 넘기지 마세요. 선생님을 불러 주세요.</p>}
    </section> : mode === "welcome" ? <section className="e-center">
      <b>공용 태블릿 · 듣기 포함 70분</b>
      <h1>모의고사 시험 대기</h1>
      <p>종이 답안지를 준비하고 선생님과 함께 시작하세요.<br/>접속은 한 번에 80분이에요. 같은 시험을 이어갈 때도 새 짝 번호가 필요해요.</p>
      <button className="e-primary" disabled={!!busy} onClick={() => action("wait")}>
        {busy ? "연결 중…" : "짝 번호 받기"}
      </button>
    </section> : mode === "waiting" ? <section className="e-center">
      <b>선생님 승인 대기 중</b>
      <h1>이 짝 번호를 보여 주세요</h1>
      <div className="e-code">{code.slice(0,3)} {code.slice(3)}</div>
      <p>승인까지 <b>{fmtMockClock(until-time)}</b> 남았어요.</p>
    </section> : <>
      <Clocks v={v}/>
      {v.timeUp ? <section role="status"><h2>필기를 멈춰 주세요</h2><p>답 옮기기 시간을 확인하고 있어요.</p></section>
        : v.confirm ? <Confirm v={v}/>
        : s.phase !== "entry" ? <Listening v={v}/>
        : v.review ? <Review v={v}/> : <Sheet v={v}/>}
    </>}
  </main>;
}

function Clocks({v:{state:s, time, until}}) {
  const entry = s.phase === "entry";
  const ready = s.phase === "ready";
  const deadline = entry ? s.entryEndsAt : s.endsAt;
  return <div className="e-clocks">
    <h1>{s.title}</h1>
    <div className="e-pair">
      <div className="e-exam">
        <span>{ready ? "듣기 포함" : entry ? "답 옮기기" : "풀이 시간"}</span>
        <strong>{ready ? "70분" : fmtMockClock(deadline-time)}</strong>
        <small>{ready ? "첫 재생부터 시작" : kst(deadline) + " 마감"}</small>
      </div>
      <div className={until-time <= 120000 ? "e-alert" : ""}>
        <span>접속 남은 시간</span>
        <strong>{fmtMockClock(until-time)}</strong>
        <small>{s.untilEntry&&!ready ? (until<s.entryEndsAt?"접속 "+kst(until)+" 종료":"입력 마감 시 종료") : until === s.idleAt ? "미사용 시 종료" : "화면 자동 종료"}</small>
      </div>
    </div>
    {s.untilEntry&&!ready&&until<s.entryEndsAt&&<p className={until-time<=300000?"e-alert":""}>
      {kst(until)}에 접속이 끝나요. 답 입력이 남으면 새 짝 번호로 선생님에게 다시 승인받으세요. 입력 마감은 {kst(s.entryEndsAt)}이에요.
    </p>}
    {!s.untilEntry&&until-time <= 120000 && until < deadline && <p className="e-alert">
      화면이 곧 닫혀요. {entry ? "종이를 보관하고 선생님을 불러 주세요." : "풀이 시간은 계속 흘러요. 답은 종이에 적으세요."}
    </p>}
  </div>;
}

function Listening({v:{state:s, action, busy, playing, elapsed, ready, playError}}) {
  const running = s.phase === "running";
  const locked = !!busy && !passive(busy);
  const progress = fmtMockClock((elapsed || s.position) * 1000);
  return <section className="e-listen">
    <h2>{s.audioDone ? "듣기를 마쳤어요" : running ? "듣기 진행 " + progress : "시험을 시작할까요?"}</h2>
    <p>{running ? "듣기를 멈춰도 풀이 시간은 계속 흘러요." : "회차와 음량을 확인하세요. 듣기가 시작되면 시계도 함께 시작돼요."}</p>
    {!s.audioDone && <button className="e-primary" disabled={!ready || locked} onClick={() => action("play")}>
      {busy === "play" ? "재생 확인 중…" : !ready ? "듣기 불러오는 중…" : playing ? "일시정지" : running ? "이어서 듣기" : "듣기 시작"}
    </button>}
    {playError && <p className="e-alert" role="status">소리가 나지 않았다면 재생을 다시 눌러 주세요.</p>}
    <div className="e-note">
      <b>답은 종이에 먼저 적으세요.</b>
      <p>풀이가 끝나면 15분 동안 답만 옮길 수 있어요. 화면을 벗어나면 다시 승인을 받아야 해요.</p>
    </div>
    {running && <button disabled={locked} onClick={() => action("finish")}>시험 일찍 끝내기</button>}
  </section>;
}

function Confirm({v:{confirm, action, busy}}) {
  const finish = confirm === "finish";
  const locked = !!busy && !passive(busy);
  return <section className="e-center">
    <h2>{finish ? "지금 풀이를 끝낼까요?" : "원장님께 제출할까요?"}</h2>
    <p>{finish ? "듣기와 풀이를 다시 열 수 없어요. 바로 15분 동안 답을 옮겨 주세요." :
      "종이와 45문항을 모두 대조했나요? 제출하면 더 이상 고칠 수 없어요."}</p>
    <div className="e-buttons">
      <button disabled={locked} onClick={() => action("cancel")}>취소</button>
      <button className="e-primary" disabled={locked} onClick={() => action(confirm)}>
        {finish ? "풀이 종료 확인" : "제출 확인"}
      </button>
    </div>
  </section>;
}

function Sheet({v:{state:{answers,page}, busy, action, pendingPicks, moving}}) {
  const [a,b] = pages[page];
  const saving = busy === "save";
  const waiting = pendingPicks.size > 0;
  const locked = saving || waiting || moving;
  const count = answers.filter(Boolean).length;
  const numbers = Array.from({length:b-a+1},(_,i) => a+i);
  return <section className="e-sheet">
    <div className="e-heading">
      <h2>{a}~{b}번 <small>· {page+1} / {pages.length}쪽</small></h2>
      <b role="status">{saving ? "저장 중…" : waiting ? "저장 대기 중…" : "저장 확인 " + count + " / 45"}</b>
    </div>
    <p>필기를 멈추고 종이 답만 옮기세요. 선택한 답을 다시 누르면 지워져요.</p>
    <div className={"e-rows" + (numbers.length > 6 ? " e-two" : "")} key={page}>
      {numbers.map(n => <div key={n}>
        <strong>{n}</strong>
        {choices.map(k => {
          const on = (pendingPicks.get(n-1) ?? answers[n-1]) === k;
          return <button key={k} aria-label={n+"번 "+k+"번 선택지"} aria-pressed={on} disabled={moving || (saving && !waiting)}
            onClick={() => action("answer",n-1,on ? 0 : k)}>{digits[k-1]}</button>;
        })}
      </div>)}
    </div>
    <div className="e-buttons">
      <button disabled={locked || !page} onClick={() => action("page",page-1)}>앞쪽</button>
      {page < pages.length-1 && <button disabled={locked} onClick={() => action("review")}>검산</button>}
      <button className="e-primary" disabled={locked} onClick={() =>
        page < pages.length-1 ? action("page",page+1) : action("review")}>
        {page < pages.length-1 ? "다음 쪽" : "답 검산"}
      </button>
    </div>
  </section>;
}

function Review({v:{action,state:{answers}}}) {
  const counts = mockCountByChoice(answers,false);
  const missing = mockAllMissing(answers,false);
  return <section>
    <h2>종이 답과 대조하세요</h2>
    <p>저장 확인 {45-missing.length} / 45문항 · 아직 제출 전이에요.</p>
    <div className="e-counts">{choices.map(k => <b key={k}>{digits[k-1]} {counts[k]}개</b>)}</div>
    <div className="e-pages">{pages.map(([a,b],page) => {
      const left = missing.filter(n => n>=a && n<=b);
      return <button key={page} onClick={() => action("page",page)}>
        {a}~{b}번 <span className={left.length ? "e-missing" : ""}>{left.length ? "빈칸 "+left.length+"개" : "보기"}</span>
      </button>;
    })}</div>
    {!!missing.length && <p className="e-alert">빈칸은 종이와 대조하세요. 답이 없으면 선생님을 불러 주세요.</p>}
    <div className="e-buttons">
      <button onClick={() => action("review")}>답 다시 보기</button>
      <button className="e-primary" disabled={!!missing.length} onClick={() => action("submit")}>원장님께 제출</button>
    </div>
  </section>;
}

export function openExam(root) {
  return new Promise(release => {
    // 이탈 이벤트 안에서 동기적으로 이전 DOM을 걷어낸 뒤 잠긴 화면만 남긴다.
    const display = view => flushSync(() => root.render(<Main v={view}/>));
    new ExamSession(display, release).open();
  });
}
