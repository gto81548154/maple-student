import { isReviewWord } from "../../domain/vocabReview.mjs";

// 통과만 지시한 한 줄에만 적용한다. 추가 필기·제출이나 다른 지시가 섞이면 원문을 남긴다.
function testOnly(text) {
  const raw = String(text || "").normalize("NFKC");
  const match = /앱\s*단어\s*(?:통과|TEST|테스트)?\s*[.!]?\s*$/i.exec(raw);
  if (!match) return false;
  const head = raw.slice(0,match.index).replace(/(?:→|->)\s*$/, "");
  if (!/(?:\d|과)\s*$/.test(head)) return false;
  return !/[+&;→]|쓰기|쓰고|써\s*오기|오답|제출|필기|수강|풀기|암기|외우|녹음|채점|쪽|페이지|워크북|프린트|독해|문법|강의|해석|정리|사진|재시/.test(head);
}

// 검사 전을 제출 완료로 간주하지 않는다. 완료와 재시는 기존 숙제 판정만 따른다.
export function planHome({ paper, failed, checked, vocab, vocaSource, review, videos, phonics, today }) {
  const redo = [], pending = [], done = [];
  let retryVocab = false;
  for (const item of paper) {
    const sameTest = vocab && item === vocaSource && testOnly(item.text);
    if (failed(item)) {
      if (sameTest) {
        retryVocab = true;
        redo.push({kind:"vocab", item, retry:true});
      } else redo.push({kind:"redo", item});
    } else if (checked(item)) done.push(item);
    else if (!sameTest) pending.push({ kind: "paper", item });
  }
  const tasks = [
    ...(today && review ? [{kind:"review"}] : []),
    ...redo,
    ...(vocab && !retryVocab ? [{kind:"vocab"}] : []),
    ...pending,
    ...videos.filter(v => !v.complete).map(item => ({kind:"video", item})),
    ...(today ? phonics.map(item => ({kind:"phonics", item})) : []),
  ];
  return { tasks, done, pending: pending.length, countable: pending.length + done.length };
}

// 월별 시험에는 손대지 않고, 현재 연습 가능한 낱말만 별도 배열에 담는다.
export function practiceList(months) {
  const time = w => {
    const t = Date.parse(w.firstWrongAt || w.lastWrongAt);
    return Number.isFinite(t) ? t : Infinity;
  };
  return Object.values(months || {}).flatMap(m => Object.values(m?.words || {}))
    .filter(isReviewWord)
    .sort((a,b) => time(a) - time(b));
}

// 교재 탭에서 선택 가능한 책과 같은 배정·중지 조건을 사용한다.
export function reviewBooks(student, drawer) {
  const seen = new Set();
  return drawer.filter(row => {
    if (!row?.omr?.code || !row.omr.count || row.bookId == null) return false;
    const key = row.areaId + "::" + row.bookId;
    const ids = student?.assignedBooks?.[row.areaId];
    if (!Array.isArray(ids) || !ids.some(id => String(id) === String(row.bookId)) ||
        student?.pausedBooks?.includes(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
