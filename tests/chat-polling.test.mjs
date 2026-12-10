import {test} from "node:test";
import assert from "node:assert/strict";
import {markChatActivity,pollDelay,startChatPoll} from "../src/rooms/chat/polling.mjs";

test("마지막 움직임 2분·10분 경계와 목록·메뉴의 간격",()=>{
  const idle=[0,120000,120001,600000,600001,18000000];
  assert.deepEqual(idle.map(ms=>pollDelay("thread",ms)),[5000,5000,15000,15000,60000,60000]);
  assert.deepEqual(idle.map(ms=>pollDelay("roster",ms)),[30000,30000,30000,30000,60000,60000]);
  assert.ok(idle.every(ms=>pollDelay("menu",ms)===60000));
});

test("5시간 방치, 입력·송수신·터치, 화면 숨김·복귀와 느린 응답",async t=>{
  let now=0,seq=0;
  const timers=new Map();
  const page=new EventTarget();
  page.hidden=false;
  const oldDocument=globalThis.document;globalThis.document=page;
  t.after(()=>{if(oldDocument)globalThis.document=oldDocument;else delete globalThis.document;});
  t.mock.method(Date,"now",()=>now);
  t.mock.method(globalThis,"setTimeout",(run,delay)=>{timers.set(++seq,{at:now+delay,run});return seq;});
  t.mock.method(globalThis,"clearTimeout",id=>timers.delete(id));
  async function advance(ms){
    const end=now+ms;
    await Promise.resolve();
    while(timers.size){
      const [id,job]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(job.at>end)break;
      timers.delete(id);now=job.at;job.run();await Promise.resolve();await Promise.resolve();
    }
    now=end;
  }
  const calls=[];
  const poll=startChatPoll("thread",()=>{calls.push(now);});
  t.after(()=>poll.stop());
  await advance(18000000);
  assert.equal(calls.length,347);
  assert.deepEqual(calls.slice(-3),[17880000,17940000,18000000]);
  for(const activity of [()=>page.dispatchEvent(new Event("input")),()=>page.dispatchEvent(new Event("pointerdown")),markChatActivity]){
    activity();await advance(5000);assert.equal(calls.at(-1),now);
    await advance(660000);
  }
  page.hidden=true;page.dispatchEvent(new Event("visibilitychange"));const count=calls.length;
  await advance(18000000);assert.equal(calls.length,count);
  page.hidden=false;page.dispatchEvent(new Event("visibilitychange"));assert.equal(calls.length,count+1);
  poll.stop();assert.equal(timers.size,0);
  let unlock,requests=0;
  const slow=startChatPoll("thread",()=>{requests++;return new Promise(resolve=>{unlock=resolve;});});
  await advance(90000);assert.equal(requests,1);
  for(let i=0;i<10;i++)slow.refresh();
  unlock();await Promise.resolve();assert.equal(requests,2);
  slow.stop();unlock();await Promise.resolve();assert.equal(timers.size,0);
});
