// 검사 전을 제출 완료로 간주하지 않는다. 완료와 재시는 기존 숙제 판정만 따른다.
export function planHome({ paper, failed, checked, vocab, review, videos, phonics, today }) {
  const redo = [], pending = [], done = [];
  for (const item of paper) {
    if (failed(item)) redo.push({ kind: "redo", item });
    else if (checked(item)) done.push(item);
    else pending.push({ kind: "paper", item });
  }
  const tasks = [
    ...(today && review ? [{kind:"review"}] : []),
    ...redo,
    ...(vocab ? [{kind:"vocab"}] : []),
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
    .filter(w => w && (w.status || "active") === "active" && Array.isArray(w.correctAnswers) && w.correctAnswers.length)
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
