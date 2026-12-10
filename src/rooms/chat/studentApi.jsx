import {WORKER_ORIGIN} from "../../core/config.jsx";

export async function studentChat(id,t,action,body={}) {
  const r=await fetch(WORKER_ORIGIN+"/chat/"+action,{
    method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
    body:JSON.stringify({...body,id,t}),signal:AbortSignal.timeout(12000)
  });
  if (!r.ok) throw new Error("대화를 확인하지 못했어요.");
  return r.json();
}
