import test from "node:test";
import assert from "node:assert/strict";
import {readerMotion} from "../src/screens/notebook/scrollMotion.mjs";
import {segmentsTouch,strokeContactRadius,REMOVE_RADIUS} from "../src/screens/notebook/geometry.mjs";

test("이동 신호가 100ms 안에 있거나 관성이 남아 있을 때만 그리기를 미룬다",t=>{
  let now=10;
  t.mock.method(performance,"now",()=>now);
  globalThis.window={};
  globalThis.requestAnimationFrame=()=>1;
  globalThis.cancelAnimationFrame=()=>{};
  t.after(()=>{delete globalThis.window;delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;});
  const m=readerMotion({current:{scrollTop:100,clientHeight:500,scrollHeight:5000}});
  const event=y=>({pointerType:"touch",pointerId:1,clientX:21,clientY:y,timeStamp:now});
  m.start(event(220),2);
  assert.equal(m.moving,false);
  now=60;m.move(event(190));
  now=159;assert.equal(m.moving,true);
  now=160;assert.equal(m.moving,false);
  m.start(event(190),2);now=210;m.move(event(140));m.end(event(140),false);
  now+=500;assert.equal(m.moving,true);
  m.stop();assert.equal(m.moving,false);
});
for(const thickness of [22,36,2.8])test("선 너비 "+thickness+"에서 지우개가 닿으면 지우고 1픽셀 틈이 있으면 남긴다",()=>{
  const radius=strokeContactRadius(thickness);
  assert.equal(REMOVE_RADIUS,.012);
  for(const [w,h] of [[1000,1400],[750,500],[1375,1925]]){
    for(const gap of [0,1]){
      const d=(12+thickness/2)*w/1000+gap;
      const a={x:.4,y:.5+d/h},b={x:.6,y:.5+d/h};
      const p={x:.2,y:.5},q={x:.8,y:.5};
      assert.equal(segmentsTouch(a,b,p,q,w,h,radius),gap===0,"가로선 "+w+"px 간격 "+gap);
      const c={x:.5+d/w,y:.4};
      assert.equal(segmentsTouch(c,c,{x:.5,y:.1},{x:.5,y:.9},w,h,radius),gap===0,"세로선 "+w+"px 간격 "+gap);
    }
  }
});
