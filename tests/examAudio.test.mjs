import test from "node:test";
import assert from "node:assert/strict";
import { fetchExamAudio, fileUrl, needsPrivateAudio, publicAudioUrl } from "../src/rooms/listen/files.mjs";

const origin = "https://sync.invalid";
const rounds = ["2025-03-g1", "2025-09-g2", "2025-11-g3"];
const headers = { "Content-Type": "audio/mpeg" };

test("시험과 받아쓰기에서 세 회차의 공개 MP3와 예전 저장 주소를 차단한다", () => {
  for (const id of rounds) {
    assert.ok(needsPrivateAudio(id));
    assert.equal(fileUrl(origin, id, ".mp3"), null);
    assert.equal(publicAudioUrl(origin, id), null);
    assert.equal(publicAudioUrl(origin, id, "/other/old.mp3"), null);
    assert.equal(publicAudioUrl(origin, "other", "/files/mock-audio/" + id + ".mp3?v=1"), null);
    assert.equal(fileUrl(origin, id, ".dictation.json"), origin + "/files/mock-audio/" + id + ".dictation.json");
  }
});

test("다른 회차의 기본 주소와 별도 음원은 유지한다", () => {
  assert.equal(publicAudioUrl(origin, "2024-11-g3"), origin + "/files/mock-audio/2024-11-g3.mp3");
  assert.equal(publicAudioUrl(origin, "2025-09-g1", "/files/custom.mp3"), origin + "/files/custom.mp3");
  assert.equal(publicAudioUrl(origin, "../other"), null);
});

test("학생 번호와 개인 또는 공용 키는 인증 요청 본문에만 넣는다", async ctx => {
  const signal = new AbortController().signal;
  const send = ctx.mock.method(globalThis, "fetch", async () => new Response("test", { headers }));
  for (const roundId of rounds) for (const t of ["example", "tab_example"]) {
    const blob = await fetchExamAudio(origin, "student", t, roundId, signal);
    assert.ok(blob instanceof Blob);
    assert.equal(await blob.text(), "test");
    const [url, options] = send.mock.calls.at(-1).arguments;
    assert.equal(url, origin + "/exam70/listen");
    assert.deepEqual(options, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "student", t, roundId }), signal,
      credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", redirect: "error",
    });
  }
  assert.equal(send.mock.callCount(), 6);
});

test("접속 정보가 없거나 지정하지 않은 회차면 보내지 않는다", async ctx => {
  const send = ctx.mock.method(globalThis, "fetch", async () => {});
  for (const args of [["", "s", "t", rounds[0]], [origin, "", "t", rounds[0]],
    [origin, "s", "", rounds[0]], [origin, "s", "t", "other"]]) {
    await assert.rejects(fetchExamAudio(...args));
  }
  assert.equal(send.mock.callCount(), 0);
});

test("인증 실패, 부분 응답, 잘못된 형식, 빈 파일, 통신 및 본문 오류에 자동 대체가 없다", async ctx => {
  const invalid = [
    ...[401, 403, 404, 503, 206].map(status => new Response("test", { status, headers })),
    Response.json({ success: false }), new Response("<html>"), new Response("", { headers }),
    { status: 200, redirected: true, headers: new Headers(headers) },
    { status: 200, headers: new Headers(headers), blob: async () => { throw new Error(); } },
    null,
  ];
  let response;
  const send = ctx.mock.method(globalThis, "fetch", async () => {
    if (!response) throw new Error();
    return response;
  });
  for (response of invalid) await assert.rejects(fetchExamAudio(origin, "s", "t", rounds[1]));
  assert.equal(send.mock.callCount(), invalid.length);
  assert.ok(send.mock.calls.every(call => call.arguments[0] === origin + "/exam70/listen"));
});
