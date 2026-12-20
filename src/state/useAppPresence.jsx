import { useEffect, useState } from "react";
import { WORKER_ORIGIN, STUDENT_APP_BUILD } from "../core/config.jsx";
import { APP_BUILD_ID } from "../core/buildId.jsx";
import { diagnosticInfo, signalReport } from "./appDiagnostics.mjs";
import { watchPresence } from "./appPresence.mjs";

const edition=Number(STUDENT_APP_BUILD.match(/학생앱 (\d+)차수/)?.[1]);

export function useAppPresence(id,t,shared,checkUpdateRef) {
  const [report,setReport]=useState(null);
  useEffect(()=>{
    const blocked=!id||!t?"link":!edition||!APP_BUILD_ID||!WORKER_ORIGIN?"config":!window.crypto?.getRandomValues?"browser":"waiting";
    setReport(signalReport(null,blocked));
    if(blocked!=="waiting")return;
    let interrupted=false, last=0, active=true;
    const note=(seq,code)=>{
      if(!active||seq<=last)return;
      last=seq;
      interrupted=code!==200;
      const at=Date.now();
      setReport(prev=>signalReport(prev,code,at));
    };
    const stop=watchPresence({
      win:window,doc:document,build:APP_BUILD_ID,
      async send(signal) {
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),12000);
        try {
          const r=await fetch(WORKER_ORIGIN+"/student/presence",{
            method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
            credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",
            keepalive:!signal.visible,signal:controller.signal,
            body:JSON.stringify({id,t,...signal,build:APP_BUILD_ID,edition,diag:diagnosticInfo(window,shared,interrupted)})
          });
          if(!r.ok){
            note(signal.seq,r.status);
            if(r.status>=500||r.status===408||r.status===429)throw Error("retry");
            return;
          }
          const data=await r.json().catch(()=>null);
          if(data?.success!==true){note(signal.seq,"format");throw Error("response");}
          note(signal.seq,200);
          if(!shared&&signal.visible)return data.target;
        } catch(e) {
          note(signal.seq,controller.signal.aborted?"timeout":"network");
          throw e;
        } finally {clearTimeout(timer);}
      },
      onUpdate:target=>checkUpdateRef.current?.(target)
    });
    return ()=>{active=false;stop();};
  },[id,t,shared,checkUpdateRef]);
  return report;
}
