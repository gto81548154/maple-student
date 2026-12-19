// [213차수] 무작위 번호는 창을 새로 열 때 바뀐다. 학생이 보는 화면과 답안은 보내지 않는다.
export function watchPresence({ win, doc, send, build, onUpdate, interval=30000 }) {
  const bytes = win.crypto.getRandomValues(new Uint8Array(16));
  const key = Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("");
  let stopped=false, shown, seq=0, timer, lastTarget, pending, attempts=0;
  async function report(visible, force=false) {
    if (stopped || (!force && shown===visible)) return;
    clearTimeout(timer);
    shown=visible;
    const current=++seq;
    if (visible) timer=setTimeout(()=>report(!doc.hidden,true),interval);
    try {
      const target=await send({win:key,seq:current,visible});
      if (stopped || current!==seq || !shown || doc.hidden) return;
      if (target===null) { pending=lastTarget=undefined; attempts=0; return; }
      if (typeof target!=="string" || !(Date.parse(target)>Date.parse(build)) || target===lastTarget) return;
      if (pending!==target) { pending=target; attempts=0; }
      // 새 버전을 실제로 확인할 때까지 기존 접속 신호에서 두 번 더 확인한다. 새 타이머나 전체 요청은 만들지 않는다.
      if (attempts>=3) return;
      attempts++;
      const accepted=await onUpdate(target);
      if (!stopped && pending===target && accepted===true) lastTarget=target;
    } catch { /* 연결이 끊겨도 학습은 계속한다. 다음 신호에서 다시 확인한다. */ }
  }
  const change=()=>report(!doc.hidden);
  const hide=()=>report(false);
  const online=()=>{if(!doc.hidden)report(true,true);};
  doc.addEventListener("visibilitychange",change);
  win.addEventListener("pagehide",hide);
  win.addEventListener("pageshow",change);
  win.addEventListener("online",online);
  if (!doc.hidden) change();
  return ()=>{
    if (shown) hide();
    stopped=true;
    clearTimeout(timer);
    doc.removeEventListener("visibilitychange",change);
    win.removeEventListener("pagehide",hide);
    win.removeEventListener("pageshow",change);
    win.removeEventListener("online",online);
  };
}
