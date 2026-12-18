// 두 앱에서 같은 파일을 쓴다. 날짜와 학생은 조회 시에, 교재와 범위는 이곳에서 확인한다.
const books = [
  ["wm_basic", /(?:워드마스터|워마|위마|wordmaster)(?:고등)?(?:basic|베이직|베이)/i, 30],
  ["wm_hi", /하이스트|(?:워드마스터|워마|위마|wordmaster)(?:하이|highest)/i, 50],
  ["ve_ess", /(?:어휘끝(?:중등|중학)?|중등|중학)필수|wcessential/i, 40],
  ["ve_adv", /(?:어휘끝(?:중등|중학)?|중등|중학)(?:고난도|마스터)|wcadvanced/i, 40],
  ["ve_ety", /어원편/, 60],
  ["dv_core", /더블보카(?:core|코어)/i, 40],
  ["dv_pro", /더블보카(?:pro|프로)/i, 40],
];
// 실제 단어 파일과 숙제 범위를 확인한 판만 등록한다. 제목 연도만으로 미출간 교재를 열지 않는다.
export const masterEditions = {22:"wm_sn",26:"wm_sn26"};
const limits = Object.fromEntries([...books.map(([id,,max]) => [id,max]), ...Object.values(masterEditions).map(id=>[id,50])]);
const compact = t => String(t || "").toLowerCase().replace(/[\s_./·ㆍ・()（）\[\]\-‐–—]+/g,"");
const edition = /(?<!\d)(?:20)?((?!00)\d{2})\s*(?:년(?:도)?)?\s*(?:개정판?|년판)|\b20((?!00)\d{2})(?:년(?:도)?)?(?!\d)/gi;
const appLine = /앱\s*단어/;
function bookOf(text) {
  const name = compact(text);
  if (/예문|exam/i.test(name)) return null;
  const ids = books.filter(([,re])=>re.test(name)).map(([id])=>id);
  if (/(?:워드마스터|워마|위마|wordmaster).*?(?:수능|2000)|수능2000/.test(name)) {
    const years = new Set(Array.from(text.replace(/2000/g," ").matchAll(edition), m=>m[1]||m[2]));
    if (years.size>1) return null;
    const id=masterEditions[[...years][0]||22];
    if(!id)return null;
    ids.push(id);
  }
  return ids.length===1 ? ids[0] : null;
}

// 단원 번호와 개정 연도, 날짜, 쪽수는 따로 읽는다. 한 번호라도 범위를 벗어나면 인정하지 않는다.
function readUnits(raw,max) {
  const line = raw
    .replace(/[∼〜～–—‐]/g,"~")
    .replace(/\d{1,2}\s*\/\s*\d{1,2}(?=\s*(?:까지|\([월화수목금토일]\)|일))/g," ")
    .replace(/\d{1,2}\s*월\s*\d{1,2}\s*일?(?:\s*까지)?|\d+\s*일\s*까지/g," ")
    .replace(/p\s*\.?\s*\d+(?:\s*[~\-]\s*\d+)?|\d+(?:\s*[~\-]\s*\d+)?\s*p(?![a-z])/gi," ")
    .replace(/\d+\s*(?:회독|회씩|회|개씩|개|문제|문항|일차|일|쪽|페이지|주차|분|차|번씩)/g," ")
    .replace(/(?:day|unit|데이|유닛)\s*[:#-]?\s*/gi," ");
  if (/\d\s*[~-]\s*\d+\s*[~-]|\d\s*[~-]\s*(?!\s*\d)|~\s*(?!\s*\d)|^\s*~/.test(line)) return null;
  const units = new Set();
  for (const m of line.matchAll(/(\d+)(?:\s*[~-]\s*(\d+))?/g)) {
    const start=Number(m[1]), end=Number(m[2]||m[1]);
    if (start<1 || end<start || end>max) return null;
    for(let n=start;n<=end;n++) units.add(n);
  }
  return units.size ? [...units].sort((a,b)=>a-b) : null;
}

export function regularTask(text, aliasIndex=[]) {
  const head=String(text||"").normalize("NFKC").split(/→|앱\s*단어/)[0].trim();
  if (!head || /내신|예문/.test(head)) return null;
  const unitMark=/(?:day|unit|데이|유닛)\s*[:#-]?\s*(?=\d)/i.exec(head);
  const title=unitMark ? head.slice(0,unitMark.index) : head;
  let book=bookOf(title);
  const range=unitMark ? head.slice(unitMark.index) : head.replace(edition," ").replace(/2000/g," ");
  if (unitMark && /워마|워드마스터|어휘끝|더블\s*보카|개정|수능/.test(range)) return null;
  if (!book && !/수능|2000|워드마스터|어휘끝/.test(title)) {
    const hit=aliasIndex?.find(a=>a.key && compact(title).includes(a.key));
    if (hit && Object.hasOwn(limits,hit.book)) book=hit.book;
  }
  if (!book) return null;
  const lecs=readUnits(range,limits[book]);
  return lecs ? {book,lecs} : null;
}

function normalized(values,max) {
  if (!Array.isArray(values)||!values.length) return null;
  const units=new Set();
  for(const x of values) {
    if ((typeof x!=="number" && typeof x!=="string") || !/^\d+$/.test(String(x)) || +x<1 || +x>max) return null;
    units.add(+x);
  }
  return [...units].sort((a,b)=>a-b);
}
export function matchesVocaTask(rec,task) {
  if (!rec || !task || (rec.k!=null && rec.k!=="test") || !rec.b) return false;
  // 내신 교과서의 과 → 유닛 변환은 마플보카가 학교표로 처리한다. 정규판 도장을 내신과 섞지 않는다.
  if (task.ns) return !Object.hasOwn(limits,rec.b);
  // 교체 전 투두와 실제 응시 판이 다를 때만 서버가 assignedAs를 함께 남긴다.
  const transferred=rec.assignedAs===task.book && [rec.b,task.book].every(id=>/^wm_sn(?:\d{2})?$/.test(id));
  if ((!transferred && rec.b!==task.book) || !Object.hasOwn(limits,task.book)) return false;
  const a=normalized(task.lecs,limits[task.book]), b=normalized(rec.l,limits[task.book]);
  return !!a && !!b && a.length===b.length && a.every((v,i)=>v===b[i]);
}
export function matchesVocaLine(rec,text,aliasIndex) {
  if (!rec || !appLine.test(text)) return false;
  const task=regularTask(text,aliasIndex);
  if (task) return matchesVocaTask(rec,task);
  return /내신|\d\s*(?:과|강)/.test(text) && matchesVocaTask(rec,{ns:true});
}

// ①의 숙제 줄이 있으면 ② 시험 범위의 도장으로 대체하지 않는다.
export function badgeRecord(rec,steps) {
  if (!rec) return null;
  const items=steps.filter(step=>step.sourceKey==="step1").flatMap(step=>step.items||[]);
  const explicit=items.filter(item=>appLine.test(item.text));
  if (explicit.length) return explicit.every(item=>matchesVocaLine(rec,item.text)) ? rec : null;
  const tasks=items.map(item=>regularTask(item.text)).filter(Boolean);
  return tasks.length && tasks.every(t=>matchesVocaTask(rec,t)) ? rec : null;
}
