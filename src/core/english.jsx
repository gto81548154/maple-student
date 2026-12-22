import {useEffect, useSyncExternalStore} from "react";
import {parseEnglish} from "../domain/english.mjs";

// 공용 표제어 파일만 보관한다. 학생 검색어와 교재, 개인 단어장은 전송하거나 섞지 않는다.
const path="/en-ko-231.json";
const listeners=new Set();
const subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn);};
let state={status:"idle",data:null};
const read=()=>state;
function update(next){
  state=next;
  listeners.forEach(fn=>fn());
}

export async function loadEnglish() {
  if(["loading","ready"].includes(state.status))return;
  update({status:"loading",data:null});
  let cache;
  try {
    cache=await window.caches?.open("maple-english");
    const saved=await cache?.match(path);
    if(saved){
      update({status:"ready",data:parseEnglish(await saved.json())});
      return;
    }
  } catch { /* 비공개 창 등에서는 메모리로만 사용한다. */ }
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),18000);
  try {
    const response=await fetch(path,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer"});
    if(!response.ok)throw new Error("사전 연결 실패");
    const copy=cache && response.clone();
    const data=parseEnglish(await response.json());
    update({status:"ready",data});
    if(copy)cache.put(path,copy).catch(()=>{});
  } catch {
    update({status:"error",data:null});
  } finally { clearTimeout(timer); }
}

export function useEnglish(){
  const store=useSyncExternalStore(subscribe,read);
  useEffect(()=>{loadEnglish();},[]);
  return store;
}
export function DictionaryCredit(){
  return <small style={{display:"block",margin:"4px 0",fontSize:12}}>
    <a target="_blank" rel="noopener noreferrer" href="/dictionary-sources.txt" style={{color:"#57677a"}}>사전 출처 · 위키낱말사전 등 (CC BY-SA 4.0)</a>
  </small>;
}
