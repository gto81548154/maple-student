// [250차수] 회차 화면 — 지금 번호 찾기·문제지 옮기기·답 고른 뒤 넘어가기
import test from "node:test"; import assert from "node:assert/strict";
import { columnLeft, nextNumber, partStarts, resumeAt, sheetScroll, sheetZoom, toeicSheetOk, unitAt, unitOf } from "../src/domain/toeicSheet.mjs";
const units = []; { let t = 100; for (let n = 1; n <= 31; n++) { units.push([n, 1, t, t + 15]); t += 20; } for (let n = 32; n <= 98; n += 3) { units.push([n, 3, t, t + 70]); t += 78; } }
test("듣는 초로 지금 문제를 찾는다", () => {
  assert.equal(unitAt(units, 0), -1); assert.equal(unitAt(units, 99), -1);
  assert.equal(units[unitAt(units, 100)][0], 1); assert.equal(units[unitAt(units, 118)][0], 1); assert.equal(units[unitAt(units, 120)][0], 2);
  assert.equal(units[unitAt(units, 99999)][0], 98);
  assert.equal(unitOf(units, 34)[0], 32); assert.equal(unitOf(units, 35)[0], 35); assert.equal(unitOf(units, 100)[0], 98); assert.equal(unitOf(units, 7)[0], 7);
  assert.deepEqual(partStarts(units), [1, 7, 32, 71].map(n => unitOf(units, n)[2]));
});
test("끝까지 들은 회차는 처음부터, 듣던 회차는 그 자리부터", () => {
  assert.equal(resumeAt(144, 2730), 144); assert.equal(resumeAt(2730, 2730), 0); assert.equal(resumeAt(2725, 2730), 0);
  assert.equal(resumeAt(3, 2730), 0); assert.equal(resumeAt(undefined, 2730), 0); assert.equal(resumeAt(144, 0), 0);
});
test("답을 고르면 다음 번호로, 듣는 중에는 그 묶음 안에서만", () => {
  assert.equal(nextNumber(101, 200), 102); assert.equal(nextNumber(200, 200), 200);
  assert.equal(nextNumber(32, 100, [32, 3]), 33); assert.equal(nextNumber(34, 100, [32, 3]), 34); assert.equal(nextNumber(7, 100, [7, 1]), 7);
});
test("좁은 화면은 한 단씩 크게, 넓은 화면은 한 쪽 그대로", () => {
  assert.equal(sheetZoom("lc", 5, 390), 1); assert.equal(sheetZoom("lc", 31, 390), 1); assert(sheetZoom("lc", 32, 390) > 2);
  assert(sheetZoom("rc", 101, 390) > 2); assert(sheetZoom("rc", 150, 390) < 2); assert.equal(sheetZoom("rc", 101, 768), 1);
});
test("문제지는 그 번호가 보이게 옮기고 종이 밖으로 나가지 않는다", () => {
  const spots = [[7, 0, 230], [7, 0, 330], [7, 0, 430], [7, 1, 230], [8, 0, 700], [8, 0, 950]], view = { boxW: 390, boxH: 574, pageW: 897, pageH: 1217 };
  assert.deepEqual(sheetScroll(spots, 0, view), { top: 0, left: columnLeft(0, view) });            // 단의 첫 문제 = 위의 안내·그림까지
  assert(Math.abs(sheetScroll(spots, 1, view).top - (.33 * 1217 - 14)) < 1);
  assert.equal(sheetScroll(spots, 3, view).left, columnLeft(1, view)); assert(columnLeft(1, view) > columnLeft(0, view));
  assert(sheetScroll(spots, 4, view).top > 0); assert.equal(sheetScroll(spots, 5, view).top, 1217 - 574);
  assert.deepEqual(sheetScroll(spots, 3, { boxW: 800, boxH: 900, pageW: 800, pageH: 1085 }), { top: 0, left: 0 });
});
test("자리표 모양이 틀리면 쓰지 않는다", () => {
  const good = { version: 1, tests: { "v3-lc-01": Array(100).fill([7, 0, 230]) } };
  assert(toeicSheetOk(good));
  for (const bad of [null, {}, { version: 1, tests: {} }, { version: 1, tests: { a: Array(99).fill([7, 0, 1]) } }, { version: 1, tests: { a: Array(100).fill([0, 0, 1]) } }, { version: 1, tests: { a: Array(100).fill([1, 2, 1]) } }]) assert(!toeicSheetOk(bad));
});
