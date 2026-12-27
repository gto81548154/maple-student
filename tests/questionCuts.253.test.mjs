// [253차수] 모의고사 문제별 자리표
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { lengthRatio, questionCuts, questionNo } from "../src/rooms/listen/questions.mjs";
const ids = [...fs.readFileSync(new URL("../src/rooms/listen/questions.mjs", import.meta.url), "utf8").matchAll(/^ {2}"(\d{4}-\d\d-g\d)"/gm)].map(m => m[1]);
test("회차마다 16묶음이 겹치지 않고 순서대로", () => {
  assert.equal(ids.length, 31);
  for (const id of ids) {
    const { dur, items } = questionCuts(id); let end = 0;
    assert.deepEqual(items.map(q => q.no), [...Array.from({ length: 15 }, (_, i) => String(i + 1)), "16~17"]);
    for (const q of items) { assert(q.from > end + 5 && q.to - q.from > 14 && q.to - q.from < 245, id + " " + q.no); end = q.to; }
    assert(end < dur);
  }
});
test("없는 회차·번호는 쓰지 않는다", () => {
  for (const id of ["2020-01-g1", "", undefined, "toString"]) assert.equal(questionCuts(id), null);
  assert.deepEqual([1, 15, 16, 17, 18, 0].map(questionNo), ["1", "15", "16~17", "16~17", "", ""]);
});
test("브라우저가 어림한 길이에 맞추고, 다른 음원이면 쓰지 않는다", () => {
  assert(Math.abs(lengthRatio({ dur: 1407.1 }, 1407.06) - 1) < .0001);
  assert(Math.abs(1159.9 * lengthRatio({ dur: 1413.5 }, 1410.3) - 1157.27) < .02);   // 2025년 3월 고1 15번 — 크롬에서 잰 자리
  for (const other of [1477.2, 900, NaN, Infinity, 0]) assert.equal(lengthRatio({ dur: 1407.1 }, other), 0);
});
