// [249차수] LC 짧게 듣기 — 파트2를 5문제씩. 음원은 자르지 않고, 문제마다 "몇 초부터 몇 초까지"만 적은 표(R2 toeic/lc.json)로 튼다.
//   units = [첫 번호, 문제 수, 시작, 끝](파트1·2는 한 문제씩, 파트3·4는 세 문제 한 묶음), p2 = 7~31번의 [질문 시작·끝, A 시작·끝, B 시작·끝, C 시작·끝], a = 7~31번 정답.
//   기록은 이 기기에만 둔다(원장 결정 12-27). 서버에 두는 것은 다음에 서버를 고칠 때 같이 한다.
import { TOEIC_BOOKS } from "./toeicP5.mjs";
const pad = (n, size = 2) => String(n).padStart(size, "0");

export function toeicLcOk(data) {
  const tests = data && data.version === 1 && data.tests;
  return !!tests && Object.keys(tests).length > 0 && Object.entries(tests).every(([id, t]) => /^v[1-4]-lc-(0[1-9]|10)$/.test(id)
    && Array.isArray(t.units) && t.units.length === 54 && t.units.every(u => u.length === 4 && u[2] >= 0 && u[3] > u[2])
    && Array.isArray(t.p2) && t.p2.length === 25 && t.p2.every(p => p.length === 8 && p.every((x, i) => i === 0 || x > p[i - 1]))
    && /^[ABC]{25}$/.test(t.a));
}
// 파트2 1,000문제 — 푸는 차례(3→2→1→4권, TEST 01부터, 7번부터)대로 늘어놓는다.
export function toeicLcBank(data) {
  const out = [];
  for (const v of TOEIC_BOOKS) for (let t = 1; t <= 10; t++) {
    const test = `v${v}-lc-${pad(t)}`, row = data.tests[test];
    if (!row) continue;
    for (let i = 0; i < 25; i++) {
      const n = 7 + i, unit = row.units.find(u => u[0] === n), p = row.p2[i];
      out.push({ id: `v${v}-t${pad(t)}-${pad(n, 3)}`, test, v, t, n, from: unit[2], to: unit[3], a: row.a[i],
        parts: { q: [p[0], p[1]], A: [p[2], p[3]], B: [p[4], p[5]], C: [p[6], p[7]] } });
    }
  }
  return out;
}
export const emptyLcLog = () => ({ q: {}, days: {} });
const count = n => (Number.isSafeInteger(n) && n > 0 ? n : 0);
// 기기에서 읽은 기록이 깨져 있어도 화면이 멈추지 않게 모양을 맞춘다.
export function readLcLog(raw) {
  const out = emptyLcLog();
  let log = null;
  try { log = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { /* 깨진 기록은 빈 기록으로 */ }
  if (!log || typeof log !== "object") return out;
  for (const [id, r] of Object.entries(log.q || {})) if (/^v[1-4]-t(0[1-9]|10)-0(0[7-9]|[12]\d|3[01])$/.test(id) && r && (r.last === "O" || r.last === "X"))
    out.q[id] = { r: count(r.r), w: count(r.w), last: r.last, at: String(r.at || "") };
  for (const [day, d] of Object.entries(log.days || {})) if (/^\d{4}-\d\d-\d\d$/.test(day) && d && count(d.n)) out.days[day] = { n: count(d.n), ok: Math.min(count(d.ok), count(d.n)) };
  return out;
}
export function addLcResult(log, id, ok, now = new Date()) {
  const cur = log.q[id] || { r: 0, w: 0 }, day = lcDay(now), d = log.days[day] || { n: 0, ok: 0 };
  return {
    q: { ...log.q, [id]: { r: cur.r + (ok ? 1 : 0), w: cur.w + (ok ? 0 : 1), last: ok ? "O" : "X", at: now.toISOString() } },
    days: { ...log.days, [day]: { n: d.n + 1, ok: d.ok + (ok ? 1 : 0) } },
  };
}
export const lcDay = (now = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(now);
// practice = 안 푼 것 차례대로, 다 풀었으면 적게 맞힌 것부터 · wrong = 마지막에 틀린 것만(오래된 것부터)
export function pickToeicLc(bank, log, mode = "practice", size = 5) {
  if (mode === "wrong") return bank.filter(q => log.q[q.id]?.last === "X").sort((a, b) => log.q[a.id].at.localeCompare(log.q[b.id].at)).slice(0, size);
  const fresh = bank.filter(q => !log.q[q.id]);
  if (fresh.length) return fresh.slice(0, size);
  return bank.map((q, i) => [q, i]).sort((a, b) => log.q[a[0].id].r - log.q[b[0].id].r || a[1] - b[1]).slice(0, size).map(x => x[0]);
}
export function toeicLcStats(log) {
  const rows = Object.values(log.q);
  return { done: rows.length, wrongNow: rows.filter(r => r.last === "X").length };
}
// 최근 7일 가운데 푼 날만, 새 날부터.
export function lcWeek(log, now = new Date()) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const at = new Date(now.getTime() - i * 86400000), day = lcDay(at), d = log.days[day];
    if (d) out.push({ day, label: i === 0 ? "오늘" : i === 1 ? "어제" : new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", weekday: "long" }).format(at), ...d });
  }
  return out;
}
