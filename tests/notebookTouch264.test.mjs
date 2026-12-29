import {test} from "node:test";
import assert from "node:assert/strict";
import {isPalm,withinTap,tappedWord} from "../src/screens/notebook/readerTouch.mjs";
import {releaseSpeed,readerMotion} from "../src/screens/notebook/scrollMotion.mjs";

test("손가락이 넓게 닿아도 이동·낱말에서만 90까지 받는다",()=>{
  for(const tool of ["move","word"]){
    for(const size of [60,61,76,90,91]){
      assert.equal(isPalm({width:size,height:1},tool),size>90);
      assert.equal(isPalm({width:1,height:size},tool),size>90);
    }
  }
  for(const tool of ["pen","remove","mask",undefined]){
    assert.equal(isPalm({width:60,height:1},tool),false);
    assert.equal(isPalm({width:1,height:61},tool),true);
  }
});

const at=(x,y,pointerType="touch")=>({clientX:x,clientY:y,pointerType});
test("손가락 반경 12, 펜과 마우스 반경 7. 사선도 거리로 센다",()=>{
  const p={x:0,y:0};
  for(const kind of ["touch","pen","mouse"]){
    const allow=kind==="touch"?12:7;
    assert(withinTap(p,at(allow,0,kind)));
    assert(!withinTap(p,at(allow+.01,0,kind)));
    assert.equal(withinTap(p,at(6,8,kind)),kind==="touch");
    assert(!withinTap(p,at(9,9,kind)));
  }
});

test("낱말은 첫 접촉을 기준으로 직접 누른 글자, 그다음 4px 안의 가까운 가장자리",()=>{
  const rect={left:15,top:25,width:1000,height:2000};
  const a={text:"important",x:.1,y:.1,w:.1,h:.01};
  const b={text:"a",x:.206,y:.1,w:.008,h:.01};
  const c={text:"in",x:.184,y:.113,w:.016,h:.01};
  const pick=(x,y,dx=0,dy=0,kind="touch")=>tappedWord([a,b,c],rect,
    {x:x+15,y:y+25},at(x+15+dx,y+25+dy,kind));
  assert.equal(pick(198,215,10),a);
  assert.equal(pick(209,215,-10),b);
  assert.equal(pick(199,217,0,12),a);
  assert.equal(pick(202,210),a);
  assert.equal(pick(205,210),b);
  assert.equal(pick(192,222),a);
  assert.equal(pick(192,224),c);
  assert.equal(pick(96,210),a);
  assert.equal(pick(95.9,210),null);
  assert.equal(pick(130,196),a);
  assert.equal(pick(130,195),null);
  assert.equal(pick(97,197),null);
  for(const type of ["pen","mouse"]){
    assert.equal(pick(96,210,3.5,0,type),a);
    assert.equal(pick(96,210,2,0,type),null);
  }
  assert.equal(tappedWord(null,rect,{x:120,y:230},at(120,230)),null);
});

test("손가락만 0.30px/ms부터 관성. 24px 미만, 정지한 뒤, 가로, 오래된 점은 제외",()=>{
  const points=(dy,dx=0,dt=100)=>[{x:0,y:100,t:0},{x:dx,y:100-dy,t:dt}];
  const speed=(dy,dt=100,type="touch")=>releaseSpeed(points(dy,0,dt),dt,type);
  assert.equal(speed(30),.30);
  assert.equal(speed(-30),-.30);
  assert.equal(speed(29),0);
  assert.equal(speed(24,80),.30);
  assert.equal(speed(23,40),0);
  assert.equal(releaseSpeed(points(40,41),100),0);
  assert.equal(releaseSpeed(points(100),181),0);
  assert.equal(speed(100,106),0);
  for(const kind of ["pen","mouse"]){
    assert.equal(speed(54,100,kind),0);
    assert.equal(speed(55,100,kind),.55);
  }
});

test("느린 밀기는 31px 안팎에서 정지, 빠른 밀기는 기존 거리 유지. 취소와 동작 줄이기도 유지",t=>{
  const prev=new Map();
  let pending,reduce=false;
  for(const [key,value] of Object.entries({
    window:{matchMedia:()=>({matches:reduce})},
    requestAnimationFrame:fn=>{pending=fn;return 1;},
    cancelAnimationFrame:()=>{pending=null;}
  })){
    prev.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{configurable:true,value});
  }
  t.after(()=>{for(const [key,d] of prev)if(d)Object.defineProperty(globalThis,key,d);else delete globalThis[key];});
  const el={scrollTop:500,scrollHeight:8000,clientHeight:600};
  const pan=readerMotion({current:el});
  function flick(dy,cancel=false){
    const event=(y,timeStamp)=>({...at(10,y),timeStamp,pointerId:1});
    pan.start(event(200,0),1);pan.move(event(200-dy,100));pan.end(event(200-dy,100),cancel);
  }
  function advance(ms){const frame=pending;pending=null;frame(performance.now()+ms);}
  flick(30);advance(500);
  assert(el.scrollTop>529&&el.scrollTop<532);
  assert(!pending);
  el.scrollTop=500;
  flick(100);advance(1600);
  assert(el.scrollTop>840&&el.scrollTop<846);
  flick(30,true);assert(!pending);
  reduce=true;flick(30);assert(!pending);
  reduce=false;flick(30);pan.interrupt({type:"pointerdown",timeStamp:105});
  assert(!pending);
  assert(pan.start({...at(10,90),pointerId:2,timeStamp:105},1));
  pan.stop();
});
