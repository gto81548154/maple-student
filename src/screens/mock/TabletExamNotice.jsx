import { useEffect, useState } from "react";
import { tabletTimeLeft } from "../../core/tablet.js";
import { fmtMockClock } from "../../domain/mock.jsx";

// 공용 기기에는 답안이나 학생 정보를 남기지 않는다. 시험 시간과 접속 시간을 구별한다.
export function TabletExamNotice({ answering = false }) {
  const [left, setLeft] = useState(tabletTimeLeft);
  const enabled = !!left;
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setLeft(tabletTimeLeft()), 1000);
    return () => clearInterval(timer);
  }, [enabled]);
  if (!left) return null;
  const { idleMs } = left;
  const idleSoon = idleMs <= 120000;
  return (
    <aside aria-label="공용 태블릿 접속 안내" style={{
      padding:"10px 12px", marginBottom:12, borderRadius:10, textAlign:"left",
      fontSize:13, lineHeight:1.55, color:"#713c0b", background:"#fff6e6",
      border:"1px solid #f0cf96", wordBreak:"keep-all", fontVariantNumeric:"tabular-nums"
    }}>
      <strong>공용 태블릿 · 공부하는 동안 연결 유지</strong>
      {idleSoon && <div style={{color:"#a52b19",fontWeight:700}}>이대로 두면 {fmtMockClock(idleMs)} 후 자동 종료돼요.</div>}
      <div>화면을 벗어나거나 10분 동안 사용하지 않으면 접속이 끝나고 새 QR이 필요해요. {answering
        ? "제출하지 않은 답은 사라져요. 종이에도 답을 적어 두세요."
        : "종이에만 풀고 있으면 시험 시계도 사라져요."}</div>
    </aside>
  );
}
