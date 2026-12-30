// 기기와 서버에서 같은 규칙을 쓴다. 서버에는 문장 번호와 학습 상태만 보낸다.
export function listenState(value = {}) {
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const sentence = id => typeof id === "string" && /^(?:[1-9]|1[0-7]|16~17)(?:-[1-9]\d?|[a-z])$/.test(id);
  if (!value || (value.at !== undefined && !count(value.at)) || !count(value.epoch) || !count(value.rev) || !(value.cursor === "" || sentence(value.cursor)) ||
      !value.records || typeof value.records !== "object" || Array.isArray(value.records) ||
      Object.keys(value.records).length > 256) return null;
  const records = {};
  for (const [id, r] of Object.entries(value.records)) {
    if (!sentence(id) || !r || !count(r.plays) || typeof r.seen !== "boolean" || typeof r.done !== "boolean") return null;
    if (r.by !== undefined && (!r.by || typeof r.by !== "object" || Array.isArray(r.by) ||
        Object.entries(r.by).some(([key,n])=>!(/^[a-f0-9]{24}$/).test(key) || !count(n) || !n))) return null;
    const before = legacyCount(r);
    if (before < 0 || before > 2 || (r.first !== undefined &&
        (before !== 1 || typeof r.first !== "string" || !/^[a-f0-9]{32}$/.test(r.first)))) return null;
    records[id] = { plays: r.plays, seen: r.seen, done: r.done, ...(r.first && { first: r.first }), ...(r.by && { by: r.by }) };
  }
  return { epoch: value.epoch, rev: value.rev, cursor: value.cursor, ...(value.at && {at:value.at}), records };
}

// 279까지 기록한 횟수와 280부터 기기별로 누적한 횟수를 구분한다.
function legacyCount(row) {
  return row.plays - Object.values(row.by || {}).reduce((n,v)=>n+v,0);
}

export function mergeListening(a, b) {
  if (a.epoch !== b.epoch) return a.epoch > b.epoch ? a : b;
  const records = { ...a.records };
  for (const [id, r] of Object.entries(b.records)) {
    if (!Object.hasOwn(records, id)) { records[id] = r; continue; }
    const old = records[id], by = { ...old.by };
    for (const [key,n] of Object.entries(r.by || {})) by[key] = Math.max(by[key] || 0, n);
    const double = old.first && r.first && old.first !== r.first;
    const base = double ? 2 : Math.max(legacyCount(old), legacyCount(r));
    const first = base === 1 && (old.first || r.first);
    const plays = base + Object.values(by).reduce((n,v)=>n+v,0);
    records[id] = { plays, seen: !!(old.seen || r.seen), done: !!(old.done || r.done),
      ...(first && { first }), ...(Object.keys(by).length && {by}) };
  }
  const last = (a.at||0)===(b.at||0) ? (b.rev >= a.rev ? b : a) : (a.at||0) > (b.at||0) ? a : b;
  return { ...(b.rev >= a.rev ? b : a), cursor:last.cursor, ...(last.at && {at:last.at}), records };
}
