// 마플보카는 한 단원을 다 고른 뒤에만 저장한다. 10개 미만인 단원은 저장된 개수가 목표다.
export function teacherWordTask(hw) {
  const range = Array.isArray(hw?.range) ? hw.range : [];
  if (!range.length) return null;
  const pick = hw.mode === "pick";
  if (!pick) return {pick, done: !!hw.done, range};
  const goal = Number(hw.pickGoal) > 0 ? Number(hw.pickGoal) : 10;
  let saved = 0, left = 0;
  for (const unit of range) {
    const n = Number(hw.picked?.[unit]);
    if (n > 0) saved += n;
    else left += goal;
  }
  return {pick, range, total: saved + left, saved, left, done: hw.pickDone ?? (left === 0)};
}

export function staffItems(session) {
  return ["always", "today"].flatMap(sec =>
    (session?.sections?.[sec] || []).map(item => ({...item, sec})));
}
