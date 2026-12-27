// [252차수] 회차 듣기 — 고른 만큼만 나오고 멈추는 자리
import test from "node:test"; import assert from "node:assert/strict";
import { partOf, playRange, unitName, unitOf } from "../src/domain/toeicSheet.mjs";
const units = []; { let t = 100; for (let n = 1; n <= 31; n++) { units.push([n, 1, t, t + 15]); t += 20; } for (let n = 32; n <= 98; n += 3) { units.push([n, 3, t, t + 70]); t += 78; } }
const of = n => unitOf(units, n);
test("한 문제는 그 문제 소리만", () => {
  assert.deepEqual(playRange(units, "one", 7), { from: of(7)[2], to: of(7)[3] });
  for (const n of [32, 33, 34]) assert.deepEqual(playRange(units, "one", n), { from: of(32)[2], to: of(32)[3] });
  for (let n = 1; n < 100; n++) if (of(n) !== of(n + 1)) assert(playRange(units, "one", n).to < of(n + 1)[2]);
});
test("한 파트는 그 파트 끝에서 멈춘다", () => {
  for (const [first, last, next] of [[1, 6, 7], [7, 31, 32], [32, 70, 71], [71, 100, 0]]) {
    const r = playRange(units, "part", first);
    assert.equal(r.from, of(first)[2]); assert.equal(r.to, of(last)[3]); if (next) assert(r.to < of(next)[2]);
  }
  assert.deepEqual(playRange(units, "part", 40), { from: of(40)[2], to: of(70)[3] });
});
test("전체는 안내 말부터 끝까지, 중간 번호를 골랐으면 거기부터", () => {
  assert.deepEqual(playRange(units, "all", 1), { from: 0, to: Infinity }); assert.deepEqual(playRange(units, "all", 71), { from: of(71)[2], to: Infinity });
});
test("파트와 이름", () => {
  assert.deepEqual([1, 6, 7, 31, 32, 70, 71, 100].map(partOf), [1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(unitName(of(7)), "7번"); assert.equal(unitName(of(33)), "32~34번");
});
