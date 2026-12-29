// 화면 픽셀/ms. 오래 끌어도 손을 떼기 직전 약 0.1초만 반영한다.
const FAST = .55;
export function releaseSpeed(points, time, pointerType = "touch") {
  const last=points.at(-1);
  if(!last || time-last.t>80)return 0;
  const first=points.find(p=>p.t>=last.t-105);
  const dy=first.y-last.y;
  if(Math.abs(dy)<24 || Math.abs(dy)<Math.abs(first.x-last.x))return 0;
  const speed=dy/Math.max(16,time-first.t);
  const threshold = pointerType === "touch" ? .30 : FAST;
  return Math.abs(speed)<threshold?0:Math.sign(speed)*Math.min(6,Math.abs(speed));
}

export function wheelBoost(prev, e, height) {
  const dy=e.deltaY*(e.deltaMode===1?18:1);
  if(!prev || e.ctrlKey || e.metaKey || e.shiftKey || e.deltaMode===2 ||
     e.timeStamp-prev.timeStamp>85 || dy*prev.deltaY<=0 ||
     Math.abs(dy)<54 || Math.abs(e.deltaX)>=Math.abs(e.deltaY))return 0;
  return Math.sign(dy)*Math.min(Math.abs(dy)*.65,height*.18);
}

const reduce=()=>window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const point=e=>({x:e.clientX,y:e.clientY,t:e.timeStamp});
export function readerMotion(scroll){
  let frame=0, drag=null, wheel=null, stopped=null;
  function stop(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    drag=null;
    wheel=null;
  }
  function interrupt(e){
    stopped=frame && e.type==="pointerdown" ? e.timeStamp : null;
    stop();
  }
  function start(e,page){
    drag={id:e.pointerId,page,pointerType:e.pointerType,points:[point(e)]};
    return stopped===e.timeStamp;
  }
  function move(e){
    if(drag?.id!==e.pointerId)return;
    drag.movedAt=performance.now();
    const points=drag.points;
    points.push(point(e));
    while(points.length>1 && points[0].t<e.timeStamp-105)points.shift();
  }
  function end(e,cancel){
    if(drag?.id!==e.pointerId)return;
    const speed=releaseSpeed(drag.points,e.timeStamp,drag.pointerType);
    drag=null;
    const el=scroll.current;
    if(cancel||!el||!speed||reduce())return;
    // 손을 뗀 위치부터 시간 기준으로 감속한다. 한 번에 세 화면을 넘기지 않는다.
    const from=el.scrollTop, start=performance.now();
    // 느린 밀기는 거리와 시간을 함께 줄여 빨리 멈춘다. 0.30이면 약 31px, 0.55 이상은 기존과 같다.
    const scale=Math.min(1,Math.abs(speed)/FAST)**2;
    const distance=Math.sign(speed)*Math.min(Math.abs(speed)*345*scale,el.clientHeight*3);
    const tick=now=>{
      const ms=Math.max(0,now-start)/scale;
      const y=from+distance*(1-Math.exp(-ms/315));
      el.scrollTop=y;
      if(ms>=1500||y<=0||y>=el.scrollHeight-el.clientHeight)frame=0;
      else frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
  }
  function spin(e){
    const el=scroll.current, prev=wheel;
    stop();
    if(!el || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || reduce())return;
    const extra=wheelBoost(prev,e,el.clientHeight);
    wheel={timeStamp:e.timeStamp,deltaY:e.deltaY};
    if(extra)el.scrollTop+=extra;
  }
  return {start,move,end,stop,interrupt,spin,get held(){return drag?.page},
    get moving(){return !!frame || (drag?.movedAt!=null && performance.now()-drag.movedAt<100);}};
}
