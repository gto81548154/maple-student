import test from "node:test";
import assert from "node:assert/strict";
import { emptyRecord, progressKey, readExam, selectItems, sentenceParts, updateRecord } from "../src/rooms/listen/logic.mjs";

test("빈칸 덩어리 순서와 단어별 칸을 맞춘다", () => {
  assert.deepEqual(sentenceParts("____ ____ or ____, please.", ["blue chalk", "paper"]),
    [["blue", "chalk"], " or ", ["paper"], ", please."]);
  assert.throws(() => sentenceParts("____ ____.", ["chalk"]));
  assert.throws(() => sentenceParts("____.", ["chalk", "paper"]));
});

test("번호 필터는 원래 순서와 묶음을 보존한다", () => {
  const items = ["01", "03", "07", "16~17"].map(no => ({ no }));
  const numbers = q => selectItems(items, q).map(item => item.no);
  assert.deepEqual(numbers("7,03,3"), ["03", "07"]);
  for (const q of ["16", "17", "16~17", "16,17"]) assert.deepEqual(numbers(q), ["16~17"]);
  assert.deepEqual(numbers(""), []);
  assert.deepEqual(numbers("18"), []);
  assert.deepEqual(selectItems(items, null), items);
});

test("두 번째 방송 시각은 쓰지 않는다", () => {
  const s = { id: "a", speaker: "W (여자)", text: "____!", answers: ["Hello"], start: 2, end: 5, start2: 9, end2: 12 };
  const data = { examId: "practice", items: [{ no: "16~17", sentences: [s] }] };
  const [clip] = readExam(data, "practice").items[0].sentences;
  assert.deepEqual([clip.start, clip.end], [2, 5]);
  assert.throws(() => readExam(data, "other"));
});

test("두 번 듣고 잠기며 정답을 보면 완료가 남는다", () => {
  const twice = updateRecord(updateRecord(emptyRecord, "play"), "play");
  assert.equal(updateRecord(twice, "play"), twice);
  assert.deepEqual(updateRecord(twice, "reveal"), { plays: 2, seen: true, done: true });
});

test("기록은 학생과 회차를 모두 구별한다", () => {
  assert.notEqual(progressKey("a", "b:c"), progressKey("a:b", "c"));
  assert.notEqual(progressKey("a", "first"), progressKey("a", "second"));
  assert.notEqual(progressKey("a", "first"), progressKey("b", "first"));
});
