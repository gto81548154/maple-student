// 저장소 루트에서 node tests/browser/notebook264.cjs. CHROME 또는 WEBKIT으로 브라우저를 지정할 수 있다.
// 서버와 실제 PDF 없이 InkPage의 이벤트 경로를 확인한다.
const assert = require("node:assert/strict");
const {build} = require("esbuild");
const {chromium, webkit} = require("playwright-core");

const entry = `
import React, {useMemo, useRef, useState} from "react";
import {createRoot} from "react-dom/client";
import {InkPage} from "./src/screens/notebook/InkPage.jsx";
import {visibleInk} from "./src/screens/notebook/journal.mjs";
import {readerMotion} from "./src/screens/notebook/scrollMotion.mjs";
const word=(str,x,w)=>({str,width:w,height:20,transform:[20,0,0,20,x,200],hasEOL:true});
const pending=new Promise(resolve=>window.finishPage=resolve);
const doc={getPage:async()=>({
  getViewport:({scale})=>({width:600*scale,height:1000*scale,convertToViewportPoint:(x,y)=>[x,y]}),
  getTextContent:async()=>({items:[word("study",100,60),word("a",164,10)],styles:{}}),
  render:()=>({promise:pending,cancel(){}})
})};
window.hits=[];window.turns=[];window.zoom=[];window.writes=[];
function TestPage(){
  const scroll=useRef(null),motion=useMemo(()=>readerMotion(scroll),[]);
  const [tool,setTool]=useState("word"),[dir,setDir]=useState("vertical");
  const [ink,setInk]=useState([]);
  window.mode=(tool,dir="vertical")=>{motion.stop();scroll.current.scrollTop=0;setTool(tool);setDir(dir)};
  const visible=visibleInk(ink,1);
  return <div ref={scroll} id="scroll" data-mode={tool+"-"+dir} data-ink={visible.length}>
    <InkPage doc={doc} page={1} ink={visible} tool={tool} locked={tool==="pen"||tool==="remove"}
      scrollRef={scroll} motion={dir==="vertical"?motion:null} direction={dir} zoom={100}
      append={item=>{window.writes.push(item.kind);setInk(list=>[...list,{...item,id:String(list.length)}])}}
      setZoom={ratio=>window.zoom.push(ratio)} onTurn={page=>window.turns.push(page)}
      onWord={box=>window.hits.push(box?.text)} onError={msg=>{throw Error(msg)}}/>
  </div>
}
createRoot(document.getElementById("root")).render(<TestPage/>);`;

async function check(){
  const out=await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:"jsx"},
    bundle:true,write:false,platform:"browser",jsx:"automatic",
    define:{"process.env.NODE_ENV":'"production"',"import.meta.env":'{"VITE_STUDENT_SYNC_API_URL":"https://sync.invalid/student-bundle"}'}});
  const browser=await (process.env.WEBKIT?webkit:chromium).launch({
    executablePath:process.env.WEBKIT||process.env.CHROME,headless:true});
  try{
    const p=await browser.newPage({viewport:{width:820,height:1024},hasTouch:true,isMobile:true});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.route("**/*",r=>r.abort());
    await p.setContent('<meta name="viewport" content="width=device-width"><style>body{margin:0}#scroll{width:600px;height:400px;overflow:auto}.nb-paper{position:relative}.nb-paper canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}</style><div id="root"></div>');
    await p.addScriptTag({content:out.outputFiles[0].text});
    await p.waitForFunction(()=>document.querySelector(".nb-paper")?.offsetHeight===1000);
    await p.evaluate(()=>{
      const canvas=document.querySelector(".nb-ink");
      // 합성 이벤트에는 실제 장치의 포인터 번호가 없다. 실제 터치의 캡처는 브라우저에 맡긴다.
      const capture=canvas.setPointerCapture.bind(canvas);
      canvas.setPointerCapture=id=>{if(canvas.hasPointerCapture(id))capture(id)};
      window.gesture=events=>{
        for(const [kind,x,y,width=20,id=1,type="touch"] of events){
          const down=kind==="down"||kind==="move";
          canvas.dispatchEvent(new PointerEvent("pointer"+kind,{pointerType:type,pointerId:id,
            width,height:width,clientX:x,clientY:y,bubbles:true,button:0,buttons:down?1:0}));
        }
        return document.querySelector("#scroll").scrollTop;
      };
    });
    const send=(...events)=>p.evaluate(events=>window.gesture(events),events);
    const mode=async(tool,dir="vertical")=>{
      await p.evaluate(([t,d])=>window.mode(t,d),[tool,dir]);
      await p.waitForFunction(v=>document.querySelector("#scroll").dataset.mode===v,tool+"-"+dir);
    };
    const drag=size=>send(["down",120,200,size],["move",120,140,size],["cancel",120,140,size]);
    assert.equal(await drag(80),60,"열리는 중에도 밀기");
    await mode("move");
    await p.evaluate(()=>window.finishPage());
    await p.waitForSelector('.nb-paper[aria-busy=false]');
    assert.equal(await drag(91),0);
    assert.equal(await drag(90),60);
    await mode("word");
    assert.equal(await send(["down",120,200],["move",120,190],["move",120,187]),0,"13px 넘어도 첫 이동 때 종이가 튀지 않음");
    assert.equal(await send(["move",120,178],["cancel",120,178]),9,"그다음에 실제로 민 거리만큼 이동");
    await mode("word");
    await p.touchscreen.tap(120,195);
    await send(["down",157,195,80],["move",167,195,80],["up",167,195,80]);
    await send(["down",96,195],["up",96,195]);
    await send(["down",95,195],["up",95,195]);
    await send(["down",130,195],["move",143,195],["move",130,195],["up",130,195]);
    await send(["down",130,195],["up",143,195]);
    await send(["down",130,195,91],["up",130,195,91]);
    await send(["down",130,195],["cancel",130,195]);
    assert.deepEqual(await p.evaluate(()=>window.hits),["study","study","study"],"손가락 흔들림과 낱말 선택");
    await send(["down",120,195],["down",230,195,20,2],["move",270,195,20,2],["up",270,195,20,2],["up",120,195]);
    assert(await p.evaluate(()=>window.zoom[0]>1&&window.hits.length===3));
    await mode("word","horizontal");
    await send(["down",180,195],["move",100,195],["up",100,195]);
    assert.deepEqual(await p.evaluate(()=>window.turns),[2]);
    for(const tool of ["pen","remove"]){
      await mode(tool);
      assert.equal(await drag(80),0);
      await send(["down",120,196,1,7,"pen"],["move",160,196,1,7,"pen"],["up",170,196,1,7,"pen"]);
      await p.waitForFunction(count=>document.querySelector("#scroll").dataset.ink===count,tool==="pen"?"1":"0");
    }
    assert.deepEqual(await p.evaluate(()=>window.writes),["pen","remove"]);
    assert.deepEqual(await p.evaluate(()=>window.hits),["study","study","study"]);
    assert.deepEqual(errors,[]);
    console.log("통과",browser.browserType().name(),"쪽 준비 중 밀기·넓은 손가락·낱말·확대·가로 넘김·펜·지우개");
  } finally {await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1});
