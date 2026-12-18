import test from "node:test";
import assert from "node:assert/strict";
import {englishBand,motherFeedback} from "../src/domain/motherFeedback.mjs";
import {stats} from "../src/domain/motherStats.mjs";

const report=(extra={})=>motherFeedback({code:"r2",round:1,first:1,count:45,total:100,score:92,wrong:[21,30,39],...extra});

test("고2 1회 유형과 EBSi 오답률",()=>{
  const r=report();
  assert.equal(r.band,1);
  assert.equal(r.projected,null);
  assert.equal(r.correct,42);
  assert.deepEqual(r.mistakes,[
    {number:21,type:"함축 의미",rate:"58.2%"},
    {number:30,type:"어휘",rate:"73.3%"},
    {number:39,type:"문장 삽입",rate:"78.5%"}
  ]);
  assert.equal(report({wrong:[1]}).mistakes[0].rate,"TOP15 밖");
  assert.equal(report({code:"r3",wrong:[1]}).mistakes[0].rate,"자료 없음");
  assert.equal(report({round:120}).band,null);
});
test("독해는 듣기 만점 가정만, 전체 시험 등급 경계",()=>{
  for(let i=0;i<=100;i++){
    const expected=[90,80,70,60,50,40,30,20].filter(c=>i<c).length+1;
    assert.equal(englishBand(i),expected);
    if(i>=37){
      const r=report({score:i-37,total:63,count:28,first:18});
      assert.equal(r.band,expected);assert.equal(r.projected,i);
      assert.deepEqual(r.mistakes,report().mistakes);
    }
  }
  assert.equal(report({score:100,wrong:[]}).correct,45);
  assert.equal(report({score:63,total:63,first:1}).band,null);
});
test("미니는 책의 번호와 원시험 유형을 함께 유지하고 등급 생략",()=>{
  const r=report({code:"b3",count:8,total:21,score:15,wrong:[1,2]});
  assert.deepEqual(r.mistakes.map(x=>[x.number,x.type]),[[1,"함축 의미"],[2,"어법"]]);
  assert.equal(r.band,null);assert.equal(r.projected,null);
});
test("마더텅 7권 150회 전체 문항, 오답률 누락을 0%로 표시하지 않음",()=>{
  let n=0,rounds=0,available=0,out=0,missing=0;
  for(const [code,series] of Object.entries(stats))series.forEach((items,i)=>{
    const count=items.length;
    const {mistakes}=report({code,round:i+1,count,wrong:items.map((_,k)=>k+1)});
    rounds++;
    for(const x of mistakes){
      n++;assert.notEqual(x.type,"유형 미확인");
      if(x.rate==="자료 없음")missing++;
      else if(x.rate==="TOP15 밖")out++;
      else {assert.match(x.rate,/^\d+\.\d%$/);available++;}
    }
  });
  assert.deepEqual([Object.keys(stats).length,rounds,n,available,out,missing],[7,150,3486,870,1245,1371]);
});
