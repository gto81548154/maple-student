import test from "node:test";
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { draftsSaved, isNewerRelease, releaseReady, safeStudentHome, updateHeld, waitForIdleUpdate } from "../src/state/autoUpdate.mjs";

const current = "2026-12-19T01:00:00.000Z";
const release = { build: "2026-12-19T02:00:00.000Z", assets: ["/assets/index-abc.js", "/assets/App-123.js", "/assets/App-xyz.css"] };
const html = '<meta name="maple-build" content="' + release.build + '"><script src="/assets/index-abc.js"></script>';
const readFile = (text, type = "application/javascript", status = 200) => ({ text, resp: { status, headers: { get: () => type } } });

test("only newer, valid releases can trigger automatic updates", () => {
  assert.ok(isNewerRelease(current, release));
  for (const build of [current, "", "bad", undefined, 123, "2026-11-01T00:00:00.000Z", "2027-01-01"]) {
    assert.equal(isNewerRelease(current, { build }), false);
  }
  assert.equal(isNewerRelease("", release), false);
});

test("personal home only, never a study screen, overlay or stale session", () => {
  const home = { personal: true, tab: "home", passQueue: [], popupCards: [] };
  assert.ok(safeStudentHome(home));
  for (const tab of ["mock", "books", "voca", "vocabWrong", "videos", "listen", "phonics", "chat", "more", "settings"]) {
    assert.equal(safeStudentHome({ ...home, tab }), false);
  }
  for (const flags of [{personal:false}, {loading:true}, {refreshing:true}, {showAttQr:true}, {error:"withdrawn"},
    {offlineNotice:"offline"}, {labOpen:true}, {viewingVideo:{}}, {popupCards:[{}]}, {passQueue:[{}]}]) {
    assert.equal(safeStudentHome({ ...home, ...flags }), false);
  }
});

test("input, word search, saved words quiz, QR and modal dialogs block updates", () => {
  assert.ok(updateHeld({ activeElement: { matches: s => s.includes("input") } }));
  for (const item of ["[data-update-hold]", "dialog[open]", '[aria-modal="true"]']) {
    assert.ok(updateHeld({ querySelector: s => s.includes(item) }));
  }
  assert.equal(updateHeld({ querySelector: () => null }), false);
});

test("all Mother OMR drafts must have an identical saved copy", () => {
  const drafts = new Map([["one", {answers:[1,2]}], ["two", {answers:[3,0]}]]);
  assert.ok(draftsSaved(drafts, { getItem: k => JSON.stringify(drafts.get(k)) }));
  assert.equal(draftsSaved(drafts, { getItem: () => '{"answers":[1,2]}' }), false);
  assert.equal(draftsSaved(drafts, { getItem: () => { throw Error(); } }), false);
});

test("verify HTML, entry and all startup assets without student credentials", async () => {
  const calls = [];
  const read = async (url, opts) => {
    calls.push([url, opts.credentials, opts.referrerPolicy]);
    return url === "/" ? readFile(html, "text/html") : url.endsWith(".js") ? readFile("ok", "text/javascript; charset=UTF-8") : readFile(".a{}", "text/css");
  };
  assert.equal(await releaseReady(release, read), true);
  assert.deepEqual(calls, ["/", ...release.assets].map(url => [url, "omit", "no-referrer"]));
});

test("partial deploy, wrong HTML, offline, wrong MIME, empty bundle and external path keep the current page", async () => {
  for (const body of [html.replace(release.build, current), html.replace("abc", "def"), ""]) {
    assert.equal(await releaseReady(release, () => readFile(body)), false);
  }
  for (const bad of [readFile("bad", "text/html"), readFile(""), readFile("ok","text/javascript",404), readFile("<html>"), null]) {
    const read = p => {
      if (p === "/") return readFile(html, "text/html");
      if (p === release.assets[1]) { if (!bad) throw Error("offline"); return bad; }
      return readFile("ok", p.endsWith("js") ? "application/javascript" : "text/css");
    };
    assert.equal(await releaseReady(release, read), false);
  }
  for (const assets of [[], undefined, [release.assets[0]], [...release.assets,"https://example.org/a.js"], [...release.assets,"/assets/../a.js"]]) {
    let calls = 0;
    assert.equal(await releaseReady({ ...release, assets }, () => { calls++; }), false);
    assert.equal(calls, 0);
  }
});

function scenario(overrides) {
  let marker, applied = 0;
  const options = { release, doc: new EventTarget(), delay: 2, ready: () => true, prepare: async () => true,
    storage: { getItem: () => marker, setItem: (_, value) => { marker = value; } },
    reload: () => { applied++; }, ...overrides };
  return { start: () => waitForIdleUpdate(options), count: () => applied, doc: options.doc };
}

test("leaving home removes activity listeners and pending work", async () => {
  const s = scenario();
  for (let i = 0; i < 12; i++) {
    const stop = s.start();
    assert.equal(getEventListeners(s.doc, "pointerdown").length, 1);
    stop();
    assert.equal(getEventListeners(s.doc, "pointerdown").length, 0);
  }
  await wait(10);
  assert.equal(s.count(), 0);
});

test("resume without a touch after work ends, including during preflight",async()=>{
 for(const pause of [1,2]){
   let checks=0;
   const s=scenario({ready:()=>++checks!==pause});
   const stop=s.start(); await wait(45);stop();
   assert.equal(s.count(),1);
 }
});
test("busy retries are bounded and stale timers cannot navigate",async()=>{
 const issues=[];let checks=0;
 const s=scenario({ready:()=>{checks++;return false},maxRetries:2,report:x=>issues.push(x)});
 const stop=s.start();await wait(40);
 assert.equal(checks,3);assert.deepEqual(issues,["pending"]);
 assert.equal(getEventListeners(s.doc,"pointerdown").length,0);
 stop();assert.equal(s.count(),0);
});
test("report why manual action is needed",async()=>{
 for(const [issue,opts] of [["assets",{prepare:async()=>{throw Error()}}],["storage",{storage:null}],
    ["stale",{storage:{getItem:()=>release.build}}],["apply",{reload:()=>{throw Error()}}]]){
   const log=[];
   const s=scenario({...opts,report:x=>log.push(x)});
   const stop=s.start();await wait(25);stop();
   assert.deepEqual(log,[issue]);
 }
});
test("a stale browser cannot enter a reload loop on the same build", async () => {
  const s = scenario();
  s.start(); await wait(15);
  s.start(); await wait(15);
  assert.equal(s.count(), 1);
});

test("blocked session storage, failed preflight or timeout leave the screen unchanged", async () => {
  for (const opts of [{storage:null}, {storage:{getItem:()=>null,setItem:()=>{throw Error();}}},
    {storage:{getItem:()=>null,setItem:()=>{}}}, {prepare:async()=>false}, {prepare:async()=>{throw Error();}}]) {
    const s = scenario(opts);
    const stop = s.start(); await wait(10); stop();
    assert.equal(s.count(), 0);
  }
});

test("leaving home or starting work during preparation cancels navigation", async () => {
  for (const leave of [true, false]) {
    let ready = true, finish;
    const s = scenario({ ready:()=>ready, prepare:()=>new Promise(res=>{finish=res;}) });
    const stop = s.start(); await wait(12);
    if (leave) stop(); else ready = false;
    finish(true); await wait(10);
    assert.equal(s.count(), 0); stop();
  }
});

test("touch while waiting postpones application, then applies once after quiet", async () => {
  let finish;
  const s = scenario({prepare:()=>new Promise(res=>{finish=res;})});
  s.start(); await wait(10);
  s.doc.dispatchEvent(new Event("pointerdown"));
  finish(true); await Promise.resolve();
  assert.equal(s.count(), 0);
  await wait(12);
  assert.equal(s.count(), 1);
});
