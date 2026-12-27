// VITE_STUDENT_SYNC_API_URL=https://sync.invalid/student-bundle 로 빌드 후 저장소 루트에서 실행.
// node tests/browser/examAudio.browser.cjs (playwright-core, Chromium). 외부 요청은 전부 차단한다.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { chromium } = require("playwright-core");
const site = "https://school.invalid", api = "https://sync.invalid";
const secret = () => randomBytes(32).toString("hex");
const ids = ["2025-03-g1", "2025-09-g2", "2025-11-g3"];
const rounds = ids.map((id, i) => ({ id, year: 2025, month: [3, 9, 11][i], grade: i + 1,
  hasAudio: true, myAttempts: [{ at: "2026-12-20T00:00:00Z", score: 80, band: 2 }], audioPath: "/files/mock-audio/" + id + ".mp3" }));
// MPEG-1 Layer III, 128kbps, 44.1kHz. 무음 프레임만 4초 분량 생성한다.
const silence = Buffer.alloc(417 * 160);
for (let i = 0; i < silence.length; i += 417) silence.writeUInt32BE(0xfffb9064, i);

async function run(browser, shared) {
  const id = "sample", t = (shared ? "tab_" : "") + secret();
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width: 360, height: 800 } });
  page.setDefaultTimeout(5000);
  const posts = [], issues = [];
  page.on("pageerror", e => issues.push(e.name));
  page.on("dialog", d => d.accept());
  await page.addInitScript(() => {
    window.urls = new Set();
    const make = URL.createObjectURL.bind(URL), drop = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = blob => {
      const url = make(blob);
      if (blob.type === "audio/mpeg") urls.add(url);
      return url;
    };
    URL.revokeObjectURL = url => { urls.delete(url); drop(url); };
  });
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url()), name = url.pathname;
    if (url.origin === site) {
      const file = path.resolve("dist", "." + (name === "/" ? "/index.html" : name));
      if (file.startsWith(path.resolve("dist") + path.sep) && fs.existsSync(file)) return route.fulfill({ path: file });
    }
    if (url.origin !== api) return route.abort();
    const headers = { "Access-Control-Allow-Origin": "*" };
    const json = data => route.fulfill({ headers, json: { success: true, ...data } });
    if (name === "/tablet/exchange") return json({ id, session: t, ttl: 3600000 });
    if (name === "/student-bundle") return json({ student: { id, name: "가상", grade: "고1" },
      todos: {}, checklistData: {}, records: {}, videos: [], vocabWrongWords: {} });
    if (name === "/mock/rounds") return json({ rounds });
    if (name.endsWith("-clips.json")) return json({ examId: name.split("/").pop().replace("-clips.json", ""),
      items: [{ no: "01", sentences: [{ id: "a", text: "____!", answers: ["Hello"], start: 0.3, end: 1 }] }] });
    if (name === "/exam70/listen") {
      const body = req.postDataJSON(), h = req.headers();
      if (req.method() !== "POST" || url.search || h.referer || h.cookie || h["x-mapl-tablet"] ||
          body.id !== id || body.t !== t || Object.keys(body).length !== 3) issues.push("인증 요청");
      posts.push(body.roundId);
      if (posts.length === 1) return route.fulfill({ headers, status: 403, body: "" });
      return route.fulfill({ headers, contentType: "audio/mpeg", body: posts.length === 2 ? "bad" : silence });
    }
    if (name.endsWith(".mp3")) { issues.push("공개 음원"); return route.abort(); }
    return json({});
  });
  const click = text => page.getByText(text, { exact: true }).first().click();
  const button = name => page.getByRole("button", { name, exact: true });
  const exam = () => page.evaluate(() => JSON.parse(localStorage.getItem("maple_mock_active_sample")));
  const empty = () => page.waitForFunction(() => !urls.size);
  const playing = () => page.waitForFunction(() => {
    const a = document.querySelector("audio");
    return a && urls.has(a.src) && !a.paused && a.currentTime > 0;
  });
  await page.goto(site + (shared ? "/?tablet=1#" + secret() : "/?id=" + id + "&t=" + t));
  await page.getByRole("tab", { name: "더보기" }).click();
  await click("모의고사");
  for (const round of rounds) {
    await click(round.year + "년 " + round.month + "월 · 고" + round.grade);
    if (!posts.length) {
      await click("듣기 없이 풀기 (50분)");
      await click("← 회차 메뉴");
      assert.equal(posts.length, 0);
    }
    await click("듣기");
    if (round === rounds[0]) {
      for (let i = 0; i < 2; i++) {
        await button("듣기 다시 시도").waitFor();
        assert.equal(await exam(), null);
        await empty();
        await click("듣기 다시 시도");
      }
    }
    await button("재생").click();
    await playing();
    await button("일시정지").click();
    const saved = await exam();
    assert.equal(saved.roundId, round.id);
    assert.equal(saved.phase, "running");
    assert.equal(saved.snapshot.audioPath, "");
    assert.equal(posts.at(-1), round.id);
    await click("← 회차 메뉴");
    await empty();
    await click("듣기로 돌아가기");
    await button("재생").click();
    await playing();
    assert.equal((await exam()).startedAt, saved.startedAt);
    await click("시험 끝내기");
    await empty();
    assert.equal((await exam()).phase, "done");
    await click("회차 메뉴로");
    await page.getByRole("button", { name: /^듣기 스크립트 공부/ }).click();
    await click("처음부터 하기");
    await click("▶ 듣기 (남은 2번)");
    await playing();
    await button("▶ 듣기 (남은 1번)").waitFor();
    assert.equal(posts.at(-1), round.id);
    await click("닫기");
    await click("‹ 모의고사로");
    await empty();
    await click("← 회차 목록");
    console.log(shared ? "공용" : "개인", round.id, "시계, 재진입, 받아쓰기 통과");
  }
  assert.deepEqual(posts, [ids[0], ids[0], ...ids.flatMap(i => [i, i, i])]);
  assert.deepEqual(issues, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  try { for (const shared of [false, true]) await run(browser, shared); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
