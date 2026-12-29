export const PRELOAD_PX = 640;
export const SETTLE_MS = 250;

// PDF 좌표와 글자 위치는 원본 기준으로 두고, 배경 그림의 픽셀 수만 줄인다.
export function rasterScale(view, width, density, small, preview) {
  const pixels = small ? 1000 : Math.min(2350, Math.max(1420, Math.ceil(width*density*1.5)));
  return Math.min((preview ? 800 : pixels)/view.width, (preview ? 1100 : 3100)/view.height);
}

// 보이는 쪽이 모두 준비된 다음, 마지막으로 민 방향에서 딱 한 쪽만 더 연다.
// 확대해 다음 쪽이 미리보기 범위 밖에 있어도 전체 문서를 훑지 않는다.
export function neighborPage(slots,viewport,direction) {
  let lo=0,hi=slots.length;
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2);
    if(slots[mid].getBoundingClientRect().bottom<=viewport.top) lo=mid+1;
    else hi=mid;
  }
  let end=lo;
  while(end<slots.length && slots[end].getBoundingClientRect().top<viewport.bottom){
    // 미리보기만 열렸거나 큰 그림에 쓸 메모리가 부족하면 다음 쪽을 먼저 그리지 않는다.
    if(slots[end].firstElementChild?.dataset.sharp!=="true")return 0;
    end++;
  }
  if(lo===end)return 0;
  return direction>0 ? (end<slots.length?end+1:0) : lo;
}

// 타이머가 울려도 밀린 화면 이동을 먼저 처리한다. 큰 그림은 한 번에 한 장만 그린다.
export function pageQueue(scroll,motion,neighbor) {
  const waiting=new Map();
  let timer,frame,busy=false,stopped=false,after=0,lastTop=scroll.current?.scrollTop??0,direction=1;
  let visibleDone=0;
  function cancel(){
    clearTimeout(timer);
    if(frame!=null)cancelAnimationFrame(frame);
    frame=null;
  }
  function schedule(deadline=after){
    cancel();
    if(stopped||busy||(!waiting.size&&!neighbor))return;
    const top=scroll.current?.scrollTop;
    timer=setTimeout(()=>{
      frame=requestAnimationFrame(()=>{
        frame=null;
        const root=scroll.current;
        if(!root||!root.clientHeight)return;
        // 미리보기가 늦게 끝나 타이머를 새로 걸어도 마지막 이동 알림 때의 위치는 잊지 않는다.
        if(root.scrollTop!==top || (root.scrollTop??0)!==lastTop || motion?.moving)return pause();
        if(performance.now()<after)return schedule();
        run(root.getBoundingClientRect());
      });
    },Math.max(0,deadline-performance.now()));
  }
  function run(viewport) {
    let best,most=0;
    for(const [el,job] of waiting){
      const box=el.getBoundingClientRect();
      const overlap=Math.min(viewport.bottom,box.bottom)-Math.max(viewport.top,box.top);
      if(overlap>most){best=job;most=overlap;}
    }
    if(!best && neighbor){
      // 느린 기기에서 현재 쪽을 그리는 시간이 다음 쪽의 대기 시간을 대신하지 않도록 한다.
      const nextAfter=Math.max(after,visibleDone)+SETTLE_MS;
      if(performance.now()<nextAfter)return schedule(nextAfter);
      const page=neighbor(viewport,direction);
      if(page)best=[...waiting.values()].find(job=>job.page===page);
    }
    if(!best)return;
    waiting.delete(best.el);
    busy=true;
    best.render().finally(()=>{
      if(most>0)visibleDone=performance.now();
      busy=false;
      schedule();
    });
  }
  function pause(){
    stopped=false;
    const top=scroll.current?.scrollTop??0;
    if(top!==lastTop)direction=top>lastTop?1:-1;
    lastTop=top;
    after=performance.now()+SETTLE_MS;
    schedule();
  }
  function add(el,render,page){
    waiting.set(el,{el,render,page});
    schedule();
    return ()=>{
      waiting.delete(el);
      if(!waiting.size&&!neighbor)cancel();
    };
  }
  return {pause,add,stop(){stopped=true;cancel();}};
}
