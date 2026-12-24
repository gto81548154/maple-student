import {stats} from "./motherStats.mjs";

// 미니는 책에 적힌 번호와 유형을 판별할 원시험 번호가 서로 다르다.
const readingTypes = [
  "목적","심경","주장","함축 의미","요지","주제","제목","도표","내용 일치","안내문","안내문","어법","어휘",
  "빈칸","빈칸","빈칸","빈칸","무관한 문장","글의 순서","글의 순서","문장 삽입","문장 삽입","요약",
  "장문 제목","장문 어휘","장문 순서","장문 지칭","장문 내용"
];
function questionType(n) {
  if (!n) return "유형 미확인";
  return n<=17 ? "듣기" : readingTypes[n-18] || "독해";
}
export function englishBand(score) {
  if (!Number.isInteger(score) || score<0 || score>100) return null;
  return Math.max(1,Math.min(9,10-Math.floor(score/10)));
}
// 안 쓴 답은 0으로 남는다. 채점은 틀린 것과 같고 화면에서만 나눠 보여 준다.
export function blankNumbers({answers,blank,first}) {
  if(Array.isArray(blank))return blank;
  return Array.isArray(answers) ? answers.flatMap((v,i)=>v===0?[first+i]:[]) : [];
}
export function motherFeedback({code,round,first,score,total,wrong,count,answers,blank}) {
  const items = Object.hasOwn(stats,code) && Number.isInteger(round) ? stats[code][round-1] : null;
  const last = first+count-1;
  const valid = items?.length===last;
  const full = valid && first===1 && last===45 && total===100;
  const reading = valid && first===18 && last===45 && total===63;
  const completeScore = Number.isInteger(score) && score>=0 && score<=total;
  const projected = reading && completeScore ? score+37 : null;
  const band = projected!==null ? englishBand(projected) : full ? englishBand(score) : null;
  const empty = new Set(blankNumbers({answers,blank,first}));
  const mistakes = wrong.map(number=>{
    const [original,rate] = valid && number>=first ? items[number-1] || [] : [];
    return {number,...(empty.has(number)&&{blank:true}),type:questionType(original),rate:typeof rate==="number" ? rate.toFixed(1)+"%" :
      rate==="out" ? "TOP15 밖" : "자료 없음"};
  });
  const blanks = mistakes.filter(m=>m.blank).length;
  // 듣기를 안 한 학생은 듣기 37점을 만점으로 더해 100점 기준으로 보여 준다(원장 결정 12-24). 저장한 점수는 바꾸지 않는다.
  return {band,projected,noListening:projected!==null,shown:projected??score,outOf:projected!==null?100:total,
    mistakes,blanks,correct:count-wrong.length};
}
