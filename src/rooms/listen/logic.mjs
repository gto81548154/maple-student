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

// [256차수] 빈칸에 띄어쓰기 없이 붙은 글자($ . , - 등)는 빈칸과 한 덩어리로 묶는다. 줄이 바뀔 때 따로 떨어지지 않게.
export function gluedParts(parts) {
  const after = i => i > 0 && i < parts.length ? /^\S*/.exec(parts[i])[0] : "";
  const rest = i => parts[i].slice(after(i).length);
  const before = i => i >= 0 && i < parts.length - 1 ? /\S*$/.exec(rest(i))[0] : "";
  return parts.map((part, i) => typeof part === "string" ? rest(i).slice(0, rest(i).length - before(i).length)
    : { before: before(i - 1), words: part, after: after(i + 1) });
}

export function readExam(data, examId) {
  if (data.examId !== examId || !data.items?.length) throw new Error("회차를 확인해 주세요");
  const ids = new Set();
  const items = data.items.map(({ no, sentences }) => {
    if (!sentences?.length) throw new Error("문장이 없어요");
    return { no: String(no), sentences: sentences.map(({ id, speaker, start, end, text, answers, say, why }) => {
      if (!id || ids.has(id) || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= end)
        throw new Error("문장 번호와 시각을 확인해 주세요");
      ids.add(id);
      return { id, speaker, start, end, parts: sentenceParts(text, answers), ...(say && why ? { say: String(say), why: String(why) } : {}) };
    }) };
  });
  // [254차수] checked: false = 원장님이 소리와 해설을 아직 확인하지 않은 자료. 학생에게는 안 보인다.
  // [255차수] audio = 빈칸 문장만 모은 소리 파일 이름. 없으면 회차 전체 소리를 쓴다.
  const audio = data.audio || examId;
  if (!/^[a-z0-9_-]+$/i.test(audio)) throw new Error("소리 파일 이름을 확인해 주세요");
  return { title: data.title || examId, page: data.page, checked: data.checked !== false, audio, items };
}

// [254차수] 틀린 번호 → 그 번호의 문장만. 소리가 없는 번호(18번부터)는 뺀다.
export const wrongQuery = numbers => numbers.filter(n => n >= 1 && n <= 17).join(",");

// 마더텅 빨간책 고1·고2(12회)는 두 책의 회차 순서가 같다 — 회차 → 우리 시험 번호
const MOTHER_12 = ["2024-03", "2025-03", "2026-03", "2024-06", "2025-06", "2026-06", "2024-09", "2025-09", "2026-09", "2023-11", "2024-10", "2025-10"];
export const motherExam = (code, round) => (code === "r1" || code === "r2") && MOTHER_12[round - 1] ? MOTHER_12[round - 1] + "-g" + code[1] : "";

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
