import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QrBox } from "./Qr.jsx";
import { tabletPost } from "../core/tablet.js";
import { TAP, UI } from "../theme/tokens.jsx";

const button = {minHeight:TAP,border:0,borderRadius:12,padding:"8px 14px",cursor:"pointer",font:"inherit",fontWeight:750};
const primary = {...button,width:"100%",background:UI.navy,color:"#fff"};


export function TabletLink({id, token, compact = false, staff = false, renderTrigger}) {
  const cancel = ticket => tabletPost(staff?"staff-cancel":"cancel",{ticket});
  const [panel,setPanel] = useState(null);
  const trigger = useRef(null), dialog = useRef(null), current = useRef(null);
  const restoreFocus = useRef(false);
  const close = () => { current.current = null; restoreFocus.current=true; setPanel(null); };
  // 출석 창에서 연 단추는 태블릿 창이 닫힌 뒤에야 다시 붙는다.
  useLayoutEffect(()=>{
    if(!panel && restoreFocus.current){
      restoreFocus.current=false;
      trigger.current?.focus();
    }
  },[panel]);
  const issue = async () => {
    const request = {};
    current.current = request;
    setPanel({state:"loading"});
    const started = Date.now();
    try {
      const data = staff ? await tabletPost("staff-issue",{tid:String(id),tk:token})
        : await tabletPost("issue",{id:String(id),t:token});
      if (!/^[a-f0-9]{64}$/.test(data.ticket) || !(data.ttl > 0)) throw new Error();
      if (current.current !== request) { cancel(data.ticket).catch(() => {}); return; }
      const until = started + Math.min(90000,data.ttl);
      const url = new URL("/",location.origin);
      // 매번 다른 검색 문자열을 써서 이전 탭에서 해시만 바뀌는 것을 막는다.
      url.searchParams.set("tablet",(staff?"staff-":"")+crypto.randomUUID());
      url.hash = data.ticket;
      Object.assign(request,{ticket:data.ticket,until});
      setPanel({state:"ready",url:url.href,until});
    } catch {
      if (current.current === request) setPanel({state:"error"});
    }
  };
  const dismiss = async () => {
    const req = current.current;
    if (!req?.ticket || Date.now() >= req.until) return close();
    setPanel({state:"cancelling"});
    try {
      await cancel(req.ticket);
      if (current.current === req) close();
    } catch {
      if (current.current === req) setPanel({state:"uncertain",until:req.until,left:Math.max(0,Math.ceil((req.until-Date.now())/1000))});
    }
  };
  useEffect(() => {
    const leave = () => {
      const req = current.current;
      current.current = null;
      if (req?.ticket && Date.now() < req.until) cancel(req.ticket).catch(() => {});
    };
    const onHide = () => { leave(); setPanel(null); };
    window.addEventListener("pagehide",onHide);
    return () => { window.removeEventListener("pagehide",onHide); leave(); };
  },[]);
  useEffect(() => {
    if (!panel?.until) return;
    const tick = () => {
      const left = Math.ceil((panel.until-Date.now())/1000);
      setPanel(prev => prev?.until !== panel.until ? prev : left>0 ? {...prev,left} : {state:"expired"});
    };
    tick();
    const clock = setInterval(tick,500);
    return () => clearInterval(clock);
  },[panel?.until]);
  useEffect(() => { if (panel && !dialog.current.open) dialog.current.showModal(); },[!!panel]);
  const busy = panel?.state === "cancelling";
  const launcher = (
    <div style={compact ? {display:"contents"} : {padding:"0 16px 8px",textAlign:"center"}}>
      <button ref={trigger} type="button" onClick={issue} style={compact ? undefined : {...button,fontSize:14,color:UI.navy,background:"#e8f1fc",display:"inline-flex",gap:9,alignItems:"center"}}>
        <svg width="18" height="21" viewBox="0 0 18 21" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="2" y="1.5" width="14" height="18" rx="2.5"/><path d="M7 16.5h4"/></svg>
        태블릿에서 열기
      </button>
    </div>
  );
  return <>
    {/* 출석 창에서 열면 발급·오류·취소 중에도 출석 QR을 함께 보여 주지 않는다. */}
    {renderTrigger ? (!panel && renderTrigger(launcher)) : launcher}
    {panel && createPortal(<dialog ref={dialog} aria-labelledby="tablet-title" onCancel={e=>{e.preventDefault(); if(!busy) dismiss();}}
      style={{margin:"auto",width:"min(350px,92vw)",padding:"24px 18px 18px",border:0,borderRadius:22,color:UI.navy,textAlign:"center",lineHeight:1.55}}>
      <style>{"dialog[aria-labelledby=tablet-title]::backdrop{background:#0c1c35aa}"}</style>
      <h2 id="tablet-title" style={{fontSize:21}}>태블릿에서 열기</h2>
      {panel.state === "ready" ? <>
        <p style={{margin:"6px 0 15px",fontSize:14}}>태블릿 카메라로 아래 QR을 찍어 주세요.</p>
        <QrBox value={panel.url} size={230}/>
        <p style={{marginTop:8,color:"#155993",fontWeight:800}}>한 번만 사용 · {panel.left ?? Math.ceil((panel.until-Date.now())/1000)}초 남음</p>
        <p style={{margin:"5px 0 16px",fontSize:13,color:UI.sub}}>{staff?"선생님 계정은 ‘사용 종료’를 누를 때까지 이 태블릿에 연결돼요. 창을 닫거나 전원을 껐다 켜도 유지돼요.":"연결 후에는 화면이나 전원을 껐다 켜도 로그인 상태가 유지돼요."}<br/><strong>기기를 다른 사람에게 넘기기 전에 꼭 ‘사용 종료’를 눌러 주세요.</strong></p>
      </> : <p role="status" style={{margin:"18px 0"}}>{{
        loading:"QR을 준비하고 있어요.",cancelling:"사용하지 않은 QR을 취소하고 있어요.",
        expired:"시간이 지났어요. 필요하면 다시 만들어 주세요.",
        error:"QR을 만들지 못했어요. 연결을 확인해 주세요.",
        uncertain:"취소를 확인하지 못했어요. 남은 " + panel.left + "초 동안 QR을 공유하지 마세요."
      }[panel.state]}</p>}
      {["expired","error"].includes(panel.state) && <button type="button" style={{...primary,marginBottom:8}} onClick={issue}>새 QR 만들기</button>}
      <button type="button" disabled={busy} style={primary} onClick={dismiss}>{panel.state === "ready" ? "닫기 · 미사용 QR 취소" : panel.state === "uncertain" ? "취소 다시 시도" : "닫기"}</button>
    </dialog>,document.body)}
  </>;
}
