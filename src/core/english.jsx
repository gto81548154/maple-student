import {useEffect, useSyncExternalStore} from "react";
import {joinDictionaries} from "../domain/english.mjs";

// 공용 표제어 파일만 보관한다. 학생 검색어와 교재, 개인 단어장은 전송하거나 섞지 않는다.
// [251차수] 마플 사전을 먼저, 옛 영한사전은 거기 없는 낱말을 찾을 때만 쓴다. 파일을 바꿀 때는 이름의 번호도 바꾼다(폰에 저장한 옛 파일 대신 새로 받게).
const maplePath="/maple-dict-251.json", oldPath="/en-ko-231.json";
const listeners=new Set();
const subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn);};
let state={status:"idle",data:null};
const files={maple:null,old:null};
const read=()=>state;
function update(next){
  state={...state,...next};
  listeners.forEach(fn=>fn());
}

async function load(cache,path){
  try {
    const saved=await cache?.match(path);
    if(saved)return await saved.json();
  } catch { /* 저장본을 못 읽으면 새로 받는다. */ }
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),18000);
  try {
    const response=await fetch(path,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer"});
    if(!response.ok)throw new Error("사전 연결 실패");
    const copy=cache && response.clone();
    const data=await response.json();
    joinDictionaries(data,null);
    if(copy)cache.put(path,copy).catch(()=>{});
    return data;
  } finally { clearTimeout(timer); }
}

export async function loadEnglish() {
  if(["loading","ready"].includes(state.status))return;
  update({status:"loading"});
  let cache;
  try { cache=await window.caches?.open("maple-english"); } catch { /* 비공개 창 등에서는 메모리로만 사용한다. */ }
  const get=async (name,path)=>{ if(!files[name])try { files[name]=await load(cache,path); } catch { /* 아래에서 확인한다. */ } };
  const old=get("old",oldPath);
  await get("maple",maplePath);
  // 마플 사전이 먼저다. 옛 사전이 먼저 도착해도 기다렸다가, 마플 사전을 못 받았을 때만 혼자 쓴다.
  if(files.maple&&!files.old)update({data:joinDictionaries(files.maple,null)});
  await old;
  // 하나라도 못 받으면 "error"로 남겨 [다시 시도]가 그 파일만 다시 받게 한다. 받은 쪽으로는 계속 찾는다.
  update({status:files.maple&&files.old?"ready":"error",data:joinDictionaries(files.maple,files.old)});
  if(files.maple)try {
    for(const req of await cache?.keys()||[])if(/\/maple-dict-/.test(req.url)&&!req.url.endsWith(maplePath))await cache.delete(req);
  } catch { /* 옛 저장본은 다음에 지운다. */ }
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
