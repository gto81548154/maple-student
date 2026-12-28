import { editionFamily, vocabSelection, vocaRows, vocaPictures } from "./bookDrawer.mjs";
import { regularTask, masterEditions, NEW_WORDMASTER_IDS, wordmasterBook } from "./vocaCompletion.mjs";

// 진도 맵·강의 영상의 교재명에서 이 학생이 배우는 단어장을 추정한다. (정규 커리큘럼 연동)
// 매칭되는 책이 하나도 없으면 전체(원장 전용 제외)를 보여준다 — 새 학생도 막히지 않게.
export const masterIds=Object.values(masterEditions);
const VOCA_BOOK_MATCHERS = [
  // [190차수] 26개정은 "26개정"이 같이 적혀 있을 때만. "수능 2000"만 적혀 있으면 전처럼 22개정(wm_sn). 26개정 줄이 위에 있어야 먼저 걸린다.
  { id: "wm_sn26",  re: /워(드)?\s*마(스터)?[^\n]*수능[^\n]*26\s*개정|워(드)?\s*마(스터)?[^\n]*26\s*개정[^\n]*수능/ },
  { id: "wm_sn",    re: /워(드)?\s*마(스터)?[^\n]*수능/ },
  { id: "wm_basic", re: /워(드)?\s*마(스터)?[^\n]*(basic|베이직)/i },
  { id: "wm_hi",    re: /하이스트/ },
  { id: "ve_ess",   re: /어휘끝[^\n]*필수/ },
  { id: "ve_adv",   re: /어휘끝[^\n]*고난도/ },
  { id: "ve_ety",   re: /어원편/ },
  // [더블보카 11-24] "더블보카 Core"·"더블 보카 코어"·"더블보카pro" — 띄어쓰기·한글·영어가 달라도 잡는다. Core와 Pro는 뒤에 붙은 말로 가른다.
  { id: "dv_core",  re: /더블\s*보카[\s\-–—_.·]*(core|코어)/i },
  { id: "dv_pro",   re: /더블\s*보카[\s\-–—_.·]*(pro|프로)/i },
];
// ─── [0813] 홈 "수업 단어 공부" 카드: 오늘 숙제에서 단어장 범위 읽기 ───
// [0814] 책 이름표는 이 표 한 곳에만 둔다 — full은 크게 쓰는 정식 이름(마플보카 책장 제목과 같게),
//        short는 좁은 카드에서 쓰는 줄임말. 이름을 고칠 일이 생기면 여기만 고치면 된다.
const VOCA_BOOK_LABELS = {
  wm_sn:     { full: "워드마스터 수능 2000 (22개정)", short: "워마 수능" },   // [189차수] 마플보카 책장 제목과 같게(22개정 판). 26개정 판은 나중에 새 책으로
  wm_sn26:   { full: "워드마스터 수능 2000 (26개정)", short: "워마 수능26" },
  wm_basic:  { full: "워드마스터 고등 Basic", short: "워마 Basic" },
  wm_hi:     { full: "워드마스터 하이스트",   short: "하이스트" },
  ve_ess:    { full: "어휘끝 중학 필수",      short: "어휘끝 필수" },
  ve_adv:    { full: "어휘끝 중학 고난도",    short: "어휘끝 고난도" },
  ve_ety:    { full: "어휘끝 어원편",         short: "어원편" },
  dv_core:   { full: "더블보카 Core",         short: "더블보카 Core" },
  dv_pro:    { full: "더블보카 Pro",          short: "더블보카 Pro" },
  // [248차수] 워마 새 7권 — 배정·숙제·자기 강의가 있는 학생과 선생님에게만 보인다(원장 결정 12-27).
  wm_mb:     { full: "워드마스터 중등 BASIC (26개정)",    short: "워마 중등 Basic" },
  wm_ms:     { full: "워드마스터 중등 실력 (26개정)",     short: "워마 중등 실력" },
  wm_mh:     { full: "워드마스터 중등 고난도 (26개정)",   short: "워마 중등 고난도" },
  wm_idiom:  { full: "워드마스터 고등 숙어 1000",         short: "워마 숙어" },
  wm_ety:    { full: "워드마스터 고등 어원",              short: "워마 어원" },
  wm_comp:   { full: "워드마스터 고등 COMPLETE (25개정)", short: "워마 COMPLETE" },
  wm_ebs:    { full: "워드마스터 EBS 파이널 1200",        short: "워마 EBS" },
  vocabible: { full: "보카바이블 A권",        short: "보카바이블 A" },
  vocabible_b: { full: "보카바이블 B권",      short: "보카바이블 B" },   // [259차수] 배정한 학생과 선생님에게만 보인다(원장 결정 12-28)
  toeic_hk:  { full: "해커스 토익 보카",      short: "토익 보카" },   // [150차수] 단어 검색 결과 배지용
};
for(const [year,id] of Object.entries(masterEditions)){
  VOCA_BOOK_LABELS[id] ??= {full:"워드마스터 수능 2000 ("+year+"개정)",short:"워마 수능"+year};
}
export const vocaFullLabel = (id) => (VOCA_BOOK_LABELS[id] ? VOCA_BOOK_LABELS[id].full : "");
export const vocaShortLabel = (id) => (VOCA_BOOK_LABELS[id] ? VOCA_BOOK_LABELS[id].short : "단어장");
export const VOCA_UNIT_WORDS = { wm_sn: "DAY", wm_sn26: "DAY", wm_basic: "DAY", wm_hi: "DAY", ve_ess: "UNIT", ve_adv: "UNIT", ve_ety: "DAY", dv_core: "DAY", dv_pro: "DAY", vocabible: "강", vocabible_b: "DAY", toeic_hk: "DAY" };   // [150차수] 보카바이블은 "강"
// [189차수] 책별 특별 단원 이름 — 번호 대신 이 이름으로 보인다(마플보카의 특별 단원 이름표와 같은 내용). 이동·기록은 번호 그대로.
//   wm_sn 51 = 수능 2000 맨 끝 "STUDY MORE"(최다 빈출 숙어·유의어·반의어·혼동어, 블랙홀 카드만 있는 단원)
//   [259차수] vocabible_b 1~96 = 보카바이블 B권의 어원·숙어·테마 DAY. public/voca.html의 VB_B_UNITS와 같은 표다 — 한쪽을 고치면 다른 쪽도 고친다.
//   vocabible(A권) 62~157은 B권을 나누기 전(12-28 하루) 파일을 저장해 둔 폰에서만 쓴다.
const vbUnitNames = (first) => {
  const m = {}, two = (n) => String(n).padStart(2, "0");
  let n = first;
  for (let d = 1; d <= 40; d++) m[n++] = `어원 DAY ${two(d)}`;
  for (let d = 1; d <= 38; d++) if (d !== 9 && d !== 10) m[n++] = `숙어 DAY ${two(d)}`;
  for (let d = 1; d <= 20; d++) m[n++] = `테마 DAY ${two(d)}`;
  return m;
};
export const VOCA_UNIT_NAMES = { wm_sn: { 51: "STUDY MORE" }, wm_sn26: { 51: "STUDY MORE" }, vocabible: vbUnitNames(62), vocabible_b: vbUnitNames(1) };
export const vocaUnitLabel = (id, lec) => VOCA_UNIT_NAMES[id]?.[Number(lec)] || `${VOCA_UNIT_WORDS[id] || "DAY"} ${lec}`;
const VOCA_RANGE_MARK = /(\d+)\s*[~∼〜～\-–—]\s*(\d+)/g;
// ─── [내신 4차수] 내신 앱 단어 숙제 줄 읽기 ───
// 투두 줄 예: "내신-하남고1-YBM 5~6과 앱 단어 통과" → 5과·6과.
// 교재 이름에 붙은 숫자("하남고1"의 1, "미사중2"의 2)를 단원으로 잘못 읽지 않도록,
// 숫자 바로 뒤가 "과"·"강"이거나 물결표·쉼표로 이어지는 덩어리만 읽는다.
const NAESIN_APP_VOCA_RE = /앱\s*단어/;
const NAESIN_LESSON_RE = /(\d+(?:\s*[~\u223c\u301c\uff5e\-\u2013\u2014]\s*\d+)?(?:\s*,\s*\d+(?:\s*[~\u223c\u301c\uff5e\-\u2013\u2014]\s*\d+)?)*)\s*(?:과|강)/g;
function parseNaesinLessons(text) {
  const head = String(text || "").split(NAESIN_APP_VOCA_RE)[0];
  let last = null, m;
  NAESIN_LESSON_RE.lastIndex = 0;
  while ((m = NAESIN_LESSON_RE.exec(head))) last = m[1];   // 맨 뒤 덩어리 = 진짜 범위
  if (!last) return [];
  const out = [];
  const rest = String(last).replace(VOCA_RANGE_MARK, (whole, a, b) => {
    const s = parseInt(a, 10), e = parseInt(b, 10);
    if (s >= 1 && e >= s && e <= 30 && e - s <= 20) { for (let k = s; k <= e; k++) out.push(k); return " "; }
    return whole;
  });
  (rest.match(/\d+/g) || []).forEach(t => { const v = parseInt(t, 10); if (v >= 1 && v <= 30) out.push(v); });
  return [...new Set(out)].sort((a, b) => a - b);
}
// ─── [0814] 원장앱 교재 이름·별칭으로 단어장 찾기 ───
// 원장앱 "교재 설정"의 교재명과 별칭(줄임말)은 진도 맵(ptree3) 안에 그대로 들어 있다.
// 교재명(또는 별칭)이 위 기본 규칙에 걸리면, 그 교재의 별칭을 전부 같은 단어장으로 등록한다.
// → 원장이 별칭을 새로 넣어도 앱을 다시 고칠 필요가 없다.
// 비교할 때는 띄어쓰기·붙임표를 지운다. "단어-중학-고난도"와 "단어 중학-고난도"를 같은 것으로 본다.
const VOCA_SEP_CHARS = "\\s\\-–—_.·ㆍ・/";
const VOCA_SEP_RE = new RegExp("[" + VOCA_SEP_CHARS + "]+", "g");
const normVocaName = (s) => String(s || "").toLowerCase().replace(VOCA_SEP_RE, "");
// 진도 맵을 훑어 [{ book, key }] 목록을 만든다. key는 띄어쓰기·붙임표를 지운 이름.
export function buildVocaAliasIndex(progressTree) {
  const out = []; const seen = new Set();
  (progressTree?.lanes || []).forEach((l) => (l.nodes || []).forEach((n) => {
    const names = [String(n?.name || ""), ...String(n?.alias || "").split(",")]
      .map(v => String(v).trim()).filter(Boolean);
    if (!names.length) return;
    let book = "";
    for (const nm of names) {
      book = vocaBookForTitle(nm);
      if (book) break;
    }
    if (!book) return;   // 단어장이 아닌 교재(독해·구문·문법)는 건너뛴다
    names.forEach(nm => {
      const key = normVocaName(nm);
      if (key.length < 3) return;   // 너무 짧은 별칭은 엉뚱한 줄에 걸릴 수 있어 쓰지 않는다
      const tag = book + "|" + key;
      if (seen.has(tag)) return;
      seen.add(tag);
      out.push({ book, key });
    });
  }));
  out.sort((a, b) => b.key.length - a.key.length);   // 긴 이름부터 찾는다
  return out;
}
export function findTaskVocaRange(taskItems, aliasIndex) {
  return findTaskVocaAssignment(taskItems, aliasIndex).task;
}

// 범위를 읽은 바로 그 줄을 홈에 전달한다. 같은 DAY 숫자나 교재명으로 별도 숙제를 추측하지 않는다.
export function findTaskVocaAssignment(taskItems, aliasIndex) {
  // ① 숙제검사의 앱 단어 줄만 숙제 시험을 연다. ② 단어 TEST는 학원에서 보는 종이 시험이다.
  const assigned = (taskItems || []).filter(item => (!item?._sourceStep || item._sourceStep==="step1") &&
    (!item?.type || item.type==="hw") && NAESIN_APP_VOCA_RE.test(item?.text || ""));
  for (const item of assigned) {
    const task = regularTask(item.text,aliasIndex);
    if (task) return {task, source:item};
    const lessons = parseNaesinLessons(item.text);
    if (lessons.length) return {task:{ns:true, lessons}, source:item};
  }
  return {task:null};
}

// 단원 묶음을 짧은 글로 — 이어지면 "25~28", 띄엄띄엄이면 "25·27·30"
export function fmtLecRange(lecs) {
  if (!lecs || !lecs.length) return "";
  const contiguous = lecs.every((n, i) => i === 0 || n === lecs[i - 1] + 1);
  if (contiguous && lecs.length > 1) return `${lecs[0]}~${lecs[lecs.length - 1]}`;
  return lecs.join("·");
}
export const guessVocaBooks = (progressTree, videos) => {
  const texts = [];
  (progressTree?.lanes || []).forEach((l) => {
    texts.push(String(l.name || l.label || l.book || ""));
    (l.nodes || []).forEach((n) => texts.push(String(n.label || n.title || n.name || "")));
  });
  (videos || []).forEach((v) => texts.push(String(v.subject || v.bookName || "")));
  // 같은 줄에 26개정이 있으면 22개정까지 열지 않는다. 여러 판이 추정되면 아래에서 실제 배정으로 좁힌다.
  const found = new Set(texts.map(vocaBookForTitle));
  return [...new Set([...masterIds].reverse().concat(VOCA_BOOK_MATCHERS.map(m=>m.id), NEW_WORDMASTER_IDS))].filter(id=>found.has(id));
};

// [259차수] 보카바이블 A권·B권 — "보카바이블"과 "보카바이블 A권"은 A권, "보카바이블 B권"은 B권, 옛 이름 "보카바이블 A·B"는 두 권 모두.
function vocabibleBooks(name) {
  const m = /^(?:단어)?보카바이블(a|b|ab)?권?$/i.exec(normVocaName(String(name || "").normalize("NFKC")));
  return !m ? [] : m[1] === "b" ? ["vocabible_b"] : m[1] === "ab" ? ["vocabible", "vocabible_b"] : ["vocabible"];
}

export function vocaBookForTitle(name) {
  const text = String(name || "").normalize("NFKC").replace(/[-_·]/g, " ")
    .replace(/word\s*master|위마/ig, "워드마스터");
  const bible = vocabibleBooks(text);
  if (bible.length) return bible[0];
  const fresh = wordmasterBook(text);
  if (fresh !== null) return fresh;
  if (/워(드)?\s*마(스터)?.*(?:수능|2000)/.test(text)) {
    // 숙제의 연도 표기와 맞춘다. 제목의 2000은 판본 연도가 아니다.
    const editions = text.replace(/2000/g, " ").matchAll(/20(\d{2})(?!\d)|(\d{2})\s*(?:(?:년(?:도)?\s*)?개정|년판)/g);
    const years = new Set(Array.from(editions, m => m[1] || m[2]));
    return years.size>1 ? "" : masterEditions[[...years][0]||22] || "";
  }
  return VOCA_BOOK_MATCHERS.find(m => m.re.test(text))?.id || "";
}

export const familyOfId=id=>editionFamily(vocaFullLabel(id));
export function assignedEditions(student,drawer,progressTree) {
  const rows=vocaRows(student,progressTree,[],drawer);
  // 진도표는 예전 묶음에서만 사용한다. 새 배정과 다른 옛 영상은 배정 근거가 아니다.
  const map=vocabSelection(student,drawer).families;
  for(const row of rows){
    const family=editionFamily(row.name);
    if(family&&!map.has(family))map.set(family,row);
  }
  return new Map([...map].map(([family,row])=>[family,vocaBookForTitle(row.name)]));
}
export function activeTask(task,editions) {
  const family=familyOfId(task?.book);
  if(!family||!editions.has(family))return task;
  const book=editions.get(family);
  if(!book)return null;
  return book===task.book?task:{...task,book};
}

export function studentShelf({student, studentVideos = [], drawer, progressTree, taskVoca, vocaExtraBook}) {
  const rows = vocaRows(student, progressTree, studentVideos, drawer);
  const assigned = student?.assignedBooks?.vocab;
  const scoped = Array.isArray(assigned) && assigned.length > 0;
  // 배정표가 있는 학생은 전체 진도표가 아닌 자기 교재와 현재 강의로 한정한다.
  // 구버전 묶음과 첫 수업 전(추정할 책이 없음)의 일반 공개 규칙은 그대로 둔다.
  const tree = scoped || rows.length ? { lanes: [{ nodes: rows }] } : progressTree;
  // 같은 교재의 옛 영상 제목은 새 배정이 아니다. ID 없는 강의와 별도 배정은 유지한다.
  const legacy = studentVideos.filter(v => v.areaId !== "vocab" || v.bookId == null ||
    !rows.some(row => String(row.bookId) === String(v.bookId) && vocaBookForTitle(row.name)));
  let ids = guessVocaBooks(tree, legacy);
  // 배정이 없는 학생은 전체 진도표를 보므로, 새 7권은 자기 강의에 있는 것만 남긴다.
  if (!scoped && !rows.length) {
    const mine = guessVocaBooks(null, legacy);
    ids = ids.filter(id => !NEW_WORDMASTER_IDS.includes(id) || mine.includes(id));
  }
  // 보카바이블은 실제 배정 또는 iframe의 회독 조건으로만 열린다. 검색은 배정이 아니다.
  if (scoped) for (const row of rows) {
    if (!assigned.some(id => String(id) === String(row.bookId))) continue;
    for (const id of vocabibleBooks(row.name)) if (!ids.includes(id)) ids.push(id);
  }
  if (scoped || ids.length) {
    for (const id of [taskVoca?.book, vocaExtraBook]) {
      if (id && !/^vocabible/.test(id) && vocaFullLabel(id) && !ids.includes(id)) ids.push(id);
    }
    // 제목을 아직 해석하지 못한 배정도 빈 books(전체 공개)로 넓히지 않는다.
    if (!ids.length) ids.push("toeic_hk");
  }
  const editions=assignedEditions(student,drawer,progressTree);
  // 배정 없는 옛 링크도 숙제, 검색, 진도표 순서로 한 판만 연다.
  for(const id of [taskVoca?.book,vocaExtraBook,...ids]){
    const family=familyOfId(id);
    if(family&&!editions.has(family))editions.set(family,id);
  }
  ids=ids.filter(id=>!familyOfId(id)||editions.get(familyOfId(id))===id);
  if(!ids.length&&scoped)ids.push("toeic_hk");
  // 책장이 전부 열리는 학생에게 새 7권을 숙제로 냈으면 그 책만 더 보여 준다.
  const plus = !ids.length && NEW_WORDMASTER_IDS.includes(taskVoca?.book) ? taskVoca.book : "";
  const allowed = ids.length ? ids : [...VOCA_BOOK_MATCHERS.map(m => m.id), ...(plus ? [plus] : [])];
  return { ids, plus, pictures: vocaPictures(rows, allowed, vocaFullLabel, vocaBookForTitle) };
}
