// 가상 자료만 사용. 실제 화면을 묶고 모든 요청을 가짜 마더텅 서버(mother-server.mjs)로 처리한다.
// CHROME=브라우저 경로 SHOTS=사진 폴더(선택) NODE_PATH=playwright-core 자리 node tests/mother241.cjs
const {chromium}=require("playwright-core"),build=require("esbuild").build;
const assert=require("node:assert/strict");
const origin="https://virtual.invalid",shots=process.env.SHOTS;
const app=`
import React,{useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {MotherSheet} from "./src/screens/books/MotherSheet.jsx";
import "./src/screens/books/books.css";
const opt=new URLSearchParams(location.search),mini=opt.has("mini");
const book={bookId:"77",name:mini?"마더텅 노란책 미니":"마더텅 빨간책 2027 고2 12회",omr:mini?{code:"b3",rounds:24,count:8}:{code:"r2",rounds:12,count:45}};
const homes=[{id:"0f0f0f0f-1111-4222-8333-444444444444",day:"2026-12-26",round:3,first:1},{id:"1f0f0f0f-1111-4222-8333-444444444444",day:"2026-12-27",round:4,first:18}];
const tasks=opt.has("home")?homes.map(t=>({...t,code:"r2",bookId:"77",submitted:false})):[];
const map=new Map();window.map=map;
function App(){
  const busy=useRef(false),[shelf,go]=useState(false);
  return shelf?<button onClick={()=>go(false)}>교재 열기</button>:
    <MotherSheet book={book} studentId="virtual" onBack={()=>go(true)} onMenu={()=>{}} busyRef={busy} drafts={map} tasks={tasks}/>;
}
createRoot(document.getElementById("app")).render(<App/>);`;
async function main(){
  const {fakeMother}=await import(process.env.MOTHER_SERVER||"./mother-server.mjs");
  const bundle=await build({bundle:true,jsx:"automatic",outdir:"virtual",write:false,
    stdin:{contents:app,loader:"jsx",resolveDir:process.cwd()},define:{"import.meta.env":"{}"},
    plugins:[{name:"local",setup(b){
      const stub={config:'export const WORKER_ORIGIN=location.origin;',
        auth:'export const IS_STAFF_VIEW=location.search.includes("staff");',
        bundle:'export const getSelfAccessToken=()=>"virtual";',
        tablet:'export const isTablet=()=>location.search.includes("tablet"),beforeTabletEnd=fn=>{window.leave=fn;return ()=>{};};'};
      b.onResolve({filter:/core\/(config|auth|bundle|tablet)\.jsx?$/},a=>({path:a.path.split("/").pop().split(".")[0],namespace:"mock"}));
      b.onLoad({filter:/.*/,namespace:"mock"},a=>({contents:stub[a.path]}));
    }}]});
  const file=ext=>bundle.outputFiles.find(f=>f.path.endsWith(ext)).text;
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:["--no-sandbox"]});
  const errors=[],leaks=[];
  async function device(server,width=390){
    const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:2,locale:"ko-KR",timezoneId:"Asia/Seoul",serviceWorkers:"block"});
    const d={ctx,delay:0};
    await ctx.route("**/*",async r=>{
      const url=new URL(r.request().url());
      if(url.origin!==origin){leaks.push(url.href);return r.abort();}
      if(url.pathname==="/")return r.fulfill({contentType:"text/html",body:'<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/app.css"><style>body{font-family:Pretendard,"Noto Sans CJK KR",sans-serif;padding:12px;margin:0;background:#f5f6fa}</style><div id="app"></div><script src="/app.js"></script></html>'});
      if(url.pathname==="/app.js")return r.fulfill({contentType:"text/javascript",body:file(".js")});
      if(url.pathname==="/app.css")return r.fulfill({contentType:"text/css",body:file(".css")});
      if(url.pathname.startsWith("/mother/")){
        if(url.pathname==="/mother/review")return r.fulfill({json:{success:true,rounds:[]}});
        let out;
        try{out=await server.handle(url.pathname,r.request().postDataJSON());}catch{return r.abort();}
        if(url.pathname==="/mother/state"&&d.delay)await new Promise(x=>setTimeout(x,d.delay));
        return r.fulfill({status:out.status,json:out.data}).catch(()=>{});
      }
      leaks.push(url.pathname);return r.abort();
    });
    d.open=async(q="")=>{
      if(d.page)await d.page.close();
      const p=d.page=await ctx.newPage();
      p.setDefaultTimeout(4000);p.on("pageerror",e=>errors.push(e.message));
      p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
      await p.goto(origin+"/?"+q);return p;
    };
    d.click=name=>d.page.getByRole("button",{name,exact:typeof name==="string"}).first().click();
    d.has=t=>d.page.getByText(t,{exact:false}).first().waitFor();
    d.gone=async t=>{await d.page.waitForTimeout(120);assert.equal(await d.page.getByText(t,{exact:false}).count(),0,t+" 가 남아 있음");};
    d.fill=async(from,to,v=3)=>{for(let n=from;n<=to;n++){
      const b=d.page.getByRole("button",{name:n+"번 답 "+v,exact:true});
      if(!await b.count())await d.click("다음 OMR");
      await b.click();}};
    d.shot=async name=>{
      const over=await d.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert.ok(over<=0,name+" 옆으로 "+over+"px 넘침");
      if(shots)await d.page.screenshot({path:shots+"/"+name+".png",fullPage:true});};
    return d;
  }
  const ok=t=>console.log("PASS "+t);
  try{
    const server=fakeMother(),phone=await device(server),tab=await device(server,820);
    // 1. 폰에서 18개 쓰고 창을 닫았다 새로 열기
    await phone.open();await phone.click("2회");await phone.gone("불러왔어요");
    await phone.fill(1,12);await phone.has("이 폰에 저장됨");await phone.fill(13,18);await phone.shot("쓰는중-390");
    await phone.click("‹ 회차 선택");await phone.click(/2회\s*18개 씀/);
    await phone.has("전에 쓰던 답 18개를 불러왔어요");await phone.has("19번부터");await phone.shot("이어쓰기-390");
    await phone.open();await phone.has("18개 씀");await phone.click(/2회/);await phone.has("전에 쓰던 답 18개");
    await phone.has("자동 저장됨");
    ok("폰: 나갔다 오기, 창 닫고 새로 열기 모두 18개");
    // 2. 태블릿에서 이어 쓰고 끝내기 단추
    await tab.open("tablet");await tab.has("18개 씀");await tab.click(/2회/);await tab.has("전에 쓰던 답 18개");await tab.shot("이어쓰기-태블릿820");
    await tab.fill(19,30,4);await tab.has("쪽을 넘기면 저장돼요");
    await tab.page.evaluate(()=>window.leave());
    assert.equal(await tab.page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    await phone.open();await phone.has("30개 씀");ok("태블릿에서 이어 쓰고 끝내도 폰에 30개, 태블릿 기기에는 안 남음");
    // 3. 늦게 도착한 서버 답
    tab.delay=700;await tab.open("tablet");await tab.has("쓰던 답 확인 중");await tab.shot("확인중-태블릿820");await tab.click(/^2회/);
    await tab.has("전에 쓰던 답 30개");await tab.page.getByRole("button",{name:"31번 답 1",exact:true}).waitFor();
    tab.delay=0;ok("서버 답이 늦게 와도 불러오고 이어 쓸 쪽으로 간다");
    // 4. 인터넷 끊김
    await phone.click(/^5회/);await phone.fill(1,12);server.mode="offline";await phone.fill(13,14);await phone.click("다음 OMR");
    await phone.has("이 폰에는 남아 있어요");await phone.shot("끊김-390");
    await phone.open();await phone.has("불러오지 못했어요");await phone.has("14개 씀");await phone.shot("끊김목록-390");
    server.mode="ok";await phone.click("다시 불러오기");await phone.gone("불러오지 못했어요");
    await tab.open("tablet");await tab.has("14개 씀");ok("끊긴 채 쓴 답이 이어진 뒤 서버로 감");
    // 5. 모두 지우기
    await phone.click(/^5회/);await phone.click("답 모두 지우기");await phone.shot("지우기-390");await phone.click("그대로 두기");
    await phone.click("답 모두 지우기");await phone.click("모두 지우기");await phone.has("0 / 45개");
    await phone.click("‹ 회차 선택");await phone.gone("14개 씀");
    await tab.page.evaluate(()=>window.dispatchEvent(new Event("online")));await tab.gone("14개 씀");ok("모두 지우기가 두 기기에 다 됨");
    // 6. 제출과 점수, 두 번째 응시
    await phone.click(/^2회/);await phone.fill(31,45);await phone.click("답안 확인");await phone.shot("확인-390");
    await phone.click("제출하고 채점하기");await phone.has("제출 완료");await phone.click("다른 회차 풀기");await phone.has("점");
    await phone.page.getByRole("button",{name:/2회\s*\d+점/}).waitFor();
    await phone.click(/독해만/);await phone.click(/^1회/);
    for(let n=18;n<=45;n++){const b=phone.page.getByRole("button",{name:n+"번 답 3",exact:true});if(!await b.count())await phone.click("다음 OMR");await b.click();}
    await phone.click("답안 확인");await phone.click("제출하고 채점하기");await phone.has("제출 완료");await phone.click("다른 회차 풀기");
    await phone.page.getByRole("button",{name:/1회\s*100점/}).waitFor();ok("독해만 63점은 회차 단추에 100점");
    await phone.click(/듣기 포함/);await phone.click(/^2회/);await phone.gone("불러왔어요");await phone.has("0 / 45개");
    await phone.fill(1,5);await phone.click("‹ 회차 선택");await phone.has("5개 씀");await phone.shot("회차-390");
    await phone.click(/^2회/);await phone.fill(6,45);await phone.click("답안 확인");await phone.click("제출하고 채점하기");await phone.has("제출 완료");
    await phone.click("다른 회차 풀기");await phone.page.getByRole("button",{name:/2회\s*\d+ · \d+점/}).waitFor();
    assert.equal(server.drafts.size,0);assert.equal(server.attempts.length,3);ok("두 번 낸 회차는 점수 둘 다, 쓰던 답은 서버에서도 지워짐");
    // 7. 답장을 못 받은 제출
    await phone.click(/^6회/);await phone.fill(1,45);await phone.click("답안 확인");
    const real=server.handle;server.handle=async(path,body)=>{const r=await real(path,body);if(path==="/mother/grade")throw new Error("lost");return r;};
    await phone.click("제출하고 채점하기");await phone.has("연결이 끊겼어요");server.handle=real;
    await phone.page.evaluate(()=>window.dispatchEvent(new Event("online")));await phone.has("이미 제출한 답안이에요");await phone.shot("이미제출-390");
    await phone.click("회차 선택으로");await phone.page.getByRole("button",{name:/6회\s*100점/}).waitFor();
    assert.equal(server.attempts.length,4);ok("답장을 못 받은 제출은 한 건만 남고 다시 안 냄");
    // 8. 숙제
    await phone.open("home");await phone.click(/12월 26일/);await phone.fill(1,20);await phone.click("‹ 회차 선택");await phone.has("이어 쓰기");
    await phone.shot("숙제-390");await phone.click(/3회\s*숙제\s*20개 씀/);await phone.has("전에 쓰던 답 20개");await phone.has("숙제 · 3회");
    await phone.click("‹ 회차 선택");await phone.page.getByLabel("연습으로만 풀기").check();await phone.click(/^3회$/);await phone.has("0 / 45개");
    ok("숙제와 연습의 쓰던 답이 따로");
    for(const w of [320,360]){const d=await device(server,w);await d.open("home&tablet");await d.has("20개 씀");await d.shot("숙제-"+w);
      await d.click(/12월 26일/);await d.has("전에 쓰던 답 20개");await d.shot("이어쓰기-"+w);await d.click("답 모두 지우기");await d.shot("지우기-"+w);
      await d.click("그대로 두기");await d.click("6~7쪽 33~40번");await d.click("‹ 회차 선택");await d.click(/듣기 포함/);await d.shot("회차-"+w);}
    // 9. 미니, 선생님 화면, 새 기능이 없는 서버
    const small=fakeMother({count:8,rounds:24}),m=await device(small,360);
    await m.open("mini");await m.click("24회");await m.fill(1,5);await m.click("‹ 회차 선택");await m.has("5개 씀");await m.shot("미니-360");
    await m.open("mini");await m.click(/^24회/);await m.fill(6,8);await m.click("답안 확인");await m.click("제출하고 채점하기");await m.has("제출 완료");
    const before=server.calls.length,s=await device(server,390);
    await s.open("staff");await s.click(/^1회/);await s.fill(1,3);await s.gone("저장");await s.click("‹ 회차 선택");await s.has("3개 씀");
    assert.equal(server.calls.length,before);assert.equal(await s.page.evaluate(()=>localStorage.length),0);ok("미니 정상, 선생님 화면은 읽지도 보내지도 않음");
    const old=fakeMother();old.mode="old";const o=await device(old,390);
    await o.open();await o.click(/^1회/);await o.fill(1,13);await o.has("이 폰에 저장됨");await o.open();await o.has("13개 씀");await o.gone("불러오지 못했어요");
    assert.equal(old.calls.length,2);ok("서버에 새 기능이 없어도 폰에서는 이어 쓰기가 됨");
    assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);ok("밖으로 나간 요청 0, 화면 오류 0");
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e.message,e.stack.split("\n").filter(s=>s.includes("mother241")).join("\n"));process.exitCode=1;});
