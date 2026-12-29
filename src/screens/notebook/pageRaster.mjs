export const PRELOAD_PX = 640;
export const SETTLE_MS = 160;

// PDF 좌표와 글자 위치는 원본 기준으로 두고, 배경 그림의 픽셀 수만 줄인다.
export function rasterScale(view, width, density, small, preview) {
  const pixels = small ? 1000 : Math.min(2350, Math.max(1420, Math.ceil(width*density*1.5)));
  return Math.min((preview ? 800 : pixels)/view.width, (preview ? 1100 : 3100)/view.height);
}

// 한 문서에서 큰 그림을 한 장씩만 준비한다. 대기 중인 쪽은 실행 직전에 다시 확인한다.
export function pageQueue(scroll) {
  const waiting = new Map();
  let timer, busy=false, after=0;
  function schedule() {
    clearTimeout(timer);
    if (!busy && waiting.size) timer=setTimeout(run, Math.max(0,after-performance.now()));
  }
  function run() {
    const root=scroll.current;
    if (!root || !root.clientHeight) return;
    const viewport=root.getBoundingClientRect();
    let best, most=0;
    for (const el of waiting.keys()) {
      const box=el.getBoundingClientRect();
      const overlap=Math.min(viewport.bottom,box.bottom)-Math.max(viewport.top,box.top);
      if (overlap>most) { best=el; most=overlap; }
    }
    if (!best) return;
    const render=waiting.get(best);
    waiting.delete(best);
    busy=true;
    render().finally(()=>{ busy=false; schedule(); });
  }
  function pause() {
    after=performance.now()+SETTLE_MS;
    schedule();
  }
  function add(el,render) {
    waiting.set(el,render);
    schedule();
    return ()=>{
      waiting.delete(el);
      if (!waiting.size) clearTimeout(timer);
    };
  }
  return {pause,add};
}
