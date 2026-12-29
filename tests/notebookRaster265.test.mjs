import test from "node:test";
import assert from "node:assert/strict";
import {neighborPage, pageQueue, rasterScale, PRELOAD_PX, SETTLE_MS} from "../src/screens/notebook/pageRaster.mjs";

test("세로 미리보기 범위와 대기 시간",()=>{
  assert.equal(PRELOAD_PX,640);
  assert.equal(SETTLE_MS,250);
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

// 타이머와 화면 갱신 순서를 따로 조절해 느린 환경에서도 같은 조건을 만든다.
function clock(t){
  t.mock.timers.enable({apis:["setTimeout"]});
  let now=0,id=0;
  const frames=new Map();
  t.mock.method(performance,"now",()=>now);
  globalThis.requestAnimationFrame=fn=>{frames.set(++id,fn);return id};
  globalThis.cancelAnimationFrame=n=>frames.delete(n);
  t.after(()=>{delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;});
  const tick=ms=>{now+=ms;t.mock.timers.tick(ms);};
  const frame=()=>{const f=[...frames.values()];frames.clear();for(const fn of f)fn(now);};
  return {tick,frame,advance(ms){tick(ms);frame();}};
}

const box=(top,bottom)=>({clientHeight:bottom-top,getBoundingClientRect:()=>({top,bottom})});
test("가장 많이 보이는 쪽부터 한 장씩 그리고, 멀리 갔거나 취소된 쪽은 제외한다",async t=>{
  const {advance}=clock(t);
  const q=pageQueue({current:box(0,640)}),seen=[];
  const slow=Promise.withResolvers();
  q.add(box(-50,80),async()=>{seen.push(1)});
  q.add(box(82,697),async()=>{seen.push(2);await slow.promise});
  q.add(box(710,1000),async()=>{seen.push(3)});
  const cancel=q.add(box(0,640),async()=>{seen.push(4)});
  cancel();
  advance(1);
  assert.deepEqual(seen,[2]);
  slow.resolve();
  await new Promise(r=>setImmediate(r));
  advance(1);
  await new Promise(r=>setImmediate(r));
  advance(1);
  assert.deepEqual(seen,[2,1]);
});
test("밀 때마다 대기 시간을 새로 세고, 멈춘 자리의 쪽만 선명하게 한다",async t=>{
  const {advance}=clock(t);
  const q=pageQueue({current:box(0,640)}),seen=[];
  const a=box(0,640),b=box(650,1100);
  q.pause();
  q.add(a,async()=>{seen.push(1)});
  q.add(b,async()=>{seen.push(2)});
  advance(100);
  q.pause();
  Object.assign(a,box(-650,-10));Object.assign(b,box(0,450));
  advance(100);
  assert.deepEqual(seen,[]);
  advance(149);
  assert.deepEqual(seen,[]);
  advance(1);
  assert.deepEqual(seen,[2]);
});

test("시간이 지나도 화면을 갱신하기 전에 위치가 바뀌거나 다시 밀면 보류한다",t=>{
  const {tick,frame,advance}=clock(t),root={...box(0,500),scrollTop:0};
  const motion={moving:false},q=pageQueue({current:root},motion),seen=[];
  q.pause();
  q.add(box(0,360),async()=>{seen.push(1)});
  tick(250);
  assert.deepEqual(seen,[]);
  root.scrollTop=20;
  frame();
  assert.deepEqual(seen,[]);
  tick(250);q.pause();frame();
  assert.deepEqual(seen,[]);
  motion.moving=true;advance(250);
  assert.deepEqual(seen,[]);
  motion.moving=false;advance(250);
  assert.deepEqual(seen,[1]);
});
test("화면 밖 한 쪽만 진행 방향으로 선택하고 아직 열리는 쪽이 있으면 보류한다",()=>{
  const slots=Array.from({length:6},(_,i)=>({...box(110*i,110*i+100),firstElementChild:{dataset:{sharp:"true"}}}));
  const viewport={top:150,bottom:330};
  assert.equal(neighborPage(slots,viewport,1),4);
  assert.equal(neighborPage(slots,viewport,-1),1);
  assert.equal(neighborPage(slots,{top:0,bottom:80},-1),0);
  assert.equal(neighborPage(slots,{top:500,bottom:685},1),0);
  slots[2].firstElementChild.dataset.sharp="false";
  assert.equal(neighborPage(slots,viewport,1),0);
  slots[2].firstElementChild=null;
  assert.equal(neighborPage(slots,viewport,1),0);
});
test("보이는 쪽을 먼저 끝내고 추가 대기 뒤 위로 민 방향의 이웃 한 쪽만 선명하게 한다",async t=>{
  const {advance}=clock(t),root={...box(0,500),scrollTop:600},seen=[];
  const q=pageQueue({current:root},null,(_,dir)=>dir<0?2:4);
  root.scrollTop=50;
  q.pause();
  for(const n of [1,2,3,4])q.add(box((n-3)*500,(n-2)*500),async()=>{seen.push(n)},n);
  advance(250);
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(seen,[3]);
  advance(249);assert.deepEqual(seen,[3]);
  advance(1);await new Promise(r=>setImmediate(r));
  advance(20);assert.deepEqual(seen,[3,2]);
  q.pause();q.stop();advance(600);assert.deepEqual(seen,[3,2]);
});

test("보이는 쪽을 그리는 데 오래 걸려도 끝난 뒤에 다음 쪽 대기를 시작한다",async t=>{
  const {advance}=clock(t),root={...box(0,500),scrollTop:0},seen=[];
  const slow=Promise.withResolvers();
  const q=pageQueue({current:root},null,()=>2);
  q.pause();
  q.add(box(0,500),async()=>{seen.push(1);await slow.promise;},1);
  q.add(box(510,1010),async()=>{seen.push(2);},2);
  advance(250);advance(430);
  slow.resolve();await new Promise(r=>setImmediate(r));
  advance(1);advance(248);assert.deepEqual(seen,[1]);
  advance(1);assert.deepEqual(seen,[1,2]);
  q.stop();
});

test("이동 알림보다 미리보기가 먼저 도착해도 직전 위치와 다른 곳에서 바로 그리지 않는다",t=>{
  const {advance}=clock(t),root={...box(0,500),scrollTop:0},seen=[];
  const q=pageQueue({current:root});
  q.pause();advance(300);
  root.scrollTop=40;
  q.add(box(0,500),async()=>{seen.push(1);},1);
  advance(1);assert.deepEqual(seen,[]);
  advance(249);assert.deepEqual(seen,[]);
  advance(1);assert.deepEqual(seen,[1]);
  q.stop();
});
