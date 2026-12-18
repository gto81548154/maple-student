import {editionSelection} from "./vocaEditions.mjs";
export {editionFamily} from "./vocaEditions.mjs";
import { bookPictures } from "./bookPictures.mjs";
import { fiveLevel } from "./mapleLevels.mjs";

const labels = {
  syntax: "구문", grammar: "문법", vocab: "단어", reading: "독해",
  listening: "듣기", naesin_textbook: "내신 교과서",
};
const titleKey = s => String(s || "").normalize("NFKC").toLowerCase().replace(/[\s_·\-()[\]]/g, "");
const sameId = (a, b) => a.areaId === b.areaId && a.bookId != null && String(a.bookId) === String(b.bookId);

export function pictures(name, area, row) {
  // 정적 표지표는 이름만 받는다. 서버에서 온 주소나 구매 링크를 이미지로 쓰지 않는다.
  const urls = bookPictures({ name }, labels[area] || "독해");
  const src = row?.coverThumb;
  return typeof src === "string" && src.length <= 12288 &&
    /^data:image\/(?:webp|jpeg|png);base64,[a-z0-9+/]+={0,2}$/i.test(src) ? [src, ...urls] : urls;
}

function stage(row) {
  const from = fiveLevel(row?.stage);
  const to = fiveLevel(row?.stageEnd);
  return !from ? "" : (to > from ? from + "~" + to : String(from)) + "단계";
}

export function lectureBooks(videos, drawer = []) {
  const groups = new Map();
  for (const v of videos) {
    const name = v.subject || v.bookName || "기타";
    // 같은 제목이라도 다른 교재 ID이면 따로, 옛 영상은 종전 제목으로 묶는다.
    const key = JSON.stringify([v.areaId || "", String(v.bookId ?? ""), name]);
    if (!groups.has(key)) {
      const rows = drawer.filter(r => sameId(v, r) && titleKey(name) === titleKey(r.name));
      const row = rows.length === 1 ? rows[0] : null;
      groups.set(key, { key, name, videos: [], urls: pictures(name, v.areaId, row), stage: stage(row) });
    }
    groups.get(key).videos.push(v);
  }
  return groups;
}

// 진도표에는 다른 학생의 교재도 있다. 배정된 ID로만 제목을 가져오고
// 강의에만 있는 옛 책은 이미 학생별로 걸러진 강의 제목으로 확인한다.
export function vocabSelection(student,drawer=[]) {
  const ids=student?.assignedBooks?.vocab;
  return editionSelection(Array.isArray(ids)?ids:[],drawer.filter(b=>b.areaId==="vocab"));
}

export function vocaRows(student, progressTree, videos, drawer = []) {
  const ids = student?.assignedBooks?.vocab;
  const wanted = new Set(Array.isArray(ids) ? ids.map(String) : []);
  for (const v of videos) if (v.areaId === "vocab" && v.bookId != null) wanted.add(String(v.bookId));
  const rows = [];
  const nodes = (progressTree?.lanes || []).flatMap(l => l.nodes || []);
  for (const id of wanted) {
    const matches = drawer.filter(b => sameId(b, { areaId: "vocab", bookId: id }));
    const row = matches.length === 1 ? matches[0] :
      nodes.find(n => n.id === "cb_vocab_" + id || sameId(n, { areaId: "vocab", bookId: id }));
    if (row?.name) rows.push(row);
  }
  return rows;
}

export function vocaPictures(rows, ids, label, identify) {
  const meta = {};
  for (const id of ids) {
    const name = label(id);
    if (!name) continue;
    const matches = rows.filter(row => identify(row.name) === id);
    const row = matches.length === 1 ? matches[0] : null;
    meta[id] = { urls: pictures(name, "vocab", row), stage: stage(row) };
  }
  return meta;
}

// 내신 단어는 학교·시험 범위를 마플보카에서 다시 거른다. 원장앱에서 배정한
// 교과서만 후보로 보내고, 교과서가 여러 권이면 단어장과 제목이 같은 한 권만 쓴다.
export function schoolPictures(student, drawer = []) {
  const assigned = student?.assignedBooks?.naesin_textbook;
  if (!Array.isArray(assigned)) return [];
  const allowed = new Set(assigned.map(String));
  return drawer.filter(r => r.areaId === "naesin_textbook" && allowed.has(String(r.bookId)))
    .map(r => ({name:r.name, urls:pictures(r.name, r.areaId, r)}));
}
