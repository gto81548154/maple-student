// [213차수] 무작위 번호는 창을 새로 열 때 바뀐다. 학생이 보는 화면과 답안은 보내지 않는다.
export function watchPresence({ win, doc, send, build, onUpdate, interval=30000 }) {
  const bytes = win.crypto.getRandomValues(new Uint8Array(16));
  const key = Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("");
  let stopped=false, shown=false, seq=0, timer, lastTarget, pending, attempts=0;
  let lastVisibleAt=0, retried=false;
  // 복귀 직후 통신이 끊겨도 타이머는 한 개만 유지한다.
  function schedule(delay) {
    clearTimeout(timer);
    timer=setTimeout(()=>report(!doc.hidden,true),delay);
  }
  async function report(visible, force=false) {
    if (stopped || (!force && shown===visible)) return;
    if (visible) {
      if (!shown) retried=false;
      lastVisibleAt=Date.now();
      schedule(interval);
    } else clearTimeout(timer);
    shown=visible;
    const current=++seq;
    let target;
    try {
      target=await send({win:key,seq:current,visible});
    } catch {
      if (!stopped && current===seq && shown && !doc.hidden && !retried) {
        retried=true;
        schedule(Math.min(4000,interval));
      }
      return;
    }
    if (stopped || current!==seq || !shown || doc.hidden) return;
    try {
      if (target===null) { pending=lastTarget=undefined; attempts=0; return; }
      if (typeof target!=="string" || !(Date.parse(target)>Date.parse(build)) || target===lastTarget) return;
      if (pending!==target) { pending=target; attempts=0; }
      // 새 버전을 실제로 확인할 때까지 기존 접속 신호에서 두 번 더 확인한다. 새 타이머나 전체 요청은 만들지 않는다.
      if (attempts>=3) return;
      attempts++;
      const accepted=await onUpdate(target);
      if (!stopped && pending===target && accepted===true) lastTarget=target;
    } catch { /* 업데이트 확인 실패는 다음 접속 신호에서 처리한다. */ }
  }
  const hide=()=>report(false);
  // 카톡 창이나 설치형 앱에서 화면 전환 신호가 빠지거나 타이머가 멈춘 경우에만 보충한다.
  // 터치·키 입력 내용은 읽거나 보내지 않는다.
  const resume=()=>{
    if (doc.hidden || stopped) return;
    const age=Date.now()-lastVisibleAt;
    if (!shown || age>=interval || age<0) report(true,true);
  };
  const change=()=>doc.hidden ? hide() : resume();
  const online=()=>{if(!doc.hidden)report(true,true);};
  const listeners=[
    [doc,"visibilitychange",change],[win,"pagehide",hide],[win,"pageshow",resume],
    [win,"online",online],[win,"focus",resume],[doc,"resume",resume],
    [doc,"pointerdown",resume],[doc,"keydown",resume],
  ];
  for (const [target,event,handler] of listeners) target.addEventListener(event,handler,true);
  resume();
  return ()=>{
    if (shown) hide();
    stopped=true;
    clearTimeout(timer);
    for (const [target,event,handler] of listeners) target.removeEventListener(event,handler,true);
  };
}
