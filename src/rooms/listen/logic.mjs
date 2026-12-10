// 자료의 단어 수와 빈칸 수가 어긋나면 잘못된 답을 보여 주지 않는다.
export function sentenceParts(text, answers) {
  let group = 0;
  const parts = text.split(/(____(?:\s+____)*)/g).filter(Boolean).map(part => {
    if (!part.startsWith("____")) return part;
    const words = answers[group++]?.trim().split(/\s+/);
    if (!words?.[0] || words.length !== part.split(/\s+/).length) throw new Error("빈칸 수를 확인해 주세요");
    return words;
  });
  if (!group || group !== answers.length) throw new Error("빈칸 정답을 확인해 주세요");
  return parts;
}

export function readExam(data, examId) {
  if (data.examId !== examId || !data.items?.length) throw new Error("회차를 확인해 주세요");
  const ids = new Set();
  const items = data.items.map(({ no, sentences }) => {
    if (!sentences?.length) throw new Error("문장이 없어요");
    return { no: String(no), sentences: sentences.map(({ id, speaker, start, end, text, answers }) => {
      if (!id || ids.has(id) || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= end)
        throw new Error("문장 번호와 시각을 확인해 주세요");
      ids.add(id);
      return { id, speaker, start, end, parts: sentenceParts(text, answers) };
    }) };
  });
  return { title: data.title || examId, page: data.page, items };
}

function range(value) {
  const match = /^(\d{1,2})(?:~(\d{1,2}))?$/.exec(value.trim());
  return match ? [Number(match[1]), Number(match[2] || match[1])] : null;
}

export function selectItems(items, query) {
  if (query == null) return items;
  const requested = query.split(",").map(range).filter(Boolean);
  return items.filter(({ no }) => {
    const bounds = range(no);
    return bounds && requested.some(([lo, hi]) => lo <= hi && lo <= bounds[1] && bounds[0] <= hi);
  });
}

export const progressKey = (studentId, examId) => "maple_listen:" + encodeURIComponent(studentId) + ":" + encodeURIComponent(examId);
export const emptyRecord = { plays: 0, seen: false, done: false };

export function updateRecord(record = emptyRecord, action) {
  switch (action) {
    case "play": return record.plays >= 2 ? record : { ...record, plays: record.plays + 1 };
    case "reveal": return { ...record, seen: true, done: true };
    default: throw new Error("알 수 없는 기록이에요");
  }
}
