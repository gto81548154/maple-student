// VITE_STUDENT_SYNC_API_URL=https://sync.invalid/student-bundle 로 빌드 후 저장소 루트에서 실행 (DIST=빌드 폴더, 기본 dist).
// [253차수] 모의고사 문제별 듣기 — 답을 낸 뒤에만 열리고, 누른 문제만 나오고 멈춘다. 외부 요청은 전부 차단한다.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), { randomBytes } = require("node:crypto");
const { chromium } = require("playwright-core");
const site = "https://school.invalid", api = "https://sync.invalid", dist = path.resolve(process.env.DIST || "dist");
// 무음 MP3(128kbps) — 회차마다 진짜 음원과 같은 길이로 만든다. 진짜 파일처럼 한 바이트 더 긴 프레임을 섞어 1초에 16000바이트를 맞춘다.
const silent = sec => {
  const b = Buffer.alloc(16000 * Math.round(sec) + 500);
  for (let i = 0, n = 1; i + 418 < b.length; n++) { const next = Math.floor(n * 1152 * 16000 / 44100); b.writeUInt32BE(next - i > 417 ? 0xfffb9264 : 0xfffb9064, i); i = next; }
  return b;
};
const audio = { "2024-03-g1": silent(1407.1), "2024-03-g2": silent(900), "2025-03-g1": silent(1410.3), "2025-06-g2": silent(1486.9) };
const round = (id, tries) => ({ id, year: +id.slice(0, 4), month: +id.slice(5, 7), grade: +id.slice(-1), hasAudio: true, audioPath: "/files/mock-audio/" + id + ".mp3", myAttempts: tries });
const done = [{ at: "2026-12-20T00:00:00Z", score: 80, band: 2 }];

async function run(browser, width) {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width, height: 760 } }), issues = [], alerts = [];
  page.setDefaultTimeout(6000); page.on("pageerror", e => issues.push(e.message)); page.on("dialog", d => { alerts.push(d.message()); d.accept(); });
  const t = randomBytes(32).toString("hex"), tries = { "2024-03-g1": [], "2024-03-g2": done, "2025-03-g1": done, "2025-06-g2": done };
  await page.route("**/*", route => {
    const req = route.request(), url = new URL(req.url()), name = url.pathname, headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (url.origin === site) { const f = path.join(dist, name === "/" ? "index.html" : name); if (f.startsWith(dist) && fs.existsSync(f)) return route.fulfill({ path: f }); }
    if (url.origin !== api) return route.abort();
    const json = data => route.fulfill({ headers, json: { success: true, ...data } });
    if (name === "/student-bundle") return json({ student: { id: "sample", name: "가상", grade: "고1" }, todos: {}, checklistData: {}, records: {}, videos: [], vocabWrongWords: {} });
    if (name === "/mock/rounds") return json({ rounds: Object.keys(audio).map(id => round(id, tries[id])) });
    if (name === "/mock/grade") { tries["2024-03-g1"] = done; return json({ result: { score: 84, band: 2, listenScore: 30, readScore: 54, noListening: false, correctAnswers: Array(45).fill(4),
      wrong: [{ n: 3, my: 2, type: "듣기", pts: 2 }, { n: 16, my: 1, type: "듣기", pts: 2 }, { n: 17, my: 5, type: "듣기", pts: 2 }, { n: 24, my: 1, type: "제목", pts: 2 }] } }); }
    if (name === "/exam70/listen") return route.fulfill({ headers, contentType: "audio/mpeg", body: audio[req.postDataJSON().roundId] });
    if (name.endsWith(".mp3")) {
      const body = audio[path.basename(name, ".mp3")], [from, to] = (req.headers().range || "bytes=0-").slice(6).split("-"), a = +from, z = Math.min(body.length - 1, to ? +to : a + 400000);
      return route.fulfill({ status: 206, contentType: "audio/mpeg", body: body.subarray(a, z + 1), headers: { ...headers, "Accept-Ranges": "bytes", "Content-Range": `bytes ${a}-${z}/${body.length}` } });
    }
    if (name.endsWith("2024-03-g1.script.json")) return route.fulfill({ headers, json: { examId: "2024-03-g1", title: "가상 회차", items: ["1", "3", "7", "16~17"].map(no => ({ no, sentences: [1, 2].map(i => ({ id: no + "-" + i, speaker: "W (여자)", text: "Bring ____.", answers: ["chalk"], say: "초크", why: "가상 해설", start: 320 + i * 4, end: 323 + i * 4 })) })) } });
    return name.endsWith(".script.json") ? route.fulfill({ headers, status: 404, body: "" }) : json({});
  });
  const button = name => page.getByRole("button", { name, exact: true }), text = s => page.getByText(s, { exact: true }).first();
  const now = () => page.evaluate(() => { const a = document.querySelector("audio"); return { t: a.currentTime, paused: a.paused, rate: a.playbackRate }; });
  const playingAt = async sec => { await page.waitForFunction(s => { const a = document.querySelector("audio"); return !a.paused && !a.seeking && a.currentTime > s - .2 && a.currentTime < s + 4; }, sec); };
  const jump = sec => page.evaluate(s => { document.querySelector("audio").currentTime = s; }, sec);
  const open = async title => { await text(title).click(); await text("문제별 듣기").waitFor(); };
  const wide = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "가로 넘침");
  const shot = n => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}/q${width}-${n}.png` });
  await page.goto(site + "/?id=sample&t=" + t);
  await page.getByRole("tab", { name: "더보기" }).click(); await text("모의고사").click();

  // 1) 답을 안 낸 회차는 안 열린다
  await open("2024년 3월 · 고1"); await text("답을 내면 열려요").waitFor(); await page.waitForTimeout(300); assert.equal(await page.getByRole("button", { name: /스크립트 공부/ }).count(), 0, "답을 내기 전에는 스크립트가 없다"); await shot("lock"); await text("문제별 듣기").click();
  assert.match(alerts.pop(), /답을 내면 열려요/); assert.equal(await button("1번 듣기").count(), 0);
  // 2) 답을 내면 결과에서 틀린 듣기만 바로 듣는다
  await page.evaluate(() => localStorage.setItem("maple_mock_draft_sample", JSON.stringify({ v: 1, roundId: "2024-03-g1", noListening: false, answers: Array(45).fill(1), page: 7 })));
  await text("답 입력").click(); await text("듣기까지 다 풀었어요").click(); await text("다 찍었어요 → 확인하기").click(); await button("원장님께 제출").click();
  await text("틀린 듣기 다시 듣기").waitFor(); await wide();
  assert.deepEqual(await page.getByRole("button", { name: /^[\d~]+번 듣기$/ }).allInnerTexts(), ["▶ 듣기", "▶ 듣기"]);
  await text("16번 내 답 ① 정답 ④, 17번 내 답 ⑤ 정답 ④").waitFor();
  await button("16~17번 듣기").click(); await playingAt(1219.3); await shot("result"); await button("16~17번 멈춤").click();
  // 틀린 번호의 스크립트만 — 정답을 보면 발음 해설이 나오고, 빠르기가 문장에도 먹는다
  await page.getByRole("button", { name: /^틀린 듣기 스크립트 공부.*3번, 16~17번만 나와요$/s }).click(); await text("틀린 듣기 스크립트").waitFor(); await wide();
  assert.equal(await page.getByRole("button", { name: /문장 끝$/ }).count(), 2);
  await button("처음부터 하기").click(); await button("▶ 듣기 (남은 2번)").click(); await playingAt(324); await button("정답 보기").click(); await text("[초크]").waitFor(); await wide(); await shot("script");
  await button("닫기").click(); await button("‹ 결과로").click(); await text("틀린 듣기 다시 듣기").waitFor();
  await button("확인").click(); await page.getByRole("button", { name: /^틀린 듣기 스크립트 공부/ }).waitFor();
  // 3) 누른 문제만 나오고, 끝나면 멈추고 다음 문제로 안 넘어간다
  await text("문제별 듣기").click(); assert.equal(await page.getByText("지난번에 틀림").count(), 2); await wide();
  await button("7번 듣기").click(); await playingAt(610.1); await button("느리게").click(); assert.equal((await now()).rate, .8); await shot("list");
  await jump(612); await button("◀ 5초").click(); await page.waitForTimeout(250); assert((await now()).t >= 610, "앞 문제로 넘어가지 않는다");
  await jump(669.2); await button("7번 듣기").waitFor(); const end = await now(); assert(end.paused && end.t < 671, String(end.t));
  await page.waitForTimeout(900); assert.equal((await now()).t, end.t);
  await page.evaluate(() => document.querySelector("audio").play()); await page.waitForTimeout(700); assert.equal((await now()).paused, true, "잠금 화면에서 다시 틀어도 안 이어진다");
  await button("2번 듣기").click(); await playingAt(254.2); assert.equal((await now()).rate, .8); await page.waitForTimeout(600);
  await button("2번 멈춤").click(); await text("▶ 이어 듣기").click(); await playingAt(254.2); await button("5번 듣기").click(); await playingAt(463.4); assert.equal(await button("2번 멈춤").count(), 0);
  await button("빠르게").click(); assert.equal((await now()).rate, 1.2); await button("처음부터").click(); await playingAt(463.4);
  // 4) 시험이 도는 동안은 안 열린다
  await text("← 회차 메뉴").click(); await text("듣기 없이 풀기 (50분)").click(); await text("⏱ 50분 시작").click(); await text("← 회차 메뉴").click(); await text("문제별 듣기").click();
  assert.match(alerts.pop(), /시험이 진행 중/); assert.equal(await button("1번 듣기").count(), 0);
  await page.evaluate(() => localStorage.removeItem("maple_mock_active_sample")); await page.reload(); await page.getByRole("tab", { name: "더보기" }).click(); await text("모의고사").click();
  // 5) 음원 길이가 다르면(파일이 바뀌었으면) 엉뚱한 자리를 틀지 않는다
  await open("2024년 3월 · 고2"); await text("문제별 듣기").click(); await button("3번 듣기").click(); await page.getByRole("alert").filter({ hasText: "소리 파일이 바뀌어서" }).waitFor(); assert.equal((await now()).paused, true);
  await text("← 회차 메뉴").click(); await text("← 회차 목록").click();
  // 6) 따로 받는 회차는 처음 누를 때 받고, 받은 뒤 누르면 나온다
  await open("2025년 3월 · 고1"); await text("문제별 듣기").click(); await button("4번 듣기").click(); await page.waitForFunction(() => document.querySelector("audio").readyState > 0);
  await button("4번 듣기").click(); await playingAt(379.5);   // 브라우저가 짧게 어림한 만큼 앞당긴 자리(380.4 × 0.9977)
  assert.deepEqual(issues, []); await page.close(); console.log("PASS", width);
}
(async () => { const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ["--autoplay-policy=no-user-gesture-required"] }); try { for (const w of [360, 768]) await run(browser, w); } catch (e) { if (process.env.SHOT) { const p = browser.contexts().at(-1).pages()[0]; await p.screenshot({ path: process.env.SHOT + "/qfail.png" }); console.error(await p.evaluate(() => { const a = document.querySelector("audio"); return a && [a.currentTime, a.duration, a.paused, a.readyState, a.seeking, a.error?.message, document.querySelector("[role=alert]")?.innerText].join(" | "); })); } throw e; } finally { await browser.close(); } })().catch(e => { console.error((process.env.SHOT ? e.stack : e.message).slice(0, 1200)); process.exitCode = 1; });
