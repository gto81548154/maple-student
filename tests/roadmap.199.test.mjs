import {test,after} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "vite";
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false},appType:"custom"});
after(()=>server.close());
const {computeRoadmap,stageLabel}=await server.ssrLoadModule("/src/domain/roadmap.jsx");
const stages=n=>Array.from({length:n},(_,i)=>({no:i+1}));
const lanes=["단어","구문","독해","문법","듣기"].map((name,i)=>({name,books:[{id:"book"+i,name:name+" 예시",stage:[2,3,4,5,7][i],stageEnd:i===3?6:0}]}));
const args={curriculum:{stages:stages(7),lanes},student:{id:"example"},todos:{},progressTree:{
  lanes:[{nodes:[{id:"book3",name:"문법 예시",total:32}]}],ovr:{example:{book3:{baseDone:8}}}}};
test("서버의 7칸을 5단계로 표시하고 기록과 교재 id 보존",()=>{
  const before=JSON.stringify(args);
  const rm=computeRoadmap(args);
  assert.deepEqual(rm.lanes.map(l=>stageLabel(l.books[0])),["1단계 스타터","2단계 베이직","3단계 에센셜","4단계 프라임","5단계 마스터"]);
  assert.equal(rm.myStage,4);assert.equal(rm.stageInfo.range,"프라임");
  assert.equal(rm.current[0].id,"book3");assert.equal(rm.current[0].done,8);
  assert.equal(JSON.stringify(args),before);
});
test("기존 네 영역 응답, 서랍 및 빈 지도",()=>{
  const rm=computeRoadmap({curriculum:{stages:stages(7),lanes:lanes.slice(0,4)}});
  assert.equal(rm.lanes.length,4);assert.equal(rm.stages.length,5);
  assert.equal(computeRoadmap({curriculum:null}),null);
  assert.equal(computeRoadmap({curriculum:{stages:stages(7),lanes:[{books:[{name:"서랍",stage:0}]}]}}).lanes[0].books.length,0);
});
test("이미 5단계로 전달된 자료는 중복 변환하지 않음",()=>{
  const rm=computeRoadmap({curriculum:{stages:stages(5),lanes:[{books:[{name:"예시",stage:4,stageEnd:5}]}]}});
  assert.equal(stageLabel(rm.lanes[0].books[0]),"4~5단계");
});
