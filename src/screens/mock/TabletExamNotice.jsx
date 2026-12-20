import { useEffect, useState } from "react";
import { setTabletExam, tabletTimeLeft } from "../../core/tablet.js";
import { fmtMockClock } from "../../domain/mock.jsx";

// 공용 기기에는 답안이나 학생 정보를 남기지 않는다. 시험 시간과 접속 시간을 구별한다.
export function TabletExamNotice({ answering = false, active = false, remainingMs, minutes }) {
  useEffect(()=>{
    if(!active)return;
    setTabletExam("mock",true);
    return ()=>setTabletExam("mock",false);
  },[active]);
  const [left, setLeft] = useState(tabletTimeLeft);
  const enabled = !!left;
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setLeft(tabletTimeLeft()), 1000);
    return () => clearInterval(timer);
  }, [enabled]);
  if (!left) return null;
  const { idleMs } = left;
  const idleSoon = !active && idleMs <= 120000;
  const short = !answering && left.sessionMs < (remainingMs ?? minutes*60000);
  return (
    <aside aria-label="공용 태블릿 접속 안내" style={{
      padding:"10px 12px", marginBottom:12, borderRadius:10, textAlign:"left",
      fontSize:13, lineHeight:1.55, color:"#713c0b", background:"#fff6e6",
      border:"1px solid #f0cf96", wordBreak:"keep-all", fontVariantNumeric:"tabular-nums"
    }}>
      <strong>공용 태블릿 · 접속 {fmtMockClock(left.sessionMs)} 남음</strong>
      {short&&<div style={{fontWeight:800}}>시험이 끝나기 전에 접속이 종료돼요. 시작 전이라면 새 QR로 연결하세요.</div>}
      {idleSoon && <div style={{color:"#a52b19",fontWeight:700}}>이대로 두면 {fmtMockClock(idleMs)} 후 자동 종료돼요.</div>}
      <div>화면을 벗어나거나 접속 80분이 지나면 새 QR이 필요해요. {active?"시험 중에는 미사용으로 종료되지 않아요.":"시험 시작 전에는 10분 미사용 시 종료돼요."} {answering
        ? "제출하지 않은 답은 사라져요. 종이에도 답을 적어 두세요."
        : ""}</div>
    </aside>
  );
}
