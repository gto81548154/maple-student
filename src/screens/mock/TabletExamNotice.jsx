import { isTablet } from "../../core/tablet.js";

export function TabletExamNotice({ answering = false }) {
  if (!isTablet()) return null;
  return (
    <aside aria-label="공용 태블릿 접속 안내" style={{
      padding:"10px 12px", marginBottom:12, borderRadius:10, textAlign:"left",
      fontSize:13, lineHeight:1.55, color:"#713c0b", background:"#fff6e6",
      border:"1px solid #f0cf96", wordBreak:"keep-all", fontVariantNumeric:"tabular-nums"
    }}>
      <strong>공용 태블릿 · 시험 시간은 그대로 흘러가요.</strong>
      <div>다 쓴 뒤에는 꼭 ‘사용 종료’를 눌러 주세요. {answering && "새로고침하면 제출하지 않은 답은 사라져요. 종이에도 답을 적어 두세요."}</div>
    </aside>
  );
}
