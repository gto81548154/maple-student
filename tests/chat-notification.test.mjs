import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

test("직원 알림은 해당 학생의 원장앱 대화로, 학생 알림은 학생앱 대화로 연다",async()=>{
  const handlers={};
  let notification,opened,pending;
  const self={
    addEventListener:(type,cb)=>handlers[type]=cb,navigator:{},
    registration:{pushManager:{getSubscription:async()=>({endpoint:"local"})},showNotification:async(title,opts)=>notification={title,...opts,close(){}}},
    clients:{matchAll:async()=>[],openWindow:async url=>{opened=url;}}
  };
  vm.runInNewContext(readFileSync(new URL("../public/sw.js",import.meta.url),"utf8"),{self,URL,Date:class extends Date {constructor(){super("2026-12-11T23:01:00+09:00");}},fetch:async()=>Response.json(pending)});
  for(const [body,target] of [
    [{title:"연습 학생",body:"질문",chatStudent:"a-1"},"https://academy-mgmt.pages.dev/?chatStudent=a-1#chat"],
    [{title:"마플영어 대화",body:"답장"},"/#chat"]
  ]){
    pending=body; let job;
    handlers.push({waitUntil:p=>{job=p;}});await job;
    assert.equal(notification.silent,true);
    handlers.notificationclick({notification,waitUntil:p=>{job=p;}});await job;
    assert.equal(opened,target);
  }
});
