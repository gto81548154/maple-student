// 가상 자료만 사용. esbuild로 실제 화면을 묶고 모든 요청을 브라우저 안에서 처리한다.
const {chromium}=require("playwright-core"),build=require("esbuild").build;
const assert=require("node:assert/strict"),fs=require("node:fs");
const origin="https://virtual.invalid";
const app=`
import React from "react";
import {createRoot} from "react-dom/client";
import {VocabWrongTab} from "./src/screens/vocab/VocabWrongTab.jsx";
import {MotherSheet} from "./src/screens/books/MotherSheet.jsx";
import "./src/screens/books/books.css";
const opt=new URLSearchParams(location.search);
const mini=opt.has("mini");
const book={bookId:"bk",name:"마더텅 연습 교재",omr:mini?{code:"b3",rounds:24,count:8}:{code:"r1",rounds:12,count:45}};
const words=Object.fromEntries(Array.from({length:Number(opt.get("n")||10)},(_,i)=>{
  const word="word"+String(i).padStart(2,"0");return [word,{word,wordKey:word,correctAnswers:["사과"]}];
}));
window.progress=[];
window.examEvents=[];
createRoot(document.getElementById("app")).render(opt.has("book")?
  <MotherSheet book={book} studentId="virtual" onBack={()=>{}} busyRef={{current:false}} drafts={new Map()}/>:
  <VocabWrongTab studentId="virtual" vocabWrongWords={{"2026-12":{words}}} onProgress={v=>progress.push(v)}/>);
`;
async function main(){
  const bundle=await build({bundle:true,jsx:"automatic",outdir:"virtual",write:false,
    stdin:{contents:app,loader:"jsx",resolveDir:process.cwd()},define:{"import.meta.env":"{}"},
    plugins:[{name:"local",setup(b){
      const stub={
        config:'export const WORKER_ORIGIN=location.origin, VIDEO_WATCH_API_KEY="", VIDEO_WATCH_API_URL=location.origin+"/video-watch";',
        auth:'export const IS_STAFF_VIEW=location.search.includes("staff");',
        bundle:'export const getSelfAccessToken=()=>"virtual";',
        tablet:'export const isTablet=()=>false,beforeTabletEnd=()=>()=>{},setTabletExam=(name,on)=>window.examEvents.push(on);'
      };
      b.onResolve({filter:/core\/(config|auth|bundle|tablet)\.jsx?$/},args=>({path:args.path.split("/").pop().split(".")[0],namespace:"mock"}));
      b.onLoad({filter:/.*/,namespace:"mock"},args=>({contents:stub[args.path]}));
    }}]});
  const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
  try{
    const page=await browser.newPage({viewport:{width:360,height:810},locale:"ko-KR",serviceWorkers:"block"});
    page.setDefaultTimeout(3500);
    const posts=[],errors=[],leaks=[];
    let offline=false,bad=false,hold=false,release,lag=false,resolveReview;
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===origin){
        if(url.pathname==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/app.css"><style>body{font-family:Malgun Gothic,sans-serif;padding:10px;background:#f5f6fa}</style><div id="app"></div><script src="/app.js"></script></html>'});
        if(url.pathname.startsWith("/app.")){
          const ext=url.pathname.split(".").pop();
          return route.fulfill({contentType:ext==="js"?"text/javascript":"text/css",body:bundle.outputFiles.find(f=>f.path.endsWith("."+ext)).text});
        }
        if(req.method()==="POST"){
          const body=req.postDataJSON();posts.push({path:url.pathname,body});
          if(url.pathname==="/vocab-test-result"){
            if(hold)await new Promise(done=>release=done);
            return route.fulfill({status:offline?503:200,json:{success:!offline}});
          }
          if(url.pathname==="/mother/state"){posts.pop();return route.fulfill({status:404,json:{success:false}});}
          if(url.pathname==="/mother/grade")return route.fulfill({json:{success:true,result:{score:18,total:21,wrong:[2]}}});
          if(url.pathname==="/mother/review"){
            if(bad)return route.fulfill({status:503,json:{success:false}});
            if(lag)await new Promise(done=>resolveReview=done);
            const rounds=body.code==="b3"?[{round:1,total:21,score:18,wrong:[2],repeated:[]}]:body.first===18?[]:[
              {round:1,total:100,score:96,wrong:[31,32],repeated:[]},
              {round:2,total:100,score:98,wrong:[31],repeated:[[30,2]]},
              {round:3,total:100,score:98,wrong:[31],repeated:[[31,2]]}];
            return route.fulfill({json:{success:true,rounds}});
          }
        }
      }
      leaks.push(url.pathname);return route.abort();
    });
    const goto=q=>page.goto(origin+"/?"+q),button=name=>page.getByRole("button",{name,exact:typeof name==="string"});
    const click=name=>button(name).click(),has=txt=>page.getByText(txt,{exact:false}).first().waitFor();
    const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const answer=async ok=>{
      await page.locator("input").fill(ok?"사과":"틀림");
      await click("정답 확인");await click(/다음 단어|결과 보기/);
    };
    const queue=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("maple_pending_vocab_test_v1")||"[]"));
    await goto("n=10");hold=true;await click("TEST 시작");
    for(let i=0;i<10;i++)await answer(i!==8);
    await has("통과!");await has("word08");await fits();
    await click("틀린 1개만 연습");await has("word08");await has("1 / 1");
    hold=false;release();
    await answer(true);await has("모두 맞혔어요!");
    assert.equal(await page.getByText("통과!").count(),0);
    await click("처음 시험 결과 보기");await has("원장앱에 결과가 저장");
    assert.deepEqual(await page.evaluate(()=>window.examEvents),[true,false]);
    assert.equal(posts.length,1);assert.deepEqual(posts[0].body.wrongWords,["word08"]);
    assert.equal(posts[0].body.result,"pass");assert.equal(posts[0].body.totalCount,10);
    await click(/전체 다시 응시/);await has("1 / 10");
    console.log("PASS 90% pass, practice during slow save, no second save, restore 10 words");
    await goto("n=3");offline=true;await click("TEST 시작");
    await answer(false);await answer(true);await answer(false);
    await has("재시험 필요");await has("자동 전송");const queued=await queue();assert.equal(queued.length,1);
    await click("틀린 2개만 연습");await has("word00");await answer(true);await has("word02");await answer(false);
    await click("틀린 1개만 연습");await has("word02");await click("← 시험 결과");
    await click("틀린 2개만 연습");await answer(false);await click("← 시험 결과");await click("나가기");
    await has("재시험 필요");assert.equal(posts.length,2);assert.deepEqual(await queue(),queued);
    await click(/전체 다시 응시/);await has("1 / 3");offline=false;
    for(let i=0;i<3;i++)await answer(true);
    await has("통과!");assert.equal(await button(/개만 연습/).count(),0);assert.equal(posts.length,3);
    assert.deepEqual(posts[2].body.testedWordKeys,["word00","word01","word02"]);
    console.log("PASS retest, narrowed practice, exit and original restored, offline queue unchanged, perfect score");
    await goto("n=1&staff");await click("TEST 시작");await answer(false);await has("저장되지 않습니다");
    await click("틀린 1개만 연습");await answer(true);assert.equal(posts.length,3);
    await goto("book&staff");await has("풀어 온 범위");assert.equal(await button(/내 점수/).count(),0);
    console.log("PASS staff neither submits nor reads history");
    await goto("book");await has("풀어 온 범위");assert.equal(posts.length,3);
    bad=true;await click(/내 점수와/);await has("불러오지");bad=false;await click("다시 불러오기");
    await has("3회 31번부터");await has("최근 정답");await has("12문제 중");await fits();
    await page.getByText("복습 순서 모두 보기",{exact:false}).click();await fits();
    await click(/독해만/);await has("아직 제출한 기록");assert.equal(await page.getByText(/31번부터/).count(),0);
    assert.equal(posts.at(-1).body.first,18);assert.equal(posts.filter(x=>x.path==="/mother/grade").length,0);
    lag=true;
    const started=page.waitForRequest(r=>r.url().endsWith("/mother/review"));
    await click(/듣기 포함/);await started;
    await has("내 복습 기록을 확인");lag=false;
    await click(/독해만/);await has("아직 제출한 기록");
    const finished=page.waitForResponse(r=>r.url().endsWith("/mother/review"));
    resolveReview();await finished;
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.equal(await page.getByText(/31번부터/).count(),0);
    await has("아직 제출한 기록");
    console.log("PASS late result discarded after changing scope, practice never marks tablet exam");
    console.log("PASS review, error and retry, reading scope switch, empty history without submission");
    await goto("book&mini");await click("1회");
    for(let i=1;i<=8;i++)await click(i+"번 답 2");
    await click("답안 확인");await click("제출하고 채점하기");await has("제출 완료");
    await click(/내 점수와/);await has("1회 2번부터");await fits();
    assert.equal(posts.filter(x=>x.path==="/mother/grade").length,1);
    assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);
    console.log("PASS mini OMR submission and review, one grade, no outside requests or browser errors");
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e.message,e.stack.split("\n").filter(s=>s.includes("practice220")).join("\n"));process.exitCode=1;});
