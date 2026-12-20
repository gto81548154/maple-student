import test from "node:test";
import assert from "node:assert/strict";
import {watchPresence} from "../src/state/appPresence.mjs";

const build="2026-12-19T14:00:00.000Z",next="2026-12-19T15:00:00.000Z";
const wait=()=>new Promise(resolve=>setImmediate(resolve));
function setup(t,send,accept=()=>true,hidden=false) {
  t.mock.timers.enable({apis:["setTimeout"]});
  const win=Object.assign(new EventTarget(),{crypto:globalThis.crypto});
  const doc=Object.assign(new EventTarget(),{hidden});
  const reports=[];let updates=0;
  const stop=watchPresence({win,doc,send:signal=>{reports.push(signal);return send(signal);},build,onUpdate:target=>accept(target,++updates)});
  return {win,doc,stop,reports,updates:()=>updates};
}
test("visible heartbeat, hide without countdown, resume, cleanup and ephemeral identifier",async t=>{
  const s=setup(t,()=>null);
  assert.equal(s.reports.length,1);assert.match(s.reports[0].win,/^[a-f0-9]{32}$/);
  t.mock.timers.tick(30000);s.doc.hidden=true;s.doc.dispatchEvent(new Event("visibilitychange"));
  s.win.dispatchEvent(new Event("pagehide"));t.mock.timers.tick(120000);
  assert.deepEqual(s.reports.map(r=>r.visible),[true,true,false]);
  s.doc.hidden=false;s.win.dispatchEvent(new Event("pageshow"));s.stop();t.mock.timers.tick(60000);
  assert.deepEqual(s.reports.map(r=>r.seq),[1,2,3,4,5]);
  assert.equal(new Set(s.reports.map(r=>r.win)).size,1);
  assert.equal(s.reports.at(-1).visible,false);
});
test("request for newer build triggers one check only, current and older do nothing",async t=>{
  const s=setup(t,({seq})=>[null,build,"bad","2026-12-19T12:00:00.000Z",next,next][seq]);
  for(let i=0;i<4;i++){await wait();t.mock.timers.tick(30000);}
  await wait();assert.equal(s.updates(),1);s.stop();
});
test("late request after hiding cannot refresh, reconnect can request a check",async t=>{
  let finish;
  const s=setup(t,({seq})=>seq===1?new Promise(done=>{finish=done}):next);
  s.doc.hidden=true;s.doc.dispatchEvent(new Event("visibilitychange"));
  finish(next);await wait();assert.equal(s.updates(),0);
  s.doc.hidden=false;s.win.dispatchEvent(new Event("online"));
  await wait();assert.equal(s.updates(),1);s.stop();
});
test("a failed or busy version check retries on existing reports and stops at the first success",async t=>{
  const s=setup(t,()=>next,(target,n)=>{assert.equal(target,next);return n===2;});
  for(let i=0;i<5;i++){await wait();t.mock.timers.tick(30000);}
  await wait();assert.equal(s.updates(),2);s.stop();
});
test("failed checks stop after three attempts, newer releases have their own budget",async t=>{
  const s=setup(t,({seq})=>seq<6?next:"2026-12-20T00:00:00.000Z",()=>false);
  for(let i=0;i<4;i++){await wait();t.mock.timers.tick(30000);}
  await wait();assert.equal(s.updates(),3);
  t.mock.timers.tick(30000);await wait();assert.equal(s.updates(),4);s.stop();
});
test("errors do not halt subsequent reports",async t=>{
  const s=setup(t,({seq})=>{if(seq===1)throw Error("offline");return next;});
  t.mock.timers.tick(30000);await wait();assert.equal(s.updates(),1);s.stop();
});

test("배경에서 열린 카톡 링크는 실제로 보일 때 시작하며 복귀 신호가 겹쳐도 한 번만 보고",async t=>{
  const s=setup(t,()=>null,undefined,true);
  s.win.dispatchEvent(new Event("pageshow"));s.win.dispatchEvent(new Event("focus"));
  s.win.dispatchEvent(new Event("pagehide"));s.doc.dispatchEvent(new Event("pointerdown"));
  assert.equal(s.reports.length,0);
  s.doc.hidden=false;
  s.win.dispatchEvent(new Event("focus"));
  s.doc.dispatchEvent(new Event("visibilitychange"));s.win.dispatchEvent(new Event("pageshow"));
  s.doc.dispatchEvent(new Event("resume"));s.doc.dispatchEvent(new Event("keydown"));
  assert.deepEqual(s.reports.map(r=>r.visible),[true]);
  s.win.dispatchEvent(new Event("pagehide"));s.doc.dispatchEvent(new Event("pointerdown"));
  s.doc.dispatchEvent(new Event("keydown"));
  assert.deepEqual(s.reports.map(r=>r.visible),[true,false,true]);
  s.stop();t.mock.timers.tick(60000);
  s.win.dispatchEvent(new Event("focus"));s.doc.dispatchEvent(new Event("pointerdown"));
  assert.equal(s.reports.length,4);
});

test("홈 화면에서 오래 멈춘 뒤 열리면 즉시 복구하고 30초 타이머 한 개만 유지",async t=>{
  let now=100000;
  t.mock.method(Date,"now",()=>now);
  const s=setup(t,()=>null);
  t.mock.timers.tick(18000);now+=90000;
  s.win.dispatchEvent(new Event("pageshow"));s.win.dispatchEvent(new Event("focus"));
  s.doc.dispatchEvent(new Event("resume"));
  assert.equal(s.reports.length,2);
  t.mock.timers.tick(29999);assert.equal(s.reports.length,2);
  t.mock.timers.tick(1);assert.equal(s.reports.length,3);
  s.doc.hidden=true;now+=80000;s.doc.dispatchEvent(new Event("keydown"));
  assert.equal(s.reports.length,3);
  s.stop();
});

test("통신 장애 때 한 번만 빨리 재시도하고 앱을 숨기면 대기 취소",async t=>{
  const s=setup(t,async()=>{throw Error("offline")});await wait();
  t.mock.timers.tick(3999);assert.equal(s.reports.length,1);
  t.mock.timers.tick(1);await wait();assert.equal(s.reports.length,2);
  t.mock.timers.tick(29999);assert.equal(s.reports.length,2);
  t.mock.timers.tick(1);await wait();assert.equal(s.reports.length,3);
  s.doc.hidden=true;s.doc.dispatchEvent(new Event("visibilitychange"));
  s.doc.hidden=false;s.doc.dispatchEvent(new Event("resume"));await wait();
  s.win.dispatchEvent(new Event("pagehide"));await wait();
  t.mock.timers.tick(90000);assert.deepEqual(s.reports.map(r=>r.visible),[true,true,true,false,true,false]);
  s.stop();
});

test("다른 창으로 갔다가 돌아온 뒤 늦게 실패한 예전 요청은 새 타이머를 바꾸지 않는다",async t=>{
  let reject;
  const s=setup(t,({seq})=>seq===1?new Promise((_,fail)=>{reject=fail}):null);
  s.win.dispatchEvent(new Event("pagehide"));s.win.dispatchEvent(new Event("focus"));
  reject(Error("old"));await wait();
  t.mock.timers.tick(4000);assert.equal(s.reports.length,3);
  t.mock.timers.tick(26000);assert.equal(s.reports.length,4);
  s.stop();
});
