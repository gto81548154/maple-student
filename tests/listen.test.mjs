import test from "node:test";
import assert from "node:assert/strict";
import { emptyRecord, gluedParts, motherExam, progressKey, readExam, selectItems, sentenceParts, updateRecord, wrongQuery } from "../src/rooms/listen/logic.mjs";
import { fileUrl } from "../src/rooms/listen/files.mjs";

test("빈칸 덩어리 순서와 단어별 칸을 맞춘다", () => {
  assert.deepEqual(sentenceParts("____ ____ or ____, please.", ["blue chalk", "paper"]),
    [["blue", "chalk"], " or ", ["paper"], ", please."]);
  assert.throws(() => sentenceParts("____ ____.", ["chalk"]));
  assert.throws(() => sentenceParts("____.", ["chalk", "paper"]));
});

test("빈칸에 붙은 $와 마침표는 빈칸과 한 덩어리다", () => {
  const glue = (text, answers) => gluedParts(sentenceParts(text, answers));
  assert.deepEqual(glue("It's $____, not (____ ____).", ["15", "too much"]),
    ["It's ", { before: "$", words: ["15"], after: "," }, " not ", { before: "(", words: ["too", "much"], after: ")." }, ""]);
  assert.deepEqual(glue("____-____ door", ["heart", "shaped"]),
    [{ before: "", words: ["heart"], after: "-" }, "", { before: "", words: ["shaped"], after: "" }, " door"]);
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

test("정답 전후 무제한 듣기와 완료", () => {
  const twice = updateRecord(updateRecord(emptyRecord, "play"), "play");
  assert.equal(updateRecord(twice, "play").plays, 3);
  assert.equal(updateRecord(updateRecord(twice, "reveal"), "play").plays, 3);
  assert.deepEqual(updateRecord(twice, "reveal"), { plays: 2, seen: true, done: true });
});

test("기록은 학생과 회차를 모두 구별한다", () => {
  assert.notEqual(progressKey("a", "b:c"), progressKey("a:b", "c"));
  assert.notEqual(progressKey("a", "first"), progressKey("a", "second"));
  assert.notEqual(progressKey("a", "first"), progressKey("b", "first"));
});

test("[254차수] 틀린 번호만 고르고 독해 번호는 뺀다", () => {
  const items = ["1", "3", "7", "9", "16~17"].map(no => ({ no })), pick = wrong => selectItems(items, wrongQuery(wrong)).map(q => q.no);
  assert.deepEqual(pick([3, 7, 9, 24]), ["3", "7", "9"]);
  assert.deepEqual(pick([17, 30]), ["16~17"]);
  assert.equal(wrongQuery([18, 45, 0]), "");
});

test("[254차수] 확인 전 자료는 표시가 남고, 발음 해설은 둘 다 있을 때만 붙는다", () => {
  const s = { id: "a", speaker: "M", text: "____!", answers: ["Hello"], start: 2, end: 5 }, exam = more => readExam({ examId: "x", items: [{ no: "1", sentences: [{ ...s, ...more }] }], ...(more?.data || {}) }, "x");
  assert.equal(exam().checked, true); assert.equal(exam({ data: { checked: false } }).checked, false);
  assert.equal(exam({ say: "헐로우" }).items[0].sentences[0].say, undefined);
  assert.equal(exam({ say: "헐로우", why: "까닭" }).items[0].sentences[0].why, "까닭");
});

test("[254차수] 마더텅 고1·고2 회차를 시험으로 바꾼다", () => {
  assert.deepEqual([["r1", 1], ["r2", 2], ["r1", 10], ["r2", 11]].map(a => motherExam(...a)), ["2024-03-g1", "2025-03-g2", "2023-11-g1", "2024-10-g2"]);
  for (const a of [["r3", 1], ["r1", 0], ["r1", 13], ["m1", 1], [undefined, 1]]) assert.equal(motherExam(...a), "");
});

test("빈칸 문장만 모은 소리 파일을 쓰고, 이름이 이상하면 열지 않는다", () => {
  const data = more => ({ examId: "2025-03-g1", items: [{ no: "6", sentences: [{ id: "6-3", speaker: "M", text: "It's $____ for ____, ____ off.", answers: ["15", "adults", "10%"], start: 1, end: 2 }] }], ...more });
  assert.equal(readExam(data({ audio: "2025-03-g1-clips" }), "2025-03-g1").audio, "2025-03-g1-clips");
  assert.equal(readExam(data(), "2025-03-g1").audio, "2025-03-g1");
  assert.throws(() => readExam(data({ audio: "../other" }), "2025-03-g1"));
  assert.deepEqual(readExam(data(), "2025-03-g1").items[0].sentences[0].parts, ["It's $", ["15"], " for ", ["adults"], ", ", ["10%"], " off."]);
  assert.equal(fileUrl("https://x.invalid", "2025-03-g1-clips", ".mp3"), "https://x.invalid/files/mock-audio/2025-03-g1-clips.mp3");
});

import { listenState, mergeListening } from "../src/rooms/listen/progressSync.mjs";
test("기기별 누적·재전송·기존 2회와 늦은 재생 위치",()=>{
  const old={epoch:0,rev:8,cursor:"6-1",records:{"6-1":{plays:2,seen:true,done:true}}};
  const on=(id,n,at,cursor)=>({...old,at,cursor,records:{"6-1":{plays:n+2,seen:true,done:true,by:{[id.repeat(24)]:n}}}});
  const a=on("a",15,5,"6-1"), b=on("b",7,9,"14-2");
  for(const pair of [[a,b],[b,a]]) {
    const merged=mergeListening(...pair);
    assert.equal(merged.records["6-1"].plays,24);
    for(const stale of [a,b,old]) assert.deepEqual(mergeListening(merged,stale),merged);
    assert.equal(merged.cursor,"14-2");
    assert.deepEqual(listenState(merged),merged);
  }
});
