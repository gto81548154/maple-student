import { useEffect } from "react";
import { WORKER_ORIGIN, STUDENT_APP_BUILD } from "../core/config.jsx";
import { APP_BUILD_ID } from "../core/buildId.jsx";
import { diagnosticInfo } from "./appDiagnostics.mjs";
import { watchPresence } from "./appPresence.mjs";

const edition=Number(STUDENT_APP_BUILD.match(/학생앱 (\d+)차수/)?.[1]);

export function useAppPresence(id,t,shared,checkUpdateRef) {
  useEffect(()=>{
    if (!id || !t || !edition || !APP_BUILD_ID || !WORKER_ORIGIN || !window.crypto?.getRandomValues) return;
    let interrupted=false, last=0;
    return watchPresence({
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
          if (r.status>=500 || r.status===408) throw new Error("presence temporarily unavailable");
          if(signal.seq>last) { last=signal.seq; interrupted=!r.ok; }
          if (!r.ok || shared || !signal.visible) return;
          const data=await r.json();
          if (data.success===true) return data.target;
        } catch(e) {
          if(signal.seq>last) { last=signal.seq; interrupted=true; }
          throw e;
        } finally {clearTimeout(timer);}
      },
      onUpdate:target=>checkUpdateRef.current?.(target)
    });
  },[id,t,shared,checkUpdateRef]);
}
