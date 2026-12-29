import {readerMotion} from "./scrollMotion.mjs";
import {readingTool} from "./readerTouch.mjs";
import {useMemo, useLayoutEffect, useRef, useState, forwardRef, useImperativeHandle} from "react";
import {flushSync} from "react-dom";
import {InkPage} from "./InkPage.jsx";
import {visibleInk} from "./journal.mjs";
import {clampedZoom} from "./readerTools.mjs";
import {neighborPage, pageQueue, PRELOAD_PX} from "./pageRaster.mjs";

// 페이지 자리만 미리 잡고 화면 안팎에 있는 쪽만 그려 태블릿의 캔버스 사용량을 제한한다.
export const Pages=forwardRef(function Pages({doc,layout,events,page,direction,zoom,changeZoom,onPage,onTurn,word,onWord,append,...props},ref){
  const scroll=useRef(null), flow=useRef(null);
  const [near,setNear]=useState(new Set());
  const vertical=direction==="vertical";
  const [extra,setExtra]=useState(0);
  const motion=useMemo(()=>readerMotion(scroll),[]);
  const queue=useMemo(()=>vertical&&doc.numPages>1?pageQueue(scroll,motion,(viewport,step)=>{
    const next=neighborPage(flow.current.children,viewport,step);
    setExtra(next);
    return next;
  }):null,[vertical,doc,motion]);
  const pan=vertical&&readingTool(props.tool);
  useLayoutEffect(()=>{
    if(!pan)return;
    const el=scroll.current;
    document.addEventListener("pointerdown",motion.interrupt,true);
    document.addEventListener("visibilitychange",motion.stop);
    el.addEventListener("wheel",motion.spin,{passive:true});
    return ()=>{
      motion.stop();
      document.removeEventListener("pointerdown",motion.interrupt,true);
      document.removeEventListener("visibilitychange",motion.stop);
      el.removeEventListener("wheel",motion.spin);
    };
  },[doc,pan,motion,props.tool]);
  const slots=()=>flow.current.children;
  const slot=n=>slots()[vertical?n-1:0];
  function resizeBottom(){
    const sc=scroll.current,last=flow.current?.lastElementChild;
    if(!sc?.clientHeight||!last)return;
    const title=doc.numPages===1||(!vertical&&page===1)?layout.start:0;
    flow.current.style.paddingBottom=Math.max(12,sc.clientHeight-last.offsetHeight*(1-title)+1)+"px";
  }
  function jump(n){
    motion.stop();
    const sc=scroll.current,el=slot(n);
    if(!el)return;
    const pos=el.getBoundingClientRect(),start=n===1?layout.start:0;
    sc.scrollTo(0,sc.scrollTop+pos.top-sc.getBoundingClientRect().top+pos.height*start-10);
  }
  useLayoutEffect(()=>{
    resizeBottom();
    jump(page);
    queue?.pause();
    const observer=new ResizeObserver(()=>{resizeBottom();queue?.pause();});
    observer.observe(scroll.current);
    observer.observe(flow.current.lastElementChild);
    return ()=>{observer.disconnect();queue?.stop();};
  },[doc,vertical,vertical?0:page]);
  useLayoutEffect(()=>{
    if(!vertical)return;
    const observer=new IntersectionObserver(entries=>{
      setNear(old=>{
        const next=new Set(old);
        for(const e of entries){
          const n=Number(e.target.dataset.page);
          if(e.isIntersecting)next.add(n);else next.delete(n);
        }
        return next;
      });
    },{root:scroll.current,rootMargin:PRELOAD_PX+"px 0px"});
    for(const el of slots())observer.observe(el);
    return ()=>observer.disconnect();
  },[vertical,doc]);
  function position(){
    if(!vertical)return;
    queue?.pause();
    const sc=scroll.current;
    if(!sc.clientHeight)return;
    const y=sc.getBoundingClientRect().top+Math.min(sc.clientHeight*.4,slot(page).offsetHeight*.5);
    let lo=1,hi=doc.numPages;
    while(lo<hi){
      const mid=Math.ceil((lo+hi)/2);
      if(slot(mid).getBoundingClientRect().top<=y)lo=mid;
      else hi=mid-1;
    }
    if(lo!==page)onPage(lo);
  }
  function scale(ratio,x,y){
    motion.stop();
    const z=clampedZoom(zoom*ratio);
    if(z===zoom)return;
    const sc=scroll.current,el=flow.current;
    const bounds=sc.getBoundingClientRect(),before=el.getBoundingClientRect();
    // 단추로 확대할 때는 읽던 맨 윗줄, 두 손가락으로 조절할 때는 그 사이 위치를 유지한다.
    const cx=x??bounds.left+sc.clientWidth/2,cy=y??bounds.top+10;
    let current=slot(page);
    if(vertical&&y!=null)for(const p of slots()){
      if(p.getBoundingClientRect().bottom>cy){current=p;break;}
    }
    const box=current.getBoundingClientRect();
    const fx=(cx-before.left)/before.width,fy=y==null?Math.max(0,(cy-box.top)/box.height):(cy-box.top)/box.height;
    flushSync(()=>changeZoom(z));
    resizeBottom();
    const after=el.getBoundingClientRect(),post=current.getBoundingClientRect();
    sc.scrollLeft+=after.left+fx*after.width-cx;
    sc.scrollTop+=post.top+fy*post.height-cy;
  }
  useImperativeHandle(ref,()=>({jump,scale}));
  return <div ref={scroll} className="nb-scroll" data-locked={props.locked} onScroll={position}>
    <div className="nb-flow" ref={flow} style={{width:`min(${zoom}%, ${zoom*11}px)`}}>
      {(vertical?layout.ratios.map((_,i)=>i+1):[page]).map(n=>
        <div className="nb-slot" key={n} data-page={n} style={{aspectRatio:layout.ratios[n-1]}}>
          {(n===page||near.has(n)||n===extra||n===motion.held)&&<InkPage queue={queue} motion={pan?motion:null} {...props} doc={doc} page={n} direction={direction} embedded
            ink={visibleInk(events,n)} append={append} zoom={zoom} scrollRef={scroll} setZoom={scale} onTurn={onTurn}
            onWord={(box,msg)=>onWord(box?{...box,page:n}:null,msg)} selectedBox={word?.page===n?word:null}/>}
        </div>)}
    </div>
  </div>;
});
