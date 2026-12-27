// 가상 자료만 사용. 실제 화면을 묶고 모든 요청을 가짜 마더텅 서버(mother-server.mjs)로 처리한다.
// CHROME=브라우저 경로 SHOTS=사진 폴더(선택) NODE_PATH=playwright-core 자리 node tests/mother-omr.cjs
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
const auth={student:"virtual",token:"x"};
const map=new Map();window.map=map;
function App(){
  const busy=useRef(false),[shelf,go]=useState(false);
  return shelf?<button onClick={()=>go(false)}>교재 열기</button>:
    <MotherSheet book={book} studentId="virtual" onBack={()=>go(true)} onMenu={()=>{}} busyRef={busy} drafts={map} tasks={tasks} auth={opt.has("notes")?auth:null}/>;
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
        tablet:'export const tabletConnected=()=>true,isTablet=()=>location.search.includes("tablet"),beforeTabletEnd=fn=>{window.leave=fn;return ()=>{};};'};
      b.onResolve({filter:/core\/(config|auth|bundle|tablet)\.jsx?$/},a=>({path:a.path.split("/").pop().split(".")[0],namespace:"mock"}));
      // 본문노트 창은 무엇을 열라고 했는지만 본다.
      b.onLoad({filter:/notebook\/Notebook\.jsx$/},()=>({loader:"jsx",contents:'export default ({assignment,close})=><dialog open className="fake-note"><b>{assignment.id}</b><i>{assignment.title}</i><button onClick={close}>노트 닫기</button></dialog>;'}));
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
        let out;
        try{out=await server.handle(url.pathname,r.request().postDataJSON());}catch{return r.abort();}
        if(url.pathname==="/mother/state"&&d.delay)await new Promise(x=>setTimeout(x,d.delay));
        return r.fulfill({status:out.status,json:out.data}).catch(()=>{});
      }
      // [254차수] 스크립트 자료는 1회(2024년 3월 고2)에만 있다. 소리는 없어도 화면은 나온다.
      if(url.pathname.startsWith("/files/mock-audio/"))return url.pathname.endsWith("2024-03-g2-clips.json")?r.fulfill({json:{examId:"2024-03-g2",title:"가상 회차",
        items:[["1",1],["3",3],["7",2],["9",1],["16~17",2]].map(([no,n])=>({no,sentences:Array.from({length:n},(_,i)=>({id:no+"-"+(i+1),speaker:"M (남자)",text:"Bring ____.",answers:["chalk"],say:"초크",why:"가상 해설",start:1,end:2}))}))}}):r.fulfill({status:404,body:""});
      if(url.pathname==="/api/notebooks/shelf-r2/contents")return r.fulfill({json:{rows:[1,2,3].map(round=>({round,exam:"2024-0"+(round+2)+"-g2",numbers:[21,22,23,24,29,30,31,32,33,34,35,36,37,38,39,40,41]}))}});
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
    d.fill=async(from,to,v=3)=>{await d.page.locator(".ms-spread").waitFor();for(let n=from;n<=to;n++){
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
    // 6. 제출하면 결과표, 다시 누르면 같은 결과표
    await phone.click(/^2회/);await phone.fill(31,45);await phone.click("답안 확인");await phone.shot("확인-390");
    await phone.click("제출하고 채점하기");await phone.has("제출 완료");await phone.has("틀린 번호를 책에서 다시 풀어 보세요");assert.equal(await phone.page.getByRole("button",{name:/다시 응시/}).count(),0);
    assert.equal(await phone.page.getByRole("button",{name:/정답/}).count(),0);await phone.shot("제출완료-390");
    await phone.click("‹ 회차 선택");await phone.page.getByRole("button",{name:/2회\s*\d+점/}).click();
    await phone.has(/\d+월 \d+일 응시 · 1~45번/);await phone.click(/내가 쓴 답 보기/);await phone.has("4 ✕");await phone.shot("결과다시-390");
    await phone.open();await phone.page.getByRole("button",{name:/2회\s*\d+점/}).click();await phone.has("응시 · 1~45번");
    ok("낸 회차를 누르면 결과표, 앱을 닫았다 열어도 같음");
    // 7. 다시 응시는 한 번 더만
    await phone.click("2회 다시 응시");await phone.has("2회를 다시 응시할까요?");await phone.shot("다시응시-390");await phone.click("돌아가기");
    await phone.click("2회 다시 응시");await phone.click("다시 응시하기");await phone.has("0 / 45개");await phone.has("2번째 응시");
    await phone.fill(1,5);await phone.click("‹ 회차 선택");await phone.has("5개 씀");await phone.shot("회차-390");
    await phone.click(/^2회/);await phone.fill(6,28);await phone.fill(29,29,4);
    await phone.click("8쪽 41~45번");await phone.fill(41,42);await phone.fill(43,45,1);await phone.click("답안 확인");
    // 8. 빈칸 두고 제출
    await phone.has("쓴 답 34개");await phone.has("안 쓴 답 11개");await phone.shot("빈칸-390");
    await phone.click("빈칸 두고 제출하기");await phone.has("30~40번은 틀린 것으로 채점돼요");await phone.shot("빈칸묻기-390");await phone.click("돌아가서 채우기");
    await phone.fill(30,38);await phone.click(/8쪽/);await phone.click("답안 확인");await phone.click("빈칸 두고 제출하기");await phone.has("39번 · 40번은");await phone.click("그대로 제출하기");
    await phone.has("두 번 모두 응시했어요");await phone.has("안 씀 2개");await phone.has("틀림 4개");await phone.has("또 틀림");await phone.shot("두번-390");
    assert.equal(await phone.page.getByRole("button",{name:"2회 다시 응시"}).count(),0);
    await phone.click(/1번째 응시/);await phone.has("틀림 12개");
    await phone.click("‹ 회차 선택");await phone.page.getByRole("button",{name:/2회\s*\d+ · \d+점/}).waitFor();
    assert.equal(server.drafts.size,0);assert.equal(server.attempts.length,2);
    ok("다시 응시는 빈칸에서 새로, 두 번 뒤에는 단추가 없음. 빈칸은 안 씀으로 따로 셈");
    // 9. 독해만 = 듣기 안 함
    await phone.click(/독해만/);await phone.click(/^1회/);await phone.fill(18,45);await phone.click("답안 확인");await phone.click("제출하고 채점하기");
    await phone.has("듣기 안 함");await phone.has("독해 63 / 63점 + 듣기 37점");await phone.click("‹ 회차 선택");await phone.page.getByRole("button",{name:/1회\s*100점/}).waitFor();
    // 듣기 포함으로 열고 1~17번을 비운 연습 → 독해만으로 바꾸기
    await phone.click(/듣기 포함/);await phone.click(/^4회/);await phone.click("4~5쪽 25~32번");await phone.fill(25,30);await phone.click(/8쪽/);await phone.fill(41,45);await phone.click("답안 확인");
    await phone.click("빈칸 두고 제출하기");await phone.has("듣기를 안 했나요?");await phone.shot("듣기묻기-390");await phone.click("독해만으로 바꾸기");
    await phone.has("독해만 답안지로 바꿨어요");await phone.has("11 / 28개");await phone.click(/8쪽/);await phone.click("답안 확인");await phone.click("빈칸 두고 제출하기");
    await phone.has(/안 쓴 문제가 17개/);await phone.click("그대로 제출하기");await phone.has("듣기 안 함");await phone.shot("독해결과-390");
    await phone.click("‹ 회차 선택");ok("독해만은 듣기 만점 + 듣기 안 함, 1~17번을 비우면 독해만으로 바꿀 수 있음");
    // 10. 답장을 못 받은 제출, 다른 기기에서 두 번 다 낸 회차
    await phone.click(/듣기 포함/);await phone.click(/^6회/);await phone.fill(1,45);await phone.click("답안 확인");
    const real=server.handle;server.handle=async(path,body)=>{const r=await real(path,body);if(path==="/mother/grade")throw new Error("lost");return r;};
    await phone.click("제출하고 채점하기");await phone.has("연결이 끊겼어요");server.handle=real;
    const n6=server.attempts.length;await phone.page.evaluate(()=>window.dispatchEvent(new Event("online")));await phone.has("응시 · 1~45번");await phone.has("모두 맞았어요!");
    assert.equal(server.attempts.length,n6);await phone.click("‹ 회차 선택");await phone.page.getByRole("button",{name:/6회\s*100점/}).waitFor();
    ok("답장을 못 받은 제출은 한 건만 남고 결과표가 열림");
    await tab.open("tablet");await tab.click(/^6회/);await tab.click("6회 다시 응시");await tab.click("다시 응시하기");await tab.fill(1,45,2);await tab.click("답안 확인");
    await phone.click(/^6회/);await phone.click("6회 다시 응시");await phone.click("다시 응시하기");await phone.fill(1,45,1);await phone.click("답안 확인");
    await tab.click("제출하고 채점하기");await tab.has("두 번 모두 응시했어요");
    await phone.click("제출하고 채점하기");await phone.page.waitForTimeout(400);
    assert.equal(server.attempts.length,n6+1);await phone.has("두 번 모두 응시했어요");ok("두 기기가 마지막 한 번을 다투면 하나만 저장되고 둘 다 결과를 봄");
    // 11. 결과표에서 본문노트와 TEST
    await phone.open("notes");await phone.click(/^2회/);await phone.click("40번 본문노트와 TEST");await phone.shot("본문노트-390");await phone.click("40번 본문노트");
    await phone.has("shelf-r2-2-40-note");await phone.has("2회 40번 본문노트 · 2024년 4월");await phone.click("노트 닫기");
    assert.equal(await phone.page.getByRole("button",{name:"43번 본문노트와 TEST"}).count(),0);
    await phone.click(/1번째 응시/);await phone.click("‹ 회차 선택");ok("번호를 누르면 그 지문의 본문노트와 TEST, 자료가 없는 번호에는 단추 없음");
    // 12. 복습 화면
    await phone.click(/내 점수와 복습할 문제/);await phone.has("두 번 응시한 회차는 점수를 둘 다");await phone.shot("복습-390");
    await phone.click(/독해만/);await phone.has("듣기 37점은 만점으로");await phone.shot("복습독해-390");ok("복습 화면도 점수 둘 다, 듣기 만점");
    // 8. 숙제
    await phone.open("home");await phone.click(/12월 26일/);await phone.fill(1,20);await phone.click("‹ 회차 선택");await phone.has("이어 쓰기");
    await phone.shot("숙제-390");await phone.click(/3회\s*숙제\s*20개 씀/);await phone.has("전에 쓰던 답 20개");await phone.has("숙제 · 3회");
    await phone.click("‹ 회차 선택");await phone.page.getByLabel("연습으로만 풀기").check();await phone.click(/^3회$/);await phone.has("0 / 45개");
    await phone.click("‹ 회차 선택");await phone.click(/12월 26일/);await phone.fill(21,45);await phone.click("답안 확인");await phone.click("제출하고 채점하기");
    await phone.has("12월 26일 숙제로 제출했어요");await phone.click("‹ 회차 선택");await phone.click(/제출한 숙제 1개 보기/);await phone.has("결과 보기");await phone.shot("숙제낸뒤-390");
    assert.equal(await phone.page.getByText("다시 제출").count(),0);
    await phone.click(/12월 26일/);await phone.click("3회 다시 응시");await phone.click("다시 응시하기");await phone.has("숙제 · 3회 · 2번째 응시");await phone.click("‹ 회차 선택");
    await phone.open();await phone.click(/^3회/);await phone.has("응시 · 1~45번");await phone.click("3회 연습으로 풀기");await phone.has("연습 · 숙제에 반영 안 됨");
    ok("숙제와 연습이 따로, 낸 숙제는 결과 보기, 지난 숙제는 연습으로만");
    for(const w of [320,360]){const d=await device(server,w);await d.open("notes&tablet");await d.click(/^2회/);await d.click("40번 본문노트와 TEST");await d.click(/내가 쓴 답 보기/);await d.shot("두번-"+w);
      await d.open("tablet");await d.click(/독해만/);await d.click(/^4회/);await d.shot("독해결과-"+w);await d.click("4회 다시 응시");await d.shot("다시응시-"+w);await d.click("돌아가기");
      const home=[...server.attempts].length;assert.ok(home);await d.open("home&tablet");await d.click(/12월 27일/);if(w===320)await d.fill(18,37);await d.click("‹ 회차 선택");await d.has("20개 씀");await d.shot("숙제-"+w);
      await d.click(/12월 27일/);await d.has("전에 쓰던 답 20개");await d.shot("이어쓰기-"+w);await d.click("답 모두 지우기");await d.shot("지우기-"+w);
      await d.click("그대로 두기");await d.click(/8쪽/);await d.click("답안 확인");await d.shot("빈칸-"+w);await d.click("빈칸 두고 제출하기");await d.shot("빈칸묻기-"+w);await d.click("돌아가서 채우기");await d.click("‹ 회차 선택");await d.click(/듣기 포함/);await d.shot("회차-"+w);}
    // 9. 미니, 선생님 화면, 새 기능이 없는 서버
    const small=fakeMother({count:8,rounds:24}),m=await device(small,360);
    await m.open("mini");await m.click("24회");await m.fill(1,5);await m.click("‹ 회차 선택");await m.has("5개 씀");await m.shot("미니-360");
    await m.open("mini");await m.click(/^24회/);await m.fill(6,8);await m.click("답안 확인");await m.click("제출하고 채점하기");await m.has("제출 완료");await m.click("‹ 회차 선택");await m.click(/^24회/);await m.click("24회 다시 응시");await m.click("다시 응시하기");await m.has("0 / 8개");
    const before=server.calls.length,s=await device(server,390);
    await s.open("staff");await s.click(/^1회/);await s.fill(1,3);await s.gone("저장");await s.click("‹ 회차 선택");await s.has("3개 씀");
    assert.equal(server.calls.length,before);assert.equal(await s.page.evaluate(()=>localStorage.length),0);ok("미니 정상, 선생님 화면은 읽지도 보내지도 않음");
    // 10. 틀린 듣기 번호만 스크립트 공부
    const c=await device(fakeMother(),360);
    await c.open();await c.click("1회");await c.fill(1,2);await c.fill(3,3,4);await c.fill(4,6);await c.fill(7,7,1);await c.fill(8,8);await c.fill(9,9,2);await c.fill(10,45);
    await c.click("답안 확인");await c.click("제출하고 채점하기");await c.has("3번, 7번, 9번만 나와요");await c.shot("스크립트단추-360");
    await c.click(/^틀린 듣기 스크립트 공부/);await c.has("틀린 듣기 스크립트");
    assert.deepEqual(await c.page.getByRole("button",{name:/문장 끝$/}).allInnerTexts().then(a=>a.map(t=>t.split(/\s/)[0])),["3번","7번","9번"]);await c.shot("스크립트목록-360");
    await c.click("처음부터 하기");const seen=[];
    for(let k=0;k<6;k++){seen.push((await c.page.locator("h2").first().innerText()).split(" ")[0]);await c.click(k<5?"다음 ›":"목록으로");}
    assert.deepEqual(seen,["3-1","3-2","3-3","7-1","7-2","9-1"]);
    await c.click("‹ 결과로");await c.has("틀린 번호를 책에서 다시 풀어 보세요");ok("틀린 듣기 번호의 문장만 차례로 나오고, 닫으면 결과표로 돌아감");
    // [258차수] 다시 응시하는 답을 쓰는 동안에는 듣기 정답이 나오는 스크립트를 잠근다
    await c.has("독해 정답은 알려 주지 않아요");
    // 연습으로 낸 3회 결과표를 보는 동안, 같은 3회 숙제를 쓰고 있으면 잠긴다
    const w=await device(fakeMother(),360);
    await w.open();await w.click("3회");await w.fill(1,2);await w.fill(3,3,4);await w.fill(4,45);await w.click("답안 확인");await w.click("제출하고 채점하기");await w.has("듣기는 스크립트로 공부해요");await w.gone("지금 쓰는 답을 내면");
    await w.open("home");await w.click(/12월 26일/);await w.fill(1,2);await w.click("‹ 회차 선택");await w.page.getByLabel("연습으로만 풀기").check();await w.click(/^3회/);await w.has("듣기는 스크립트로 공부해요");
    await w.has("지금 쓰는 답을 내면 듣기 스크립트 공부가 열려요.");await w.shot("스크립트잠금-360");ok("같은 회차 답을 쓰는 동안에는 듣기 스크립트가 잠김");
    const old=fakeMother();old.mode="old";const o=await device(old,390);
    await o.open();await o.click(/^1회/);await o.fill(1,13);await o.has("이 폰에 저장됨");await o.open();await o.has("13개 씀");await o.gone("불러오지 못했어요");
    assert.equal(old.calls.length,2);ok("서버에 새 기능이 없어도 폰에서는 이어 쓰기가 됨");
    assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);ok("밖으로 나간 요청 0, 화면 오류 0");
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e.message,e.stack.split("\n").filter(s=>s.includes("mother-omr")).join("\n"));process.exitCode=1;});
