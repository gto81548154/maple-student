// 원장앱과 학생·선생님앱이 같은 기록에서 같은 문구를 만든다. 수업·출결 저장에는 쓰지 않는다.
export function holidayLabel(value) {
  if (!value) return "";
  const name = typeof value === "string" ? value : value.name;
  return /학원\s*방학/.test(name || "") ? "학원방학" : "휴원";
}

const sameStudent = (a, b) => a?.studentId != null && String(a.studentId) === String(b.studentId);
export function movedTo(hidden, rows = []) {
  if (!hidden?.isHidden) return null;
  return rows.find(m => sameStudent(m, hidden) && !m.isHidden && m.date && m.date !== hidden.date &&
    (hidden.pairId ? m.pairId === hidden.pairId : m.originalDate === hidden.date)) || null;
}

export function lessonLabel(m, rows = []) {
  if (!m) return "";
  if (m.isHidden) return movedTo(m, rows) ? "수업 이동" : "";
  // 추가 보강을 다시 옮긴 경우(supMoved)는 정규 수업의 날짜 이동과 구별한다.
  if (!m.supMoved && m.originalDate !== m.date &&
      (m.pairId || (m.originalDate && rows.some(x => sameStudent(x, m) && x.isHidden && x.date === m.originalDate)))) return "수업 이동";
  if (m.isOverride || m.mkType === "change") return "시간 변경";
  if (m.isJikbo || m.jikbo || m.jikboSchedule ||
      [m.kind, m.mkKind, m.type, m.source, m.badge, m.label].some(v => /jikbo|직보/i.test(v || ""))) return "직전보충";
  return "보강";
}
