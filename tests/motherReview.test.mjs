import test from "node:test";
import assert from "node:assert/strict";
import {reviewPlan} from "../src/screens/books/motherReview.mjs";
import {stats} from "../src/domain/motherStats.mjs";

const row=(round,wrong=[],repeated=[])=>({round,total:100,score:100-2*wrong.length,wrong,repeated});
const plan=rows=>reviewPlan(rows,"r1",1,45);

test("최근 세 회차의 유형 분모에는 맞은 문제도 들어간다",()=>{
  const rows=[row(5,[31,32]),row(3,[31]),row(1,[31])];
  const p=plan(rows);
  assert.deepEqual(p.points.map(x=>x.round),[5,3,1]);
  assert.deepEqual(p.weak,[{type:"빈칸",total:12,miss:4}]);
  assert.equal(p.questions.length,4);
  assert.deepEqual(p.questions.map(x=>x.round),[1,3,5,5]);
  assert.equal(p.repeat.length,0);
});
test("약점은 비율순 세 가지, 반복 오답은 가장 먼저, 다시 맞힌 문제는 제외",()=>{
  const p=plan([row(2,[18,19,20,21,31],[[31,2],[30,4]])]);
  assert.equal(p.weak.length,3);
  assert.equal(p.questions[0].number,31);
  assert.equal(p.questions.some(x=>x.number===30),false);
  assert.deepEqual(p.repeat.map(x=>[x.number,x.solved]),[[31,false],[30,true]]);
});
test("독해와 듣기 포함을 구분하고 미니는 교재 번호를 유지한다",()=>{
  const r={round:1,total:63,score:61,wrong:[18],repeated:[]};
  assert.equal(plan([r]),null);
  assert.equal(reviewPlan([r],"r1",18,45).weak[0].type,"목적");
  const mini=reviewPlan([{...r,total:21,score:18,wrong:[2]}],"b3",1,8);
  assert.equal(mini.questions[0].number,2);
  assert.equal(mini.questions[0].type,"어법");
});
test("빈 기록, 전부 정답, 중복·잘못된 응답을 구분한다",()=>{
  assert.deepEqual(plan([]),{points:[],weak:[],questions:[],repeat:[]});
  assert.equal(plan([row(1)]).questions.length,0);
  for(const rows of [[row(0)],[row(13)],[row(1),row(1)],[1,2,3,4].map(r=>row(r)),[row(1,[1,1])],
    [row(1,[],[[1,1]])],[row(1,[],[[46,2]])],[row(1,[],[[1,2],[1,2]])],[null],null]){
    assert.equal(plan(rows),null);
  }
});
test("교재 7권의 모든 회차에서 유효한 번호만 복습한다",()=>{
  let n=0;
  for(const [code,series] of Object.entries(stats))series.forEach((items,i)=>{
    const last=items.length;
    for(const first of last===45?[1,18]:[1]){
      const total=last===45?(first===1?100:63):last*2;
      const r=reviewPlan([{round:i+1,total,score:total-2,wrong:[last],repeated:[]}],code,first,last);
      assert.equal(r.questions[0].number,last);
      assert.equal(r.points[0].total,total);
    }
    n++;
  });
  assert.equal(n,150);
});
