// 기기와 서버에서 같은 규칙을 쓴다. 서버에는 문장 번호와 학습 상태만 보낸다.
export function listenState(value = {}) {
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const sentence = id => typeof id === "string" && /^(?:[1-9]|1[0-7]|16~17)(?:-[1-9]\d?|[a-z])$/.test(id);
  if (!value || !count(value.epoch) || !count(value.rev) || !(value.cursor === "" || sentence(value.cursor)) ||
      !value.records || typeof value.records !== "object" || Array.isArray(value.records) ||
      Object.keys(value.records).length > 256) return null;
  const records = {};
  for (const [id, r] of Object.entries(value.records)) {
    if (!sentence(id) || !r || !count(r.plays) || r.plays > 2 || typeof r.seen !== "boolean" ||
        typeof r.done !== "boolean" || (r.first !== undefined &&
          (r.plays !== 1 || typeof r.first !== "string" || !/^[a-f0-9]{32}$/.test(r.first)))) return null;
    records[id] = { plays: r.plays, seen: r.seen, done: r.done, ...(r.first && { first: r.first }) };
  }
  return { epoch: value.epoch, rev: value.rev, cursor: value.cursor, records };
}

export function mergeListening(a, b) {
  // 초기화 전 기기의 미전송 기록은 다시 합치지 않는다.
  if (a.epoch !== b.epoch) return a.epoch > b.epoch ? a : b;
  const records = { ...a.records };
  for (const [id, r] of Object.entries(b.records)) {
    if (!Object.hasOwn(records, id)) { records[id] = r; continue; }
    const old = records[id];
    // 첫 재생에만 임의 번호를 붙인다. 두 기기에서 각각 한 번 들은 경우만 합산한다.
    const double = old.first && r.first && old.first !== r.first;
    const plays = double ? 2 : Math.max(old.plays, r.plays);
    const first = plays === 1 && (old.first || r.first);
    records[id] = { plays, seen: !!(old.seen || r.seen), done: !!(old.done || r.done), ...(first && { first }) };
  }
  return { ...(b.rev >= a.rev ? b : a), records };
}
