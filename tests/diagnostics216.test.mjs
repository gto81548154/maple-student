import test from "node:test";
import assert from "node:assert/strict";
import {diagnosticInfo,updateIssue} from "../src/state/appDiagnostics.mjs";
import {waitForIdleUpdate} from "../src/state/autoUpdate.mjs";

test("카카오톡·삼성 인터넷 우선, iOS 크롬, 아이패드, 홈 화면, 원문 제외",()=>{
  const client=(userAgent,standalone=false)=>diagnosticInfo({navigator:{userAgent,standalone,maxTouchPoints:4}});
  assert.equal(client("Android Chrome/99 KAKAOTALK 10").client,"kakao");
  assert.equal(client("Android Chrome/99 SamsungBrowser/22").client,"samsung");
  assert.equal(client("Chrome/111").client,"chrome");
  assert.equal(client("Macintosh Safari/22").os,"ipad");
  updateIssue("http");
  assert.deepEqual(client("iPhone Secret CriOS/11 Safari/1",true),{client:"chrome",home:true,os:"iphone",issue:"http",interrupted:false});
  assert.equal(diagnosticInfo({navigator:{userAgent:"iPhone"}},true).issue,"shared");
  assert.equal(diagnosticInfo({}),undefined);
});

test("자동 전환 실패 사유를 구분하고 재시작하지 않음",async()=>{
  const cause=async storage=>{
    const list=[];
    const stop=waitForIdleUpdate({release:{build:"B"},doc:{addEventListener(){},removeEventListener(){}},storage,
      ready:()=>true,prepare:()=>false,report:i=>list.push(i),reload:()=>list.push("reload"),delay:1});
    await new Promise(r=>setTimeout(r,20));stop();return list;
  };
  assert.deepEqual(await cause(null),["storage"]);
  assert.deepEqual(await cause({getItem:()=>"B"}),["stale"]);
  assert.deepEqual(await cause({getItem:()=>null}),["assets"]);
});
