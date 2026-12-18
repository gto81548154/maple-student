// 서랍에서만 분류를 바꾼다. 배정, 진도, 표지 조회는 원래 영역과 ID를 쓴다.
export const shelves = [
  ["vocab","단어"],["syntax","구문"],["grammar","문법"],["reading","독해"],
  ["mock","모의고사"],["listening","듣기"],["nae","내신"]
];
export function shelfFor(area,name) {
  if(area.startsWith("naesin_"))return "nae";
  const key=String(name||"").normalize("NFKC").replace(/[\s_·‐–—-]/g,"");
  return area==="reading" && /마더텅|자이스토리|^모의고사/.test(key) ? "mock" : area;
}
