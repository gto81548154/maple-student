import React,{useEffect,useRef,useState} from "react";
import {studentChat} from "./studentApi.jsx";

export function useChatBadge(id,t,lastLoadedAt) {
  const [count,setCount]=useState(0);
  const revision=useRef(0);
  useEffect(()=>{
    let active=true;
    const version=revision.current;
    if(id && t && lastLoadedAt && !document.hidden) {
      studentChat(id,t,"list",{since:"9999"}).then(r=>{
        if(active && version===revision.current) setCount(r.unread);
      }).catch(()=>{});
    }
    return ()=>{active=false;};
  },[id,t,lastLoadedAt]);
  return [count,event=>{
    if(typeof event.unread==="number"){revision.current++;setCount(event.unread);}
  }];
}
export function ChatEntry({count,onClick,compact=false}) {
  return <button type="button" onClick={onClick} aria-label={`학원과 대화, 안 읽은 글 ${count}개`}
    style={{display:"inline-flex",gap:6,alignItems:"center",position:"relative",width:compact?42:"100%",minHeight:44,
      justifyContent:compact?"center":"flex-start",padding:compact?4:"10px 14px",border:"1px solid #dce1e6",borderRadius:14,background:"white",color:"#283330",font:"inherit",fontWeight:700,cursor:"pointer"}}>
    {compact ? <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 14a4 4 0 0 1-4 4h-6l-6 3v-5a4 4 0 0 1-1-3V8a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v5zM8 9h8m-8 4h5"/>
    </svg> : <span aria-hidden="true">💬</span>}{!compact && "학원과 대화"}
    {count>0 && <span style={{...(compact?{position:"absolute",top:-5,right:-4}:{marginLeft:"auto"}),borderRadius:20,padding:"1px 6px",color:"white",background:"#7136c9",fontSize:12}}>{count}</span>}
  </button>;
}
