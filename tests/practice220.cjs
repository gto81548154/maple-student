// 가상 자료만 사용. 마더텅 OMR은 mother-omr.cjs가 맡는다. esbuild로 실제 화면을 묶고 모든 요청을 브라우저 안에서 처리한다.
const {chromium}=require("playwright-core"),build=require("esbuild").build;
const assert=require("node:assert/strict"),fs=require("node:fs");
const origin="https://virtual.invalid";
const app=`
import React from "react";
import {createRoot} from "react-dom/client";
import {VocabWrongTab} from "./src/screens/vocab/VocabWrongTab.jsx";
const opt=new URLSearchParams(location.search);
const words=Object.fromEntries(Array.from({length:Number(opt.get("n")||10)},(_,i)=>{
  const word="word"+String(i).padStart(2,"0");return [word,{word,wordKey:word,correctAnswers:["사과"]}];
}));
window.progress=[];
window.examEvents=[];
createRoot(document.getElementById("app")).render(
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
    let offline=false,hold=false,release;
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===origin){
        if(url.pathname==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/app.css"><style>body{font-family:Malgun Gothic,sans-serif;padding:10px;background:#f5f6fa}</style><div id="app"></div><script src="/app.js"></script></html>'});
        if(url.pathname.startsWith("/app.")){
          const ext=url.pathname.split(".").pop();
          return route.fulfill({contentType:ext==="js"?"text/javascript":"text/css",body:bundle.outputFiles.find(f=>f.path.endsWith("."+ext))?.text||""});
        }
        if(req.method()==="POST"){
          const body=req.postDataJSON();posts.push({path:url.pathname,body});
          if(url.pathname==="/vocab-test-result"){
            if(hold)await new Promise(done=>release=done);
            return route.fulfill({status:offline?503:200,json:{success:!offline}});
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
    console.log("PASS staff does not submit");
    assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);
    console.log("PASS no outside requests or browser errors");
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e.message,e.stack.split("\n").filter(s=>s.includes("practice220")).join("\n"));process.exitCode=1;});
