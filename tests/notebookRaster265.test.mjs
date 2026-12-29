import test from "node:test";
import assert from "node:assert/strict";
import {pageQueue, rasterScale, PRELOAD_PX, SETTLE_MS} from "../src/screens/notebook/pageRaster.mjs";

test("세로 미리보기 범위와 대기 시간",()=>{
  assert.equal(PRELOAD_PX,640);
  assert.equal(SETTLE_MS,160);
});
test("가로로 긴 쪽과 세로로 긴 쪽 모두 작은 그림 한도 안에 둔다",()=>{
  for (const [width,height] of [[800,400],[400,1100],[600,840],[420,297]]) {
    const k=rasterScale({width,height},1440,3,false,true);
    assert.ok(width*k<=800 && height*k<=1100);
    assert.ok(width*k===800 || height*k===1100);
  }
});
test("선명한 그림은 기존의 해상도 계산과 축소 기준을 유지한다",()=>{
  const view={width:500,height:500};
  assert.equal(rasterScale(view,400,1,false,false),1420/500);
  assert.equal(rasterScale(view,600,2,false,false),1800/500);
  assert.equal(rasterScale(view,1600,2,false,false),2350/500);
  assert.equal(rasterScale(view,1600,2,true,false),1000/500);
  assert.equal(rasterScale({width:500,height:1000},1600,2,false,false),3100/1000);
});

const box=(top,bottom)=>({clientHeight:bottom-top,getBoundingClientRect:()=>({top,bottom})});
test("가장 많이 보이는 쪽부터 한 장씩 그리고, 멀리 갔거나 취소된 쪽은 제외한다",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const q=pageQueue({current:box(0,640)}),seen=[];
  const slow=Promise.withResolvers();
  q.add(box(-50,80),async()=>{seen.push(1)});
  q.add(box(82,697),async()=>{seen.push(2);await slow.promise});
  q.add(box(710,1000),async()=>{seen.push(3)});
  const cancel=q.add(box(0,640),async()=>{seen.push(4)});
  cancel();
  t.mock.timers.tick(1);
  assert.deepEqual(seen,[2]);
  slow.resolve();
  await new Promise(r=>setImmediate(r));
  t.mock.timers.tick(1);
  await new Promise(r=>setImmediate(r));
  t.mock.timers.tick(1);
  assert.deepEqual(seen,[2,1]);
});
test("밀 때마다 대기 시간을 새로 세고, 멈춘 자리의 쪽만 선명하게 한다",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const q=pageQueue({current:box(0,640)}),seen=[];
  const a=box(0,640),b=box(650,1100);
  q.pause();
  q.add(a,async()=>{seen.push(1)});
  q.add(b,async()=>{seen.push(2)});
  t.mock.timers.tick(100);
  q.pause();
  Object.assign(a,box(-650,-10));Object.assign(b,box(0,450));
  t.mock.timers.tick(100);
  assert.deepEqual(seen,[]);
  t.mock.timers.tick(61);
  assert.deepEqual(seen,[2]);
});
