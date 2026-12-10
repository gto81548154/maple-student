import React,{useEffect,useState} from "react";
import {WORKER_ORIGIN} from "../../core/config.jsx";
import {maplePushOptions,pushSupport} from "../../core/pwa.jsx";

const scopeFor=tid=>new URL("/staff-chat-push/"+encodeURIComponent(tid)+"/",location.origin).href;

async function registrationFor(tid) {
  const scope=scopeFor(tid);
  const reg=await navigator.serviceWorker.getRegistration(scope);
  return reg?.scope===scope ? reg : null;
}
async function subscribeOnPhone(tid) {
  const reg=await navigator.serviceWorker.register("/sw.js",{scope:scopeFor(tid)});
  if (!reg.active) {
    const worker=reg.installing || reg.waiting;
    await new Promise((resolve,reject)=>{
      const finish=ok=>{clearTimeout(timer);worker?.removeEventListener("statechange",check);
        if(ok)resolve();else reject(new Error("알림 준비가 지연됐어요. 다시 눌러 주세요."));};
      const check=()=>{if(reg.active || worker?.state==="activated")finish(true);else if(worker?.state==="redundant")finish(false);};
      const timer=setTimeout(()=>finish(false),10000);
      worker?.addEventListener("statechange",check);check();
    });
  }
  return (await reg.pushManager.getSubscription()) || reg.pushManager.subscribe(maplePushOptions());
}
async function save(auth,endpoint,action) {
  const r=await fetch(WORKER_ORIGIN+"/push/staff-subscribe",{method:"POST",cache:"no-store",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({tid:auth.tid,tk:auth.tk,endpoint,action}),signal:AbortSignal.timeout(12000)});
  const result=await r.json();
  if (!r.ok || !result.success) throw new Error("알림 설정을 저장하지 못했어요. 다시 눌러 주세요.");
  return result.enabled;
}
export default function StaffAlert({auth}) {
  const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(true),[message,setMessage]=useState("");
  const supported=pushSupport()==="supported";
  useEffect(()=>{
    let live=true;
    async function check(){
      try {
        if(!supported)return;
        const reg=await registrationFor(auth.tid);
        const sub=await reg?.pushManager.getSubscription();
        const on=sub && await save(auth,sub.endpoint,"status");
        if(live)setEnabled(!!on);
      } catch {if(live)setMessage("알림 상태를 확인하지 못했어요.");}
      finally {if(live)setBusy(false);}
    }
    void check();return ()=>{live=false;};
  },[auth.tid,auth.tk,supported]);
  async function toggle(){
    setBusy(true);setMessage("");
    try {
      if(enabled){
        const reg=await registrationFor(auth.tid);
        const sub=await reg?.pushManager.getSubscription();
        if(sub)await save(auth,sub.endpoint,"disable");
        setEnabled(false);
        if(sub)await sub.unsubscribe();
      } else {
        if(await Notification.requestPermission()!=="granted")throw new Error("휴대폰 설정에서 알림을 허용해 주세요.");
        const sub=await subscribeOnPhone(auth.tid);
        setEnabled(await save(auth,sub.endpoint,"enable"));
      }
    } catch(e){setMessage(e.message?.includes("주세요")?e.message:"알림 설정을 확인해 주세요.");}
    finally {setBusy(false);}
  }
  return <div style={{padding:"8px 0",color:"#493567"}}>
    <button type="button" aria-pressed={enabled} disabled={busy||!supported} onClick={toggle}
      style={{minHeight:44,padding:"8px 14px",borderRadius:12,border:"1px solid #d9cde9",color:"#532f7c",background:"#f7f2fb",font:"inherit"}}>
      대화 알림 {enabled?"끄기":"켜기"}</button>{" "}
    <small role="status">{supported?message:"알림을 지원하는 휴대폰의 홈 화면에서 열어 주세요."}</small>
  </div>;
}
