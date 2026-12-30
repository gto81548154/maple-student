import test from "node:test";
import assert from "node:assert/strict";
import {reviewState,sheetState} from "../src/screens/books/roundStudy.mjs";
import {wrongQuery,selectItems} from "../src/rooms/listen/logic.mjs";
const slot={round:1,first:1,homeworkId:null};
const good={...slot,wrong:[22]},missed={...slot,wrong:[1,7,22]};
const task={...slot,homeworkId:"hw"};
const state=(attempts,drafts=[],selected=slot,box={},exam="2024-03-g1")=>
  reviewState(selected,{attempts,phase:"ready",...box},drafts,exam);
test("제출 전, 독해만, 다른 숙제나 다른 회차는 열지 않는다",()=>{
  for(const attempts of [[],[{...good,first:18}],[task],[{...good,round:2}]])assert.ok(state(attempts).locked);
  assert.ok(state([{...slot,first:18}],[],{...slot,first:18}).locked);
  assert.ok(state([good],[],task).locked);
  assert.equal(state([task],[],task).locked,"");
});
test("미제출 답이 남아 있으면 같은 회차의 듣기 복습을 잠근다",()=>{
  assert.ok(state([good],[{slot:task,count:1}]).locked);
  assert.ok(state([good],[{slot,count:2}]).writing);
  assert.equal(state([good],[{slot:{...task,round:2},count:1}]).locked,"");
  assert.ok(state([good],[],slot,{failed:true}).locked);
  assert.ok(state([good],[],slot,{phase:"wait"}).locked);
  assert.ok(state([good],[],slot,{},"").locked);
});
test("선택한 응시의 최종 오답부터 복습하고 전부 맞아도 번호를 고를 수 있다",()=>{
  const current=state([good,missed,task]);
  assert.equal(current.locked,"");
  assert.equal(wrongQuery(current.attempt.wrong),"1,7");
  const perfect=state([missed,good]);
  assert.equal(perfect.locked,"");
  const items=[{no:"1"},{no:"7"},{no:"16~17"}];
  assert.deepEqual(selectItems(items,wrongQuery(perfect.attempt.wrong)||null),items);
  assert.equal(selectItems(items,"17")[0].no,"16~17");
});

test("제출 확인 전·갱신 중·조회 실패에는 빈 답안지와 옛 초안 진입을 막는다",()=>{
  for(const box of [{phase:"wait"},{phase:"off"},{phase:"error"},{phase:"ready",failed:true},{phase:"ready",checking:true}]){
    for(const writing of [0,1])assert.equal(sheetState(box,0,writing,true).action,undefined);
  }
});
test("제출 표시만 있고 같은 숙제 답안이 없으면 다시 조회한다",()=>{
  const box={phase:"ready"};
  for(const other of [good,{...task,homeworkId:"other"},{...task,first:18},{...task,round:2}]){
    const target=state([other],[],task);
    const sheet=sheetState(box,target.attempt,target.writing,true);
    assert.equal(sheet.retry,true);assert.equal(sheet.action,undefined);
  }
  assert.equal(sheetState(box,1,0,true).action,"result");
  assert.equal(sheetState(box,1,2,true).action,"write");
  assert.equal(sheetState(box,0,0,false).action,"write");
});
