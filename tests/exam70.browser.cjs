// VITE_STUDENT_SYNC_API_URL=https://sync.invalid/student-bundle 로 build 후 node tests/exam70.browser.cjs
// 기존 브라우저 검사와 같은 playwright-core. 임시 문맥에서 모든 요청을 가로채며 실제 서버를 열지 않는다.
const { chromium, webkit } = require("playwright-core");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const site = "https://school.invalid/", url = site + "?exam70=1";
const min = 60000, origin = Date.UTC(2026, 0, 1, 5);
const dist = path.resolve("dist");
const headers = {"Access-Control-Allow-Origin":"*", "Cache-Control":"no-store"};
let browser, stage, passed = 0;

const button = (p,name) => p.getByRole("button",{name,exact:true});
const click = (p,name) => button(p,name).click();
const see = (p,text) => p.getByText(text,{exact:true}).first().waitFor();
const text = p => p.locator("body").innerText();
const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1);
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
async function until(fn) {
  for (let i=0;i<100;i++) { if (await fn()) return; await sleep(40); }
  throw Error("timeout");
}
const jump = async (f,ms) => {
  f.now += ms;
  await f.p.evaluate(dt => { window.elapsed += dt; },ms);
};
const keys = (obj,expected) => assert.deepEqual(Object.keys(obj).sort(),expected.split(" ").filter(Boolean).sort());
const mp3 = Buffer.alloc(417*100);
for (let i=0;i<100;i++) mp3.set([255,251,144,0],i*417); // 무음 2.6초

function state(f) {
  if(f.untilEntry && f.startedAt)f.expiresAt=f.idleAt=Math.min(f.expiresAt,f.endsAt+15*min);
  const {now, startedAt, endsAt, expiresAt, idleAt, position, audioDone, rev, page} = f;
  if (f.phase === "running" && now >= endsAt) f.phase = "entry";
  if (f.phase === "entry" && now >= endsAt+15*min) f.phase = "hold";
  return {success:true, phase:f.phase, roundId:"trial", title:"가상 모의고사", now,
    untilEntry:!!f.untilEntry,startedAt, endsAt, entryEndsAt:endsAt ? endsAt+15*min : 0, expiresAt, idleAt,
    position, audioDone, rev, page, answers:f.phase === "entry" ? f.answers.slice() : undefined};
}

async function request(f,route,action) {
  const r = route.request(), b = r.postDataJSON();
  const ok = (data,status=200) => route.fulfill({json:data,status,headers});
  assert.equal(r.method(),"POST");
  assert(!r.headers().cookie && !r.headers().referer && !new URL(r.url()).search);
  f.calls.push(action);
  if (action === "end") {
    assert((b.pair === f.pair || b.token === f.token) && Object.keys(b).length === 1);
    return f.lostEnd ? route.abort() : ok({success:true});
  }
  if (action === "wait") {
    keys(b,"");
    return ok({success:true,pair:f.pair,code:"001234",now:f.now,expiresAt:f.now+90000});
  }
  if (action === "claim") {
    keys(b,"pair"); assert(b.pair === f.pair);
    if (f.pending) return ok({success:true,pending:true,now:f.now});
    if (f.claimDelay) await f.claimDelay;
    if (f.untilEntry) f.expiresAt=f.now+80*min;
    return ok({...state(f),token:f.token});
  }
  assert(b.token === f.token);
  if (f.denied === action) return ok(state(f),403);
  if (action === "audio") {
    keys(b,"token");
    return route.fulfill({body:mp3,contentType:"audio/mpeg",headers});
  }
  if (action === "state") { keys(b,"token"); if (f.checking) await f.checking; }
  else if (action === "prepare") {
    keys(b,"token requestId"); assert(b.requestId);
    f.prepare = b.requestId;
    return ok({success:true,now:f.now});
  } else if (action === "start") {
    keys(b,"token requestId"); assert(f.prepare && b.requestId === f.prepare);
    assert.equal(f.phase,"ready");
    if (f.lostStart === "before") return route.abort();
    f.startedAt = f.now; f.endsAt = f.now + 70*min; f.phase = "running";
    if (f.lostStart) return route.abort();
  } else if (action === "position") {
    keys(b,"token position audioDone");
    assert(b.position>f.position && typeof b.audioDone === "boolean");
    f.position = b.position; f.audioDone = b.audioDone; f.idleAt = f.now+10*min;
  } else if (action === "finish") {
    keys(b,"token"); f.phase = "entry"; f.endsAt = f.now;
  } else if (action === "save") {
    keys(b,"token rev requestId index value page");
    assert(b.requestId && b.rev === f.rev && f.phase === "entry");
    if (f.saving) await f.saving;
    if (f.lostSave === "before") return route.abort();
    if (b.index >= 0) f.answers[b.index] = b.value;
    f.page = b.page; f.rev++; f.idleAt = f.now + 10*min;
    if (f.lostSave === "after") return route.abort();
    if (f.wrongRev) return ok({...state(f),rev:f.rev-1});
  } else if (action === "submit") {
    keys(b,"token rev requestId");
    assert(b.requestId && b.rev === f.rev && !f.answers.includes(0));
    if (f.submitId) assert(b.requestId === f.submitId);
    f.submitId = b.requestId;
    if (f.lostSubmit === "before") { f.lostSubmit = null; return route.abort(); }
    if (f.lostSubmit === "twice") { f.lostSubmit = "after"; return route.abort(); }
    f.phase = "submitted"; f.grades++;
    if (f.lostSubmit === "after") return route.abort();
  } else throw Error("unexpected");
  return ok(state(f));
}

async function setup(options) {
  const c = await browser.newContext({serviceWorkers:"block",locale:"ko-KR",hasTouch:!!options.touch,isMobile:!!options.touch,
    viewport:{width:options.width||820,height:options.height||1080}});
  c.setDefaultTimeout(5000);
  const f = {c,now:origin,phase:"ready",pair:randomUUID(),token:randomUUID(),calls:[],grades:0,
    startedAt:0,endsAt:0,idleAt:origin+10*min,expiresAt:origin+60*min,
    rev:0,answers:Array(45).fill(0),page:0,position:0,audioDone:false,...options};
  if (f.phase === "entry") { f.startedAt=origin-70*min; f.endsAt=origin; }
  if (f.phase === "running") { f.startedAt=origin-60*min; f.endsAt=origin+10*min; }
  c.on("page",p => p.on("pageerror",() => { f.fault=true; }));
  await c.addInitScript(({native}) => {
    window.elapsed = 0;
    Object.defineProperty(performance,"now",{value:() => window.elapsed});
    const real = window.fetch;
    window.safeCalls = true;
    window.fetch = (resource,init) => {
      if (String(resource).includes("/exam70/")) {
        window.safeCalls &&= init.cache === "no-store" && init.credentials === "omit" &&
          init.redirect === "error" && init.referrerPolicy === "no-referrer" &&
          init.keepalive === String(resource).endsWith("/end");
      }
      return real(resource,init);
    };
    if (native) return;
    window.Audio = class {
      constructor() {
        window.trialAudio=this; this.paused=true; this.ended=false; this.duration=1500; this.currentTime=0;
      }
      load(){ this.onloadedmetadata?.(); this.oncanplay?.(); }
      setAttribute(){}
      removeAttribute(){ this.src=""; }
      async play(){ if (window.failPlay) throw Error("blocked"); this.paused=false; }
      pause(){ this.paused=true; }
    };
  },{native:!!f.native});
  await c.route("**/*", async route => {
    try {
      const u = new URL(route.request().url());
      if (u.origin === site.slice(0,-1)) {
        const file = path.resolve(dist, "."+(u.pathname === "/" ? "/index.html" : u.pathname));
        if (file.startsWith(dist+path.sep) && fs.existsSync(file)) {
          if (/^App-|^tablet-/.test(path.basename(file))) f.regular = true;
          return await route.fulfill({path:file});
        }
      }
      if (u.origin === "https://sync.invalid") {
        if (u.pathname.startsWith("/exam70/")) return await request(f,route,u.pathname.slice(8));
        if (!f.allowNormal) throw Error("normal");
        if (u.pathname === "/mock/rounds") return await route.fulfill({headers,json:{
          success:true,rounds:[{id:"trial",year:2026,month:9,grade:1,hasAudio:true}]}});
        if (u.pathname === "/tablet/exchange") {
          f.exchange = true;
          return await route.fulfill({headers,json:{success:true,id:"mock",session:"tab_"+"b".repeat(64),ttl:3600000}});
        }
        if (u.pathname === "/student-bundle") return await route.fulfill({headers,json:{
          success:true,student:{id:"mock",grade:"고1",name:"가상학생"},
          todos:{},checklistData:{},records:{},videos:[],vocabWrongWords:{}}});
        return await route.fulfill({headers,json:{success:true}});
      }
      return await route.abort();
    } catch {
      f.fault=true;
      await route.abort().catch(()=>{});
    }
  });
  f.p = await c.newPage();
  return f;
}

async function approved(f) {
  await f.p.goto(url);
  await click(f.p,"짝 번호 받기");
  await see(f.p,"001 234");
  assert(!(await text(f.p)).includes("가상 모의고사"));
  await jump(f,1600);
  await until(()=>f.calls.includes("claim"));
  if (!f.pending && !f.claimDelay) await see(f.p,"가상 모의고사");
}

async function scenario(name,opts,fn) {
  stage = name;
  const f = await setup(opts);
  try {
    if (!opts.skip) await approved(f);
    await fn(f,f.p);
    if (!f.allowNormal) {
      assert(!f.regular);
      if (!f.p.isClosed()) assert(await f.p.evaluate(()=>window.safeCalls));
    }
    assert(!f.fault);
    console.log(++passed,"PASS",name);
  } finally { await f.c.close(); }
}

async function cases() {
  await scenario("태블릿 연속 터치·저장 중 변경과 지우기·재접속", {phase:"entry",touch:true,width:768,height:1024},async(f,p)=>{
    const tap=(n,v)=>button(p,n+"번 "+v+"번 선택지").tap();
    let release; f.saving=new Promise(r=>{release=r;});
    await tap(1,2);await until(()=>f.calls.includes("save"));
    assert(await button(p,"2번 3번 선택지").isEnabled());
    await tap(2,3);await tap(3,4);await tap(1,5);await tap(2,3);
    await see(p,"저장 중…");
    assert(await button(p,"검산").isDisabled() && await button(p,"다음 쪽").isDisabled());
    assert.equal(await button(p,"1번 5번 선택지").getAttribute("aria-pressed"),"true");
    assert.equal(await button(p,"2번 3번 선택지").getAttribute("aria-pressed"),"false");
    assert.equal(f.calls.filter(x=>x==="save").length,1);
    release();await see(p,"저장 확인 2 / 45");
    assert.deepEqual(f.answers.slice(0,3),[5,0,4]);assert.equal(f.rev,3);
    await tap(2,1);await see(p,"저장 확인 3 / 45");
    await click(p,"다음 쪽");await button(p,"13번 1번 선택지").waitFor();
    await click(p,"앞쪽");await see(p,"저장 확인 3 / 45");
    await click(p,"사용 종료");await until(()=>f.calls.includes("end"));
    Object.assign(f,{pair:randomUUID(),token:randomUUID()});
    await approved(f);await see(p,"저장 확인 3 / 45");
    for (const [i,v] of [5,1,4].entries())
      assert.equal(await button(p,(i+1)+"번 "+v+"번 선택지").getAttribute("aria-pressed"),"true");
    assert(!f.grades);
  });
  await scenario("저장 중 원래 답으로 복원·쪽 이동 중에는 잠금", {phase:"entry",answers:Array(45).fill(1)},async(f,p)=>{
    let release; f.saving=new Promise(r=>{release=r;});
    await click(p,"1번 3번 선택지");await until(()=>f.calls.includes("save"));
    await click(p,"1번 1번 선택지");await click(p,"2번 2번 선택지");
    assert(!(await text(p)).includes("저장 확인 45 / 45"));
    release();await see(p,"저장 확인 45 / 45");
    assert.deepEqual(f.answers.slice(0,2),[1,2]);assert.equal(f.rev,3);
    f.saving=new Promise(r=>{release=r;});await click(p,"다음 쪽");await see(p,"저장 중…");
    assert(await button(p,"1번 5번 선택지").isDisabled());
    release();await see(p,"저장 확인 45 / 45");
    assert.equal(f.page,1);assert.equal(f.rev,4);
  });
  for (const lostSave of ["after","wrongRev"]) await scenario("연속 입력 중 미확인 저장 "+lostSave,
    {phase:"entry",lostSave,wrongRev:lostSave==="wrongRev"},async(f,p)=>{
      let release;f.saving=new Promise(r=>{release=r;});
      await click(p,"1번 5번 선택지");await until(()=>f.calls.includes("save"));
      await click(p,"2번 4번 선택지");release();
      await see(p,"저장을 확인하지 못했어요");await until(()=>f.calls.includes("end"));
      assert.deepEqual(f.answers.slice(0,2),[5,0]);assert.equal(f.rev,1);
      assert(!f.grades && !await p.locator("[aria-pressed]").count());
    });
  await scenario("상태 조회 중 두 답 수정과 같은 문항 재선택", {phase:"entry",answers:Array(45).fill(1)},async(f,p)=>{
    let release,save;
    f.checking=new Promise(r=>{release=r;});
    f.saving=new Promise(r=>{save=r;});
    await jump(f,6200);await until(()=>f.calls.includes("state"));
    await click(p,"1번 2번 선택지");await click(p,"2번 3번 선택지");await click(p,"1번 4번 선택지");
    await see(p,"저장 대기 중…");
    assert(await button(p,"검산").isDisabled() && await button(p,"다음 쪽").isDisabled());
    assert.equal(await button(p,"1번 4번 선택지").getAttribute("aria-pressed"),"true");
    release();await see(p,"저장 중…");await until(()=>f.calls.includes("save"));
    await click(p,"1번 5번 선택지");await click(p,"3번 4번 선택지");
    save(); await see(p,"저장 확인 45 / 45");
    assert.deepEqual(f.answers.slice(0,3),[5,3,4]);assert.equal(f.rev,3);
  });
  await scenario("45문항 전체 연속 입력·마지막 문항 지우기와 제출", {phase:"entry",touch:true,width:1024,height:768},async(f,p)=>{
    const expected=Array.from({length:45},(_,i)=>1+i%5);
    let start=0;
    for (const end of [12,20,24,28,32,36,40,45]) {
      let release; f.saving=new Promise(r=>{release=r;});
      for(let i=start;i<end;i++) await button(p,(i+1)+"번 "+expected[i]+"번 선택지").tap();
      if(end===45) await button(p,"45번 5번 선택지").tap();
      assert(await button(p,end===45?"답 검산":"다음 쪽").isDisabled());
      release();await see(p,"저장 확인 "+(end===45?44:end)+" / 45");
      if(end!==45) {
        await click(p,"다음 쪽");
        await button(p,(end+1)+"번 1번 선택지").waitFor();
      }
      start=end;
    }
    await click(p,"답 검산");assert(await button(p,"원장님께 제출").isDisabled());
    await click(p,"답 다시 보기");await button(p,"45번 5번 선택지").tap();
    await see(p,"저장 확인 45 / 45");
    assert.deepEqual(f.answers,expected);assert.equal(f.rev,52);
    await click(p,"답 검산");await click(p,"원장님께 제출");await click(p,"제출 확인");
    await see(p,"제출 완료");assert.equal(f.grades,1);
  });
  await scenario("조회 대기 중 지우기와 취소", {phase:"entry"},async(f,p)=>{
    let release; f.checking=new Promise(r=>{release=r;});
    await jump(f,6200);await until(()=>f.calls.includes("state"));
    await click(p,"1번 2번 선택지");await click(p,"1번 2번 선택지");await click(p,"2번 5번 선택지");
    release();await see(p,"저장 확인 1 / 45");
    assert.deepEqual(f.answers.slice(0,2),[0,5]); assert.equal(f.rev,1);
  });
  await scenario("조회 중 접속이 닫히면 대기 답 전송 금지", {phase:"entry"},async(f,p)=>{
    let release; f.checking=new Promise(r=>{release=r;});
    await jump(f,6200);await until(()=>f.calls.includes("state"));
    await click(p,"1번 2번 선택지");await click(p,"2번 3번 선택지");
    await click(p,"사용 종료");release();await see(p,"저장을 확인하지 못했어요"); await sleep(150);
    assert(!f.calls.includes("save"));assert.equal(f.rev,0);
  });
  await scenario("로그인 흔적 보존·진입 차단",{skip:true},async(f,p)=>{
    for (const key of ["mapl_master_mk","mapl_teacher_link_v1","mapl_student_keys_v1","maple_student_bundle_dummy","mapl_master_legacy"]) {
      await p.goto(site+"?tablet=closed&exam70=1");
      await p.evaluate(k=>sessionStorage.setItem(k,"present"),key);
      await p.goto(url);
      await see(p,"로그인 흔적이 있는 기기예요");
      assert(await p.evaluate(k=>sessionStorage.getItem(k)==="present",key));
      await p.evaluate(()=>sessionStorage.clear());
    }
    assert(!f.calls.length);
  });
  await scenario("혼합 주소 차단·주소 정리",{skip:true},async(f,p)=>{
    await p.goto(url+"&id=trial#fragment");
    await see(p,"공용 태블릿에서 선생님이 안내한 시험 주소를 새 창으로 열어 주세요.");
    assert(p.url()===url && !f.calls.length);
  });
  await scenario("승인 대기 90초·거절 창·QR 동시 진입 차단",{pending:true},async(f,p)=>{
    const other=await f.c.newPage();
    for (const otherUrl of [url,site+"?tablet=trial#"+"a".repeat(64)]) {
      await other.goto(otherUrl);
      await see(other,"다른 창에서 학생앱을 사용 중이에요. 먼저 사용을 끝내고 다시 열어 주세요.");
    }
    await jump(f,88399); await see(p,"0:01");
    await jump(f,1); await see(p,"짝 번호가 만료됐어요");
    await until(()=>f.calls.includes("end"));
  });
  await scenario("재생 실패 0건·첫 성공 1회·조기 종료 취소와 확정",{},async(f,p)=>{
    await p.evaluate(()=>{ window.failPlay=true; });
    await click(p,"듣기 시작"); await see(p,"소리가 나지 않았다면 재생을 다시 눌러 주세요.");
    assert(!f.calls.includes("start"));
    await p.evaluate(()=>{ window.failPlay=false; });
    await click(p,"듣기 시작"); await see(p,"70:00");
    assert(!await p.locator("[aria-pressed]").count());
    await p.evaluate(()=>{trialAudio.currentTime=3; Date.now=()=>1;});
    await click(p,"일시정지"); await until(()=>f.position===3);
    await jump(f,120000); await see(p,"68:00");
    await click(p,"이어서 듣기"); await click(p,"시험 일찍 끝내기"); await click(p,"취소");
    assert(!f.calls.includes("finish"));
    await click(p,"시험 일찍 끝내기"); await click(p,"풀이 종료 확인"); await see(p,"답 옮기기");
    assert(f.calls.filter(x=>x==="start").length===1 && !await p.evaluate(()=>trialAudio.src));
  });
  for (const lostStart of ["before","after"]) await scenario("시작 유실 "+lostStart,{lostStart},async(f,p)=>{
    await click(p,"듣기 시작"); await see(p,lostStart==="before" ? "시작 시각을 확인할 수 없어요" : "이어서 듣기");
    assert(f.calls.filter(x=>x==="start").length===1 && f.calls.includes("state"));
  });
  await scenario("수동 재개·실제 진행만 전송·10분·마감 동시 종료",{phase:"running",position:125},async(f,p)=>{
    await see(p,"듣기 진행 2:05"); await see(p,"14:10 마감");
    assert(await p.evaluate(()=>trialAudio.paused && trialAudio.currentTime===125));
    await click(p,"이어서 듣기");
    await jump(f,10000); await until(()=>f.calls.includes("state"));
    assert(!f.calls.includes("position"));
    await p.evaluate(()=>{trialAudio.currentTime+=6;});
    await until(()=>f.position===131);
    f.idleAt=f.endsAt;
    await jump(f,12000); await until(()=>f.calls.filter(x=>x==="state").length>=2);
    await jump(f,f.endsAt-f.now); await see(p,"접속이 끝났어요");
    assert(!await p.evaluate(()=>trialAudio.src));
  });
  await scenario("시계만 표시하고 10분 미사용 종료",{},async(f,p)=>{
    await jump(f,f.idleAt-f.now-1); await see(p,"0:01");
    await jump(f,1); await see(p,"접속이 끝났어요"); assert(!f.calls.includes("position"));
  });
  await scenario("감독시험 무입력 70분과 입력 10분 후 연결 종료",{untilEntry:true},async(f,p)=>{
    await click(p,"듣기 시작"); await see(p,"70:00"); await see(p,"80:00");
    await jump(f,61*min); await see(p,"9:00");
    await jump(f,9*min); await see(p,"답 옮기기"); await see(p,"15:00");
    await jump(f,9*min); await click(p,"1번 2번 선택지"); await see(p,"저장 확인 1 / 45");
    await jump(f,min); await see(p,"접속이 끝났어요"); assert(!f.grades);
  });
  await scenario("기존 서버가 보낸 60분 상한 유지",{},async(f,p)=>{
    await click(p,"듣기 시작"); await see(p,"70:00");
    for (let n=1;n<=7;n++) {
      await p.evaluate(v=>{trialAudio.currentTime=v;},100*n);
      await jump(f,8*min);
      await until(()=>f.position===100*n);
      await see(p,(70-8*n)+":00");
      await sleep(60);
    }
    await jump(f,f.expiresAt-f.now-1); await see(p,"0:01");
    await jump(f,1); await see(p,"접속이 끝났어요");
  });
  await scenario("70분 정각에 음원 종료·15분 입력·정각 보류",{phase:"running"},async(f,p)=>{
    await click(p,"이어서 듣기");
    await jump(f,5*min); await p.evaluate(()=>{trialAudio.currentTime=300;});
    await until(()=>f.position===300); await sleep(80);
    await jump(f,f.endsAt-f.now); await see(p,"답 옮기기"); await see(p,"15:00");
    assert(!await p.evaluate(()=>trialAudio.src));
    for (let n=0;n<3;n++) {
      await jump(f,4*min);
      await click(p,(n+1)+"번 2번 선택지"); await see(p,"저장 확인 "+(n+1)+" / 45");
    }
    await jump(f,3*min-1); await see(p,"0:01"); await jump(f,1);
    await see(p,"선생님 확인이 필요해요"); assert(!f.grades);
  });
  await scenario("저장 중 쪽 이동 잠금·지우기·8쪽 45문항·검산·제출",{phase:"entry",width:768,height:1024},async(f,p)=>{
    let unblock; f.saving=new Promise(r=>{unblock=r;});
    await click(p,"1번 2번 선택지"); await see(p,"저장 중…");
    assert(await button(p,"다음 쪽").isDisabled() && await button(p,"1번 3번 선택지").isEnabled());
    unblock(); await see(p,"저장 확인 1 / 45");
    await click(p,"1번 2번 선택지"); await see(p,"저장 확인 0 / 45");
    await click(p,"검산"); assert(await button(p,"원장님께 제출").isDisabled());
    await click(p,"답 다시 보기");
    for (const [width,height] of [[360,800],[1024,768],[768,1024]]) {
      await p.setViewportSize({width,height});
      assert(await fits(p));
      assert(await p.evaluate(()=>Array.from(document.querySelectorAll("button")).every(el=>el.offsetHeight>=44 && el.offsetWidth>=44)));
    }
    for (let i=0;i<45;i++) {
      if ([12,20,24,28,32,36,40].includes(i)) await click(p,"다음 쪽");
      await click(p,(i+1)+"번 "+(1+i%5)+"번 선택지");
      await see(p,"저장 확인 "+(i+1)+" / 45");
    }
    assert(f.answers.every((v,i)=>v===1+i%5) && f.page===7 && f.rev===54);
    await click(p,"답 검산"); await click(p,"원장님께 제출"); await click(p,"제출 확인");
    await see(p,"제출 완료"); await until(()=>f.calls.includes("end"));
    assert(f.grades===1 && !(await text(p)).includes("가상 모의고사"));
    assert(await p.evaluate(async()=> !localStorage.length && !sessionStorage.length && !history.state &&
      !(await caches.keys()).length && !document.cookie));
  });
  for (const lostSave of ["before","after","wrongRev"]) await scenario("저장 미확인 "+lostSave,
    {phase:"entry",page:2,lostSave,wrongRev:lostSave==="wrongRev"},async(f,p)=>{
      await click(p,"21번 5번 선택지"); await see(p,"저장을 확인하지 못했어요");
      assert(f.answers[20]===(lostSave==="before"?0:5) && !f.grades && !await p.locator("[aria-pressed]").count());
    });
  for (const lostSubmit of ["before","after","twice"]) await scenario("제출 유실 "+lostSubmit,
    {phase:"entry",answers:Array(45).fill(1),lostSubmit},async(f,p)=>{
      await click(p,"검산"); await click(p,"원장님께 제출");
      await button(p,"제출 확인").evaluate(b=>{b.click();b.click();});
      await see(p,"제출 완료");
      assert(f.grades===1 && f.calls.filter(x=>x==="submit").length===(lostSubmit==="after"?1:2));
      assert(f.calls.indexOf("state")>f.calls.indexOf("submit"));
    });
  await scenario("응답 유실 뒤 A·B 교대와 A 재승인",{phase:"entry",page:2,rev:20,
    answers:Array.from({length:45},(_,i)=>i<20?1:0),lostSave:"after"},async(f,p)=>{
    await click(p,"21번 5번 선택지"); await see(p,"저장을 확인하지 못했어요");
    await until(()=>f.calls.includes("end") && f.rev===21);
    const a={answers:f.answers, rev:f.rev, page:f.page};
    Object.assign(f,{pair:randomUUID(),token:randomUUID(),answers:Array(45).fill(0),rev:0,page:0,lostSave:null});
    await approved(f);
    await see(p,"저장 확인 0 / 45");
    assert(!await p.locator('[aria-pressed="true"]').count());
    await click(p,"1번 3번 선택지"); await see(p,"저장 확인 1 / 45"); await click(p,"사용 종료");
    await until(()=>f.calls.filter(x=>x==="end").length===2);
    Object.assign(f,a,{pair:randomUUID(),token:randomUUID()});
    await approved(f); await see(p,"저장 확인 21 / 45");
    assert(await button(p,"21번 5번 선택지").getAttribute("aria-pressed")==="true");
    await click(p,"21번 5번 선택지"); await see(p,"저장 확인 20 / 45");
    await click(p,"앞쪽"); await click(p,"앞쪽");
    assert(await button(p,"1번 1번 선택지").getAttribute("aria-pressed")==="true");
  });
  await scenario("저장 중 입력 마감·늦은 응답 차단",{phase:"entry"},async(f,p)=>{
    let unblock; f.saving=new Promise(r=>{unblock=r;});
    await click(p,"1번 1번 선택지"); await until(()=>f.calls.includes("save"));
    await click(p,"2번 3번 선택지");
    await jump(f,15*min); await see(p,"선생님 확인이 필요해요");
    unblock(); await until(()=>f.calls.includes("end"));
    assert.equal(f.calls.filter(x=>x==="save").length,1);
    assert(!await p.locator("[aria-pressed]").count() && f.grades===0);
  });
  await scenario("실제 창 포커스 이탈 즉시 가림·음원 정리",{phase:"running"},async(f,p)=>{
    await click(p,"이어서 듣기");
    assert(await p.evaluate(()=>{
      dispatchEvent(new Event("blur"));
      return !document.body.textContent.includes("가상 모의고사") && trialAudio.paused && !trialAudio.src;
    }));
    await until(()=>f.calls.includes("end"));
  });
  await scenario("듣기 파일 오류 시 시작 차단",{},async(f,p)=>{
    await until(()=>p.evaluate(()=>!!window.trialAudio?.src));
    await p.evaluate(()=>trialAudio.onerror()); await see(p,"듣기를 확인할 수 없어요");
    assert(!f.calls.includes("start") && !f.calls.includes("prepare"));
  });
  await scenario("권한 403 응답 본문 무시",{phase:"entry",denied:"state"},async(f,p)=>{
    await jump(f,7000); await see(p,"연결을 확인할 수 없어요"); assert(!await p.locator("[aria-pressed]").count());
  });
  await scenario("이탈 시 가림·늦은 승인 회수",{skip:true},async(f,p)=>{
    let unblock; f.claimDelay=new Promise(r=>{unblock=r;});
    await approved(f); await p.evaluate(()=>dispatchEvent(new Event("pagehide")));
    unblock(); await until(()=>f.calls.filter(x=>x==="end").length===2);
    assert(!(await text(p)).includes("가상 모의고사") && !f.calls.includes("audio"));
  });
  await scenario("숨김·복원·뒤로가기·새로고침",{phase:"entry"},async(f,p)=>{
    await p.evaluate(()=>{
      Object.defineProperty(document,"hidden",{value:true});
      document.dispatchEvent(new Event("visibilitychange"));
      dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));
    });
    await see(p,"접속이 끝났어요"); await until(()=>f.calls.includes("end"));
    await p.reload(); await see(p,"짝 번호 받기");
    await p.goto(site+"?exam70=trial"); await p.goBack();
    assert(!(await text(p)).includes("가상 모의고사") && f.calls.filter(x=>x==="wait").length===1);
  });
  await scenario("단절·종료 확인 전 교대 보류",{phase:"entry",lostEnd:true},async(f,p)=>{
    await p.evaluate(()=>dispatchEvent(new Event("offline")));
    await see(p,"종료 확인 전에는 기기를 넘기지 마세요. 선생님을 불러 주세요.");
    const other=await f.c.newPage(); await other.goto(url);
    await see(other,"다른 창에서 학생앱을 사용 중이에요. 먼저 사용을 끝내고 다시 열어 주세요.");
    assert(!await p.locator("[aria-pressed]").count());
  });
  await scenario("일반 공용 QR 먼저 실행·시험 동시 차단",{skip:true,allowNormal:true},async(f,p)=>{
    await p.goto(site+"?tablet=trial#"+"a".repeat(64)); await see(p,"사용 종료");
    const other=await f.c.newPage(); await other.goto(url);
    await see(other,"다른 창에서 학생앱을 사용 중이에요. 먼저 사용을 끝내고 다시 열어 주세요.");
    assert(f.exchange && !f.calls.length);
    await p.getByRole("tab",{name:"더보기"}).click();
    await p.getByText("모의고사",{exact:true}).first().click();
    await p.getByText("2026년 9월 · 고1",{exact:true}).first().click();
    await p.getByText("듣기 없이 풀기 (50분)",{exact:true}).click();
    await p.getByText("⏱ 50분 시작",{exact:true}).click();
    await see(p,"시험 끝내기");
    assert(await p.evaluate(()=>!!localStorage.getItem("maple_mock_active_mock")));
    await p.evaluate(()=>{Object.defineProperty(document,"hidden",{value:true});document.dispatchEvent(new Event("visibilitychange"));});
    await see(p,"태블릿 연결이 끝났어요");
    assert(!await p.evaluate(()=>localStorage.getItem("maple_mock_active_mock")));
  });
  await scenario("일반 개인 로그인·홈 유지",{skip:true,allowNormal:true},async(f,p)=>{
    await p.goto(site+"?id=mock&t="+"b".repeat(64)); await see(p,"태블릿에서 열기");
    assert(!f.calls.length && await p.evaluate(()=>!!localStorage.getItem("mapl_student_link_v1")));
  });
  if (process.env.SKIP_NATIVE_MP3 === "1") return console.log("SKIP native MP3");
  await scenario("가상 MP3 브라우저 디코딩·끝 위치",{native:true},async(f,p)=>{
    await click(p,"듣기 시작"); await see(p,"듣기를 마쳤어요");
    assert(f.audioDone && f.position>2 && f.position<3);
  });
}

(async()=>{
  const engine=process.env.WEBKIT ? webkit : chromium;
  browser=await engine.launch({headless:true,executablePath:process.env.WEBKIT || process.env.CHROME});
  await cases();
})().catch(e=>{
  console.error("FAIL",stage,e.name,e.stack?.match(/exam70\.browser\.cjs:\d+:\d+/g));
  process.exitCode=1;
}).finally(()=>browser?.close());
