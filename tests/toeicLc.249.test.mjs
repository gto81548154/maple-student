// [249차수] LC 5문제 — 문제 고르기·기록·자리표 검사
import test from "node:test"; import assert from "node:assert/strict";
import { addLcResult, emptyLcLog, lcDay, lcWeek, pickToeicLc, readLcLog, toeicLcBank, toeicLcOk, toeicLcStats } from "../src/domain/toeicLc.mjs";
const row = () => { let t = 100; const units = [];
  for (let n = 1; n <= 31; n++) { units.push([n, 1, t, t + 15]); t += 20; }
  for (let n = 32; n <= 98; n += 3) { units.push([n, 3, t, t + 70]); t += 78; }
  return { dur: t, units, p2: units.slice(6, 31).map(u => [1, 3, 5, 6, 8, 9, 11, 13].map(x => u[2] + x)), a: "ABCAB".repeat(5) }; };
const data = { version: 1, tests: Object.fromEntries(["v1-lc-01", "v3-lc-01", "v3-lc-02", "v2-lc-10"].map(id => [id, row()])) };
const bank = toeicLcBank(data);

test("자리표 모양이 틀리면 쓰지 않는다", () => {
  assert(toeicLcOk(data));
  for (const bad of [null, {}, { version: 2, tests: data.tests }, { version: 1, tests: {} },
    { version: 1, tests: { "v3-lc-01": { ...row(), a: "D".repeat(25) } } }, { version: 1, tests: { "v3-lc-01": { ...row(), units: row().units.slice(1) } } },
    { version: 1, tests: { "v3-lc-01": { ...row(), p2: row().p2.map(p => [...p].reverse()) } } }]) assert(!toeicLcOk(bad));
});
test("3권 TEST 01의 7번부터, 3→2→1권 차례로 푼다", () => {
  assert.equal(bank.length, 100);
  assert.deepEqual(pickToeicLc(bank, emptyLcLog()).map(q => q.id), [7, 8, 9, 10, 11].map(n => "v3-t01-0" + String(n).padStart(2, "0")));
  assert.deepEqual([bank[25], bank[50], bank[75]].map(q => q.test), ["v3-lc-02", "v2-lc-10", "v1-lc-01"]);
  const q = bank[0], u = data.tests["v3-lc-01"].units[6];
  assert.deepEqual([q.n, q.from, q.to, q.a], [7, u[2], u[3], "A"]);
  for (const k of ["q", "A", "B", "C"]) assert(q.parts[k][0] >= q.from && q.parts[k][1] <= q.to && q.parts[k][0] < q.parts[k][1]);
});
test("틀린 문제만 다시 나오고, 맞히면 빠진다", () => {
  let log = emptyLcLog(); const at = m => new Date(Date.UTC(2026, 11, 27, 1, m));
  bank.slice(0, 5).forEach((q, i) => { log = addLcResult(log, q.id, i % 2 === 0, at(i)); });
  assert.deepEqual(toeicLcStats(log), { done: 5, wrongNow: 2 });
  assert.deepEqual(pickToeicLc(bank, log, "wrong").map(q => q.id), [bank[1].id, bank[3].id]);
  assert.equal(pickToeicLc(bank, log)[0].id, bank[5].id);
  log = addLcResult(log, bank[1].id, true, at(9));
  assert.deepEqual(pickToeicLc(bank, log, "wrong").map(q => q.id), [bank[3].id]);
  assert.deepEqual(log.q[bank[1].id].r + "/" + log.q[bank[1].id].w, "1/1");
  assert.deepEqual(log.days["2026-12-27"], { n: 6, ok: 4 });
});
test("다 풀면 적게 맞힌 문제부터 다시", () => {
  let log = emptyLcLog(); bank.forEach((q, i) => { log = addLcResult(log, q.id, i !== 40); });
  assert.equal(pickToeicLc(bank, log)[0].id, bank[40].id); assert.equal(pickToeicLc(bank, log).length, 5);
});
test("날짜는 한국 시각, 최근 7일만", () => {
  assert.equal(lcDay(new Date("2026-12-26T15:30:00Z")), "2026-12-27");
  const now = new Date("2026-12-27T03:00:00Z"), log = { q: {}, days: { "2026-12-27": { n: 5, ok: 3 }, "2026-12-26": { n: 5, ok: 5 }, "2026-12-21": { n: 1, ok: 0 }, "2026-12-20": { n: 9, ok: 9 } } };
  assert.deepEqual(lcWeek(log, now).map(d => [d.label, d.n]), [["오늘", 5], ["어제", 5], ["월요일", 1]]);
});
test("깨진 기록은 버리고 멀쩡한 것만 읽는다", () => {
  for (const raw of [null, "", "{", "[]", "3"]) assert.deepEqual(readLcLog(raw), emptyLcLog());
  const good = addLcResult(emptyLcLog(), "v3-t01-007", true, new Date("2026-12-27T03:00:00Z"));
  assert.deepEqual(readLcLog(JSON.stringify({ q: { ...good.q, "v9-t01-007": { last: "O" }, "v3-t01-032": { last: "O" }, "v3-t01-008": { last: "?" } }, days: { ...good.days, x: { n: 3 } } })), good);
});
