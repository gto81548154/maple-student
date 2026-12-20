import test from "node:test";
import assert from "node:assert/strict";
import {planHome,practiceList,reviewBooks} from "../src/screens/home/homePlan.mjs";

const paper=[{key:1},{key:2,failed:true},{key:3,done:true},{key:4}];
const plan=overrides=>planHome({paper,failed:x=>x.failed,checked:x=>x.done,
  vocab:true,review:true,videos:[],phonics:[],today:true,...overrides});
const kinds=p=>p.tasks.map(t=>t.kind);

test("오답 한 묶음, 재시, 단어시험, 검사 전 순서와 검사 완료 분리",()=>{
  const p=plan();
  assert.deepEqual(kinds(p),["review","redo","vocab","paper","paper"]);
  assert.equal(p.countable,3);
  assert.equal(p.pending,2);
  assert.deepEqual(p.done,[paper[2]]);
  assert.deepEqual(p.tasks.slice(-2).map(t=>t.item.key),[1,4]);
});

test("오늘 공부와 날짜별 숙제를 혼동하지 않는다",()=>{
  const ctx={videos:[{complete:true},{complete:false}],phonics:[{id:1},{id:2}]};
  assert.deepEqual(kinds(plan(ctx)),["review","redo","vocab","paper","paper","video","phonics","phonics"]);
  assert.deepEqual(kinds(plan({...ctx,today:false})),["redo","vocab","paper","paper","video"]);
  assert.deepEqual(kinds(plan({paper:[],vocab:false,review:false})),[]);
  assert.deepEqual(kinds(plan({paper:[paper[2]],vocab:false,review:false})),[]);
});

test("검사 전은 원래 220차수 집계대로 유지하며 재시와 중복하지 않는다",()=>{
  for(let i=0;i<128;i++){
    const source=Array.from({length:4},(_,k)=>({done:!!(i&(1<<k)),failed:!!(i&(8<<k))}));
    const p=plan({paper:source,review:false,vocab:false});
    assert.equal(p.tasks.length,source.filter(s=>s.failed||!s.done).length);
    assert.equal(p.done.length+p.pending,p.countable);
    assert.equal(p.tasks.length+p.done.length,source.length);
  }
});

test("여러 달의 활성 오답만 오래된 순으로 꺼내고 원래 자료를 바꾸지 않는다",()=>{
  const word={word:"one",correctAnswers:["하나"],firstWrongAt:"2026-12-09"};
  const m={dec:{words:[word,{...word,status:"archived"},{...word,correctAnswers:[]},{...word,firstWrongAt:null,word:"three"}]},
    nov:{words:{x:{...word,word:"two",firstWrongAt:null,lastWrongAt:"2026-11-30"}}}};
  const before=structuredClone(m);
  assert.deepEqual(practiceList(m).map(w=>w.word),["two","one","three"]);
  assert.deepEqual(m,before);
  assert.deepEqual(practiceList({}),[]);
});

test("본인 배정 마더텅만 선택 가능하며 일시정지, 중복, 일반 교재를 거른다",()=>{
  const one={areaId:"reading",bookId:1,omr:{code:"r1",count:45}};
  const rows=[one,one,{...one,bookId:2},{...one,bookId:3},{...one,bookId:4,omr:null}];
  const student={assignedBooks:{reading:["1",2,4]},pausedBooks:["reading::2"]};
  assert.deepEqual(reviewBooks(student,rows),[one]);
  assert.deepEqual(reviewBooks({},rows),[]);
});
