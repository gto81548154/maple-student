import test from "node:test";
import assert from "node:assert/strict";
import {reviewPlan,spans} from "../src/screens/books/motherReview.mjs";
import {stats} from "../src/domain/motherStats.mjs";

// 낸 순서대로 시각을 붙인다. 답은 쓰지 않으므로 길이만 맞춘다.
let time=0;
const row=(round,wrong=[],extra={})=>({round,first:1,homeworkId:null,total:100,score:100-2*wrong.length,wrong,
  at:new Date(Date.parse("2026-12-24T00:00:00Z")+60000*++time).toISOString(),answers:Array(45).fill(1),...extra});
const plan=rows=>reviewPlan(rows,"r1",1,45);

test("최근 세 회차의 유형 분모에는 맞은 문제도 들어간다",()=>{
  const p=plan([row(9,[20]),row(5,[31,32]),row(3,[31]),row(1,[31])]);
  assert.deepEqual(p.points.map(x=>x.round),[5,3,1]);
  assert.deepEqual(p.weak,[{type:"빈칸",total:12,miss:4}]);
  assert.deepEqual(p.questions.map(x=>x.round),[1,3,5,5]);
  assert.equal(p.repeat.length,0);
});
test("두 번 응시한 회차: 점수는 둘 다, 약한 유형은 첫 번째, 다시 풀 문제는 두 번째에도 틀린 것",()=>{
  const p=plan([row(2,[18,30,31]),row(2,[31])]);
  assert.deepEqual(p.points.map(x=>x.scores.map(s=>s.score)),[[94,98]]);
  assert.equal(p.weak.length,3);assert.ok(p.weak.some(x=>x.type==="어휘"));
  assert.deepEqual(p.questions.map(x=>x.number),[31]);
  assert.deepEqual(p.repeat.map(x=>[x.number,x.times,x.solved]),[[31,2,false]]);
  // 예전에 세 번 넘게 낸 기록: 횟수는 모두 세고 점수는 처음 두 번만 보여 준다.
  const old=plan([row(2,[30]),row(2,[30]),row(2,[])]);
  assert.deepEqual(old.repeat.map(x=>[x.number,x.times,x.solved]),[[30,2,true]]);
  assert.equal(old.questions.length,0);assert.equal(old.points[0].scores.length,2);
});
test("독해만은 듣기 37점을 더해 보여 주고, 듣기 포함과 섞지 않는다. 미니는 교재 번호를 유지한다",()=>{
  const r=row(1,[18],{first:18,total:63,score:61,answers:Array(28).fill(1)});
  assert.equal(plan([r]).points.length,0);
  const p=reviewPlan([r],"r1",18,45);
  assert.equal(p.weak[0].type,"목적");assert.deepEqual(p.points[0].scores,[{score:98,total:100,percent:98}]);
  const mini=reviewPlan([{...r,first:1,total:21,score:18,wrong:[2],answers:Array(8).fill(1)}],"b3",1,8);
  assert.equal(mini.questions[0].number,2);assert.equal(mini.questions[0].type,"어법");
  assert.equal(mini.points[0].scores[0].total,21);
});
test("빈 기록과 전부 정답, 없는 회차, 모르는 책",()=>{
  assert.deepEqual(plan([]),{points:[],weak:[],questions:[],repeat:[]});
  assert.equal(plan([row(1)]).questions.length,0);
  assert.equal(plan([row(13),row(0)]).points.length,0);
  assert.equal(plan(null),null);assert.equal(reviewPlan([],"zz",1,45),null);
});
test("교재 7권의 모든 회차에서 유효한 번호만 복습한다",()=>{
  let n=0;
  for(const [code,series] of Object.entries(stats))series.forEach((items,i)=>{
    const last=items.length;
    for(const first of last===45?[1,18]:[1]){
      const total=last===45?(first===1?100:63):last*2;
      const r=reviewPlan([row(i+1,[last],{first,total,score:total-2,answers:Array(last-first+1).fill(1)})],code,first,last);
      assert.equal(r.questions[0].number,last);
      assert.equal(r.points[0].scores[0].total,last===45?100:total);
    }
    n++;
  });
  assert.equal(n,150);
});
test("안 쓴 번호 묶어 적기",()=>{
  assert.equal(spans([28,36]),"28번 · 36번");
  assert.equal(spans([...Array.from({length:17},(_,i)=>i+1),20,21]),"1~17번 · 20번 · 21번");
});
