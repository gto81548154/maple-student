import test from "node:test";
import assert from "node:assert/strict";

async function load(t, storage = new Map()) {
  const win = new EventTarget();
  Object.assign(win, {localStorage:{
    getItem:key=>storage.get(key),
    setItem:(key,value)=>storage.set(key,value),
    removeItem:key=>storage.delete(key)
  }});
  globalThis.window = win;
  t.after(()=>{delete globalThis.window;});
  const api = await import("../src/core/install.mjs?case="+encodeURIComponent(t.name));
  const signal = (prompt, userChoice) => {
    const e = Object.assign(new Event("beforeinstallprompt",{cancelable:true}),{prompt,userChoice});
    win.dispatchEvent(e);
    assert.ok(e.defaultPrevented);
  };
  return {...api, win, signal};
}

test("설치 완료를 기억하고, 재설치 신호가 오면 다시 열 수 있다", async t=>{
  const storage=new Map();
  const app=await load(t,storage);
  app.win.dispatchEvent(new Event("appinstalled"));
  assert.equal(app.getInstall().installed,true);
  assert.deepEqual([...storage.values()],["1"]);
  const reload=await import("../src/core/install.mjs?case=reload");
  assert.equal(reload.getInstall().installed,true);
  app.signal(async()=>({outcome:"dismissed"}));
  assert.ok(!reload.getInstall().installed && reload.getInstall().event);
  assert.equal(storage.size,0);
});

test("취소·실패·중복 탭은 완료로 기록하지 않고 사용한 설치 요청을 버린다",async t=>{
  const app=await load(t);
  let calls=0;
  app.signal(async()=>{ calls++; return {outcome:"dismissed"}; });
  await Promise.all([app.requestInstall(),app.requestInstall()]);
  assert.equal(calls,1);
  app.signal(async()=>{ throw Error("blocked"); });
  await assert.rejects(app.requestInstall(),/blocked/);
  assert.deepEqual(app.getInstall(),{busy:false,event:null,installed:false});
});

test("브라우저의 두 가지 설치 승인 형식을 지원한다",async t=>{
  const app=await load(t);
  app.signal(async()=>({outcome:"accepted"}));
  await app.requestInstall();
  assert.ok(app.getInstall().installed);
  app.setHomeAdded(false);
  app.signal(async()=>{},Promise.resolve({outcome:"accepted"}));
  await app.requestInstall();
  assert.ok(app.getInstall().installed);
});

test("이전 창의 늦은 응답이 새 재설치 요청을 지우지 않는다",async t=>{
  const app=await load(t);
  let finish;
  app.signal(()=>new Promise(resolve=>{finish=resolve;}));
  const pending=app.requestInstall();
  app.win.dispatchEvent(new Event("appinstalled"));
  const fresh=async()=>({outcome:"dismissed"});
  app.signal(fresh);
  finish({outcome:"accepted"});
  await pending;
  assert.equal(app.getInstall().event.prompt,fresh);
  assert.equal(app.getInstall().installed,false);
});

test("다른 탭에서 추가 표시를 바꾸면 반영하고 관련 없는 저장값은 무시한다",async t=>{
  const storage=new Map();
  const app=await load(t,storage);
  app.setHomeAdded(true);
  const [key]=storage.keys();
  storage.clear();
  const notify=key=>app.win.dispatchEvent(Object.assign(new Event("storage"),{key}));
  notify("other");
  assert.ok(app.getInstall().installed);
  notify(key);
  assert.equal(app.getInstall().installed,false);
});

test("저장소가 막혀도 같은 창에서 표시를 바꿀 수 있다",async t=>{
  const fail=()=>{throw Error("blocked");};
  const app=await load(t,{get:fail,set:fail,delete:fail});
  assert.equal(app.getInstall().installed,false);
  app.setHomeAdded(true);
  assert.ok(app.getInstall().installed);
  app.setHomeAdded(false);
  assert.equal(app.getInstall().installed,false);
});

test("직접 만든 바로가기는 새로고침 뒤 설치 신호가 와도 숨김을 유지하고 설정에서 되돌린다",async t=>{
  const app=await load(t);
  app.setHomeAdded(true,true);
  const reload=await import("../src/core/install.mjs?case=shortcut");
  let calls=0;
  app.signal(async()=>{calls++;return {outcome:"dismissed"};});
  assert.ok(reload.getInstall().installed);
  await reload.requestInstall();
  assert.equal(calls,0);
  reload.setHomeAdded(false);
  await reload.requestInstall();
  assert.equal(calls,1);
});
