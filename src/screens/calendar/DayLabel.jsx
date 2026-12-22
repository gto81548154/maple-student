// 7열 달력의 좁은 칸에서는 두 글자씩 끊어 이름을 끝까지 보여 준다.
export function DayLabel({ text, color }) {
  if (!text) return null;
  const long = text.length > 2;
  return <span style={{
    fontSize: long ? "clamp(9px, 22cqi, 11px)" : 11, letterSpacing: long ? "-0.04em" : 0,
    fontWeight: 800, lineHeight: 1.18, color, textAlign: "center", wordBreak: "keep-all",
    whiteSpace: "normal", maxWidth: "100%",
  }}>{long && text.length === 4 ? <>{text.slice(0, 2)}<wbr/>{text.slice(2)}</> : text}</span>;
}
