import { useLayoutEffect, useRef, useState } from "react";
import { createPenFilter, pointerSamples } from "./penStroke.mjs";
import { segmentsTouch, drawSmoothStroke, REMOVE_RADIUS, strokeContactRadius } from "./geometry.mjs";
import {attachContext} from "./contextMeaning.mjs";
import { wordBoxesFromTextItems } from "./wordSpeech.mjs";
import { isPalm, readingTool, tappedWord, withinTap } from "./readerTouch.mjs";
import { rasterScale } from "./pageRaster.mjs";

import {defaultPen, validPen} from "./readerTools.mjs";

// 종이 너비에 대한 비율. 표시와 실제 지우기에 같은 값을 쓴다.
const MASK_WIDTH=.023;

export function paint(ctx, item, w, h) {
  const pen=validPen(item.pen)?item.pen:defaultPen;
  const erase=item.kind==="mask";
  const points=item.points.map(p=>({x:p.x*w,y:p.y*h}));
  ctx.save();
  ctx.globalCompositeOperation=erase?"destination-out":"source-over";
  ctx.lineCap=ctx.lineJoin="round";
  ctx.fillStyle=ctx.strokeStyle=pen.color;
  const thickness=w*(erase ? MASK_WIDTH : pen.width/1000);
  ctx.lineWidth=thickness;
  if(!erase&&pen.type==="marker")ctx.globalAlpha=.36;
  if(!erase&&pen.type==="pencil"){
    ctx.globalAlpha=.65;
    ctx.setLineDash([thickness*1.4,thickness*.42]);
  }
  if(!erase&&pen.type==="brush"&&points.length>1){
    let start=points[0],width=.35;
    for(let i=1;i<points.length;i++){
      const p=points[i-1],q=points[i];
      const end=i===points.length-1?q:{x:(p.x+q.x)/2,y:(p.y+q.y)/2};
      const speed=1000*Math.hypot(p.x-q.x,p.y-q.y)/w;
      width=.58*width+.42*(.35+1.15/(1+speed*.13));
      ctx.lineWidth=thickness*width*Math.min(1,(points.length-i+1)/4);
      ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.quadraticCurveTo(p.x,p.y,end.x,end.y);ctx.stroke();
      start=end;
    }
  }else drawSmoothStroke(ctx,points);
  ctx.restore();
}

// [194차수] 손바닥처럼 넓게 닿은 터치는 두 손가락 이동으로 치지 않는다.
const PAIR_GAP_MS = 350, PEN_QUIET_MS = 500;

export function InkPage({ queue, motion, doc, page, ink, tool, locked, append, zoom, setZoom, scrollRef, onTurn, onError, onWord, selectedBox, penAt, pen=defaultPen, direction="horizontal", embedded, writing }) {
  const paper = useRef(null), layer = useRef(null), pdf = useRef(null);
  const ring = useRef(null), ringOrigin = useRef(null);
  const eraser = tool==="mask" || tool==="remove";
  function hideRing() {
    if (ring.current) ring.current.hidden=true;
    ringOrigin.current=null;
  }
  function showRing(e,box) {
    const el=ring.current;
    if (!el || !ready) return;
    const x=e.clientX-box.left,y=e.clientY-box.top;
    if (x<0 || x>box.width || y<0 || y>box.height) return hideRing();
    ringOrigin.current=box;
    el.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
    el.hidden=false;
  }
  const session = useRef(null), touches = useRef(new Map()), frame = useRef(0);
  const [size, setSize] = useState(null);
  const [ready, setReady] = useState(false);
  const [small,setSmall]=useState(()=>embedded&&zoom<60);
  useLayoutEffect(()=>{
    if(!embedded)return;
    const timer=setTimeout(()=>setSmall(zoom<60),220);
    return ()=>clearTimeout(timer);
  },[embedded,zoom<60]);
  const redrawRef = useRef(null);
  const boxes = useRef(null), tap = useRef(null);
  const swipe = useRef(null);
  // [194차수] 펜 잠금 중 두 손가락 이동·확대용. 한 손가락(손바닥)은 계속 무시한다.
  const pair = useRef({touches:new Map(), on:false});
  useLayoutEffect(hideRing,[zoom,tool,locked,direction]);
  useLayoutEffect(()=>{
    if(!eraser)return;
    const sc=scrollRef.current;
    // 확대 직후 이미 새 위치에서 펜을 댔다면, 뒤늦은 scroll로 원을 지우지 않는다.
    function moved(){
      const start=ringOrigin.current;
      if(!start)return;
      const now=layer.current.getBoundingClientRect();
      if(start.left!==now.left || start.top!==now.top)hideRing();
    }
    sc?.addEventListener("scroll",moved);
    window.addEventListener("blur",hideRing);
    return ()=>{
      sc?.removeEventListener("scroll",moved);
      window.removeEventListener("blur",hideRing);
    };
  },[eraser,scrollRef]);
  useLayoutEffect(() => {
    // A gesture started before changing tools must not finish as a tap or drag.
    touches.current.clear();
    pair.current = {touches:new Map(), on:false};
    tap.current = null;
    swipe.current = null;
    if (session.current) {
      if(writing)writing.current=false;
      session.current = null;
      redrawRef.current?.();
    }
  }, [tool,locked,direction]);
  useLayoutEffect(() => {
    let active = true, task, dequeue;
    const observer = new ResizeObserver(() => {
      const width = paper.current?.clientWidth;
      if (width) setSize(prev => prev?.width === width ? prev : {width});
    });
    observer.observe(paper.current);
    const background=pdf.current,overlay=layer.current;
    paper.current.dataset.sharp="false";
    doc.getPage(page).then(async pg => {
      if (!active) return;
      const viewport = pg.getViewport({scale:1});
      pg.getTextContent().then(content => {
        if (!active) return;
        const ctx = document.createElement("canvas").getContext("2d");
        boxes.current = wordBoxesFromTextItems(content.items,{
          viewW:viewport.width, viewH:viewport.height, toView:(x,y)=>viewport.convertToViewportPoint(x,y),
          measure:(text,item)=>{
            ctx.font = "16px " + (content.styles[item.fontName]?.fontFamily || "sans-serif");
            return ctx.measureText(text).width;
          },
        });
        // Extra context is optional. Damaged note labels must not disable a tap.
        try {
          const rows=content.items.filter(r=>r.str?.trim()).map(r=>{
            const [x,y]=viewport.convertToViewportPoint(r.transform[4],r.transform[5]);
            return {text:r.str,x,y,w:r.width,h:r.height};
          });
          attachContext(boxes.current,rows,viewport.width,viewport.height);
        } catch { /* keep the ordinary dictionary */ }
      }).catch(()=>{ if (active) boxes.current=[]; });
      paper.current.style.aspectRatio = viewport.width + "/" + viewport.height;
      // 그리는 중에는 기존 그림과 필기·낱말 층을 그대로 둔다. 완성된 배경만 교체한다.
      async function draw(preview) {
        const scale=rasterScale(viewport,scrollRef.current.clientWidth,window.devicePixelRatio||1,small,preview);
        const view=pg.getViewport({scale});
        const canvas=document.createElement("canvas");
        canvas.setAttribute("aria-label",page+"쪽 본문");
        canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
        try {
          task=pg.render({canvasContext:canvas.getContext("2d"),viewport:view});
          await task.promise;
          if (!active) return;
          const old=background.firstChild;
          background.replaceChildren(canvas);
          if(!preview)paper.current.dataset.sharp="true";
          if (old) old.width=old.height=0;
        } finally {
          task=null;
          if (!canvas.parentNode) canvas.width=canvas.height=0;
        }
      }
      await draw(!!queue);
      if (!active) return;
      setReady(true);
      if (queue) dequeue=queue.add(paper.current,async()=>{
        try { await draw(false); }
        catch { /* 취소 또는 메모리 부족으로 큰 그림을 못 그려도 읽던 쪽은 남긴다. */ }
      },page);
    }).catch(() => { if (active) onError("이 쪽을 읽지 못했어요. 자료를 다시 열어 주세요."); });
    return () => { active = false; dequeue?.(); task?.cancel(); observer.disconnect(); cancelAnimationFrame(frame.current);
      frame.current=0;
      queueMicrotask(()=>{if(!background.isConnected||pdf.current!==background){
        if(session.current&&writing)writing.current=false;
        const old=background.firstChild;
        if(old)old.width=old.height=0;
        overlay.width=overlay.height=0;
      }});
    };
  }, [doc,page,small,queue]);
  function redraw() {
    const el = layer.current;
    if (!el || !ready) return;
    // CSS가 터치 영역을 유지한다. 빈 쪽에는 첫 획을 쓰기 전까지 큰 필기 그림이 필요 없다.
    if (!ink.length && !session.current) {
      if(el.width!==1 || el.height!==1) el.width=el.height=1;
      return;
    }
    const box = el.getBoundingClientRect(), w = box.width, h = box.height;
    if(!w||!h)return;
    const density = Math.min(devicePixelRatio || 1, 2350 / w, 3100 / h);
    const width = Math.max(1, Math.round(w * density)), height = Math.max(1,Math.round(h * density));
    if (el.width !== width || el.height !== height) { el.width = width; el.height = height; }
    const ctx = el.getContext("2d");
    ctx.setTransform(width/w,0,0,height/h,0,0); ctx.clearRect(0,0,w,h);
    const active = session.current;
    for (const item of ink) if (!active?.removed.has(item.id)) paint(ctx,item,w,h);
    if (active?.filter && active.tool !== "remove") paint(ctx,{kind:active.tool, pen:active.pen, points:active.filter.points},w,h);
  }
  redrawRef.current = redraw;
  useLayoutEffect(redraw, [ready,size,ink,zoom]);
  function later() {
    if (!frame.current) frame.current = requestAnimationFrame(() => {frame.current = 0; redrawRef.current();});
  }
  function sample(active, e) {
    const box = layer.current.getBoundingClientRect();
    if(eraser)showRing(e,box);
    const x = Math.min(1,Math.max(0,(e.clientX-box.left)/box.width));
    const y = Math.min(1,Math.max(0,(e.clientY-box.top)/box.height));
    if (!active.filter) active.filter = createPenFilter({x,y},box.width,e.pointerType);
    else active.filter.add({x,y});
    if (active.tool === "remove") {
      for (const item of ink) {
        if (item.kind !== "pen" || active.removed.has(item.id)) continue;
        const radius=strokeContactRadius(validPen(item.pen)?item.pen.width:defaultPen.width);
        const hit = item.points.some((p,i) => {
          const q = item.points[Math.max(0,i-1)];
          return segmentsTouch(active.previous || {x,y}, {x,y}, p,q,box.width,box.height,radius);
        });
        if (hit) active.removed.add(item.id);
      }
      active.previous = {x,y};
    }
  }
  function down(e) {
    // 그리는 중에도 손가락으로 쪽을 밀 수 있다. 필기와 낱말 선택은 쪽이 보일 때만 받는다.
    if (e.button !== 0 || (!ready && !(e.pointerType === "touch" && readingTool(tool)))) return;
    // Reject touch before collecting gesture points, including between pen strokes.
    if (e.pointerType === "touch" && (session.current?.type === "pen" || isPalm(e, tool))) return;
    if (e.pointerType === "touch" && !session.current) hideRing();
    if (e.pointerType === "touch" && locked) {
      // [194차수] 펜 잠금 중: 손가락 두 개가 거의 동시에 닿았을 때만 화면 이동·확대를 연다.
      const pr = pair.current;
      if (isPalm(e) || e.timeStamp - (penAt?.current || -1e9) < PEN_QUIET_MS) { pr.on = false; return; }
      e.currentTarget.setPointerCapture(e.pointerId);
      pr.touches.set(e.pointerId,{x:e.clientX,y:e.clientY,time:e.timeStamp});
      const times = [...pr.touches.values()].map(t => t.time);
      pr.on = pr.touches.size === 2 && Math.abs(times[0]-times[1]) <= PAIR_GAP_MS;
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType === "touch" || readingTool(tool)) {
      touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if (touches.current.size > 1) {
        hideRing();
        tap.current=null; swipe.current=null;
        session.current = null; if(writing)writing.current=false; later(); return;
      }
      const stopped=motion?.start(e,page);
      if(stopped)return;
      if (direction==="horizontal" && zoom <= 100 && readingTool(tool)) {
        swipe.current = {id:e.pointerId, x:e.clientX, y:e.clientY};
      }
      if (tool === "move" || !ready) return;
    } else if (e.pointerType === "pen") {
      touches.current.clear(); session.current = null; tap.current=null; swipe.current=null;
      pair.current = {touches:new Map(), on:false};
    }
    if (tool==="word") {
      tap.current={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp}; return;
    }
    if (session.current) return;
    const active = {id:e.pointerId,type:e.pointerType,tool,pen:tool==="pen"?pen:undefined,removed:new Set()};
    session.current = active;
    if(writing)writing.current=true;
    sample(active,e); later();
  }
  function move(e) {
    if (swipe.current?.id === e.pointerId && Math.abs(e.clientY-swipe.current.y)>32) swipe.current=null;
    if (tap.current?.id === e.pointerId) {
      if (!withinTap(tap.current,e)) {
        tap.current=null;
        if(e.pointerType==="touch"){
          // 누름으로 기다린 거리는 종이 이동과 손을 뗀 뒤의 속도에서 모두 뺀다.
          touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
          motion?.start(e,page);
          return;
        }
      } else if (e.pointerType === "touch") return;
    }
    const active = session.current;
    if (eraser && !active && e.pointerType!=="touch" && !e.buttons) {
      showRing(e,layer.current.getBoundingClientRect());
      return;
    }
    if (active?.id === e.pointerId) {
      for (const event of pointerSamples(e)) sample(active,event);
      later(); return;
    }
    const pr = pair.current, held = pr.touches.get(e.pointerId);
    if (held) {
      const next = {x:e.clientX, y:e.clientY, time:held.time};
      pr.touches.set(e.pointerId,next);
      if (isPalm(e)) pr.on = false;
      if (!pr.on || active) return;
      const other = [...pr.touches].find(([id]) => id !== e.pointerId)?.[1], sc = scrollRef.current;
      if (!other) return;
      // 두 손가락 가운데 점이 움직인 만큼 밀고, 벌어진 만큼 확대한다.
      sc.scrollLeft += (held.x-next.x)/2; sc.scrollTop += (held.y-next.y)/2;
      const distance = p => Math.hypot(p.x-other.x,p.y-other.y);
      if (distance(held) > 1) setZoom(distance(next)/distance(held), (other.x+next.x)/2,(other.y+next.y)/2);
      return;
    }
    const prev = touches.current.get(e.pointerId);
    if (!prev || active?.type === "pen") return;
    const next = {x:e.clientX, y:e.clientY}, sc = scrollRef.current;
    const other = [...touches.current].find(([id]) => id !== e.pointerId)?.[1];
    touches.current.set(e.pointerId,next);
    if (other) {
      const distance = p => Math.hypot(p.x-other.x,p.y-other.y);
      if (distance(prev) > 1) setZoom(distance(next)/distance(prev), (other.x+next.x)/2,(other.y+next.y)/2);
    } else { motion?.move(e); sc.scrollLeft += prev.x-next.x; sc.scrollTop += prev.y-next.y; }
  }
  function end(e, cancelled) {
    if(!session.current || session.current.id===e.pointerId) hideRing();
    motion?.end(e,cancelled);
    if (pair.current.touches.delete(e.pointerId)) { pair.current.on = false; return; }
    touches.current.delete(e.pointerId);
    if (swipe.current?.id === e.pointerId) {
      const dx=e.clientX-swipe.current.x, dy=e.clientY-swipe.current.y;
      swipe.current=null;
      if (!cancelled && zoom<=100 && Math.abs(dx)>=60 && Math.abs(dx)>3*Math.abs(dy)) {
        tap.current=null;
        onTurn(page+(dx<0?1:-1));
        return;
      }
    }
    if (tap.current?.id === e.pointerId) {
      const start=tap.current; tap.current=null;
      if (!cancelled && e.timeStamp-start.time<650 && withinTap(start,e)) {
        const box=layer.current.getBoundingClientRect();
        const hit=tappedWord(boxes.current,box,start,e);
        if (hit) onWord(hit);
        else if (tool==="word" && !boxes.current?.length) onWord(null, boxes.current ? "이 쪽에 읽을 영어 글자가 없어요." : "낱말 위치를 읽고 있어요. 잠시 후 다시 눌러 주세요.");
      }
    }
    const active = session.current;
    if (active?.id !== e.pointerId) return;
    session.current = null;
    if(writing)writing.current=false;
    if (!cancelled) {
      sample(active,e);
      hideRing();
      if (active.tool === "remove") {
        if (active.removed.size) append({kind:"remove",page,targets:[...active.removed]});
      } else append({kind:active.tool,page,pen:active.pen,points:active.filter.finish()});
    }
    later();
  }
  return <div ref={paper} className="nb-paper" style={{width:embedded?"100%":zoom+"%"}} aria-busy={!ready}>
    <div ref={pdf}/>
    {selectedBox && <span aria-hidden="true" className="nb-word-mark" style={{left:selectedBox.x*100+"%",top:selectedBox.y*100+"%",width:selectedBox.w*100+"%",height:selectedBox.h*100+"%"}}/>}
    <canvas className="nb-ink" ref={layer} aria-label={page+"쪽 필기"} onPointerDown={down} onPointerMove={move} onPointerLeave={hideRing}
      onPointerUp={e=>end(e,false)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}/>
    {eraser&&<span ref={ring} className="nb-eraser-ring" hidden aria-hidden="true"
      style={{width:100*(tool==="mask"?MASK_WIDTH:2*REMOVE_RADIUS)+"%"}}/>}
  </div>;
}
