// VITE_STUDENT_SYNC_API_URL=https://sync.invalid/student-bundle 로 빌드 후 실행. 외부 연결 없이 가상 학생과 무음 MP3만 사용한다.
const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const site = "https://school.invalid", round = "2024-03-g2", key = "maple_listen:sample:" + round;
const data = { examId: round, audio: round + "-clips", items: [6,14].map(no => ({
  no, sentences: [{ id: no + "-1", text: "Take ____.", answers: ["notes"], start: .3, end: 1.1 }]
})) };
const mp3 = Buffer.alloc(417 * 120);
for (let i = 0; i < mp3.length; i += 417) mp3.writeUInt32BE(0xfffb9064, i);

async function run(browser) {
  const context = await browser.newContext({ serviceWorkers: "block", viewport: { width: 375, height: 800 } });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(6000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("dialog", d => d.accept());
  // 저장소별 복구 검사는 서버가 문장별 기록을 돌려주지 않아도 기기에서 복구돼야 한다.
  await context.route("**/*", route => {
    const url = new URL(route.request().url()), name = url.pathname;
    if (url.origin === site) {
      if (name === "/peer") return route.fulfill({ contentType: "text/html", body: "peer" });
      const file = path.resolve("dist", name === "/" ? "index.html" : "." + name);
      if (file.startsWith(path.resolve("dist") + path.sep) && existsSync(file)) return route.fulfill({ path: file });
    }
    if (url.origin !== "https://sync.invalid") return route.abort();
    const headers = { "Access-Control-Allow-Origin": "*" };
    const json = obj => route.fulfill({ headers, json: { success: true, ...obj } });
    if (name === "/student-bundle") return json({ student: { id: "sample", name: "가상" },
      records: {}, todos: {}, checklistData: {}, videos: [], vocabWrongWords: {} });
    if (name === "/listen/progress") {
      const { action, progress } = route.request().postDataJSON();
      return json({ progress: { ...progress, records: {}, rev: progress.rev + 1,
        epoch: progress.epoch + Number(action === "reset"), cursor: action === "reset" ? "" : progress.cursor } });
    }
    if (name === "/mock/rounds") return json({ rounds: [{ id: round, myAttempts: [{ score: 80 }] }] });
    if (name.endsWith("-clips.json")) return json(data);
    if (name.endsWith("-clips.mp3")) return route.fulfill({ headers, contentType: "audio/mpeg", body: mp3 });
    return json({});
  });
  const url = site + "/?id=sample&t=" + "a".repeat(64) + "#listen?e=" + round + "&q=6,14";
  const button = page.locator(".ld-play");
  const press = label => page.getByRole("button", { name: label, exact: true }).click();
  const finished = async label => {
    await button.click();
    await page.waitForFunction(() => {
      const a = document.querySelector(".ml-dict audio");
      return !a.paused && a.currentTime > .45;
    });
    await page.waitForFunction(s => document.querySelector(".ld-play").textContent.includes(s), label);
    const at = await page.locator(".ml-dict audio").evaluate(a => a.currentTime);
    assert(at >= 1.1 && at < 1.5, "저장 실패로 문장이 끊김 " + at);
  };
  await page.addInitScript(k => {
    const set = Storage.prototype.setItem, get = Storage.prototype.getItem;
    const locks = navigator.locks, request = locks.request.bind(locks);
    const open = indexedDB.open.bind(indexedDB);
    window.mode = sessionStorage.mode || "quota";
    indexedDB.open = (...args) => {
      if (["both", "noDB"].includes(window.mode)) throw new DOMException("blocked", "SecurityError");
      return open(...args);
    };
    Storage.prototype.setItem = function(name, value) {
      if (name === k && ["quota", "both"].includes(window.mode)) throw new DOMException("quota", "QuotaExceededError");
      return set.call(this, name, value);
    };
    Storage.prototype.getItem = function(name) {
      if (name === k && window.mode === "blocked") throw new DOMException("blocked", "SecurityError");
      return get.call(this, name);
    };
    locks.request = (name, ...args) => name === k && window.mode === "lock"
      ? Promise.reject(new DOMException("blocked", "SecurityError")) : request(name, ...args);
  }, key);
  await page.goto(url);
  await button.waitFor();
  const mode = value => page.evaluate(v => { window.mode = sessionStorage.mode = v; }, value);
  const reload = async () => { await page.reload(); await button.waitFor(); };
  // The student cannot reset real records. Isolate browser storage fixtures between cases.
  const clearFixture = async () => {
    await mode("ok");
    await page.goto(site + "/peer");
    await page.evaluate(async k=>{
      localStorage.removeItem(k);
      await new Promise((resolve,reject)=>{
        const del=indexedDB.deleteDatabase("maple_listen");
        del.onsuccess=resolve; del.onerror=reject;
      });
    },key);
    await page.goto(url);
    await button.waitFor();
  };
  assert.equal(await page.getByText(/기록 지우기|초기화/).count(),0);
  const warning = page.locator(".ml-dict [role=alert]");
  const stored = () => page.evaluate(k => localStorage.getItem(k), key);
  await finished("1회");
  assert.equal(await warning.count(), 0);
  assert.equal(await stored(), null);
  await reload();
  assert.match(await button.innerText(), /1회/);
  const peer = await context.newPage();
  await peer.goto(site + "/peer");
  await peer.evaluate(k => localStorage.setItem(k, JSON.stringify({ other: { plays: 1 }, "6-1": { plays: 0 } })), key);
  await peer.close();
  await finished("2회");
  assert(await button.isEnabled());
  await finished("3회");
  await press("정답 보기");
  await press("정답 숨기기");
  await finished("4회");
  await reload();
  assert.match(await page.locator(".ld-desk h3").innerText(), /14번/);
  await page.locator(".ld-missed button").first().click();
  assert.match(await button.innerText(), /다시 듣기/);
  await mode("ok");
  await page.locator(".ld-missed button").nth(1).click();
  await finished("1회");
  assert.equal(await warning.count(), 0);
  const restored = JSON.parse(await stored());
  assert.equal(restored["6-1"].plays,4);
  assert.ok(restored["6-1"].seen && restored["6-1"].done);
  assert.equal(restored.other.plays, 1);
  assert.equal(restored["14-1"].plays, 1);
  for (const failure of ["lock", "blocked", "damaged", "noDB"]) {
    await clearFixture();
    await mode(failure);
    if (failure === "damaged") await page.evaluate(k => localStorage.setItem(k, "{bad"), key);
    await reload();
    assert.match(await button.innerText(), /▶ 듣기/);
    await finished("1회");
    await reload();
    assert.match(await button.innerText(), /1회/);
    await finished("2회");
    assert(await button.isEnabled());
    assert.equal(await warning.count(), 0);
    await mode("ok");
    if (failure === "damaged") assert.equal(await stored(), "{bad");
  }
  await clearFixture();
  await mode("both");
  await finished("1회");
  assert.match(await warning.innerText(), /공간이 부족/);
  await mode("ok");
  await finished("2회");
  await reload();
  assert(await button.isEnabled());
  await clearFixture();
  await reload();
  assert.match(await button.innerText(), /▶ 듣기/);
  assert.deepEqual(errors, []);
  console.log("PASS 새로고침 뒤 횟수와 완료, 이어 듣기, 정답 후 반복, 용량 부족, 다른 탭 병합, 잠금 거절, 읽기 차단, 손상 원본 보존, 저장소별 차단과 복구, 4회 누적, 학생 초기화 없음");
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  try { await run(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
