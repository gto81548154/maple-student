import React,{useCallback} from "react";
import Thread from "./Thread.jsx";
import {studentChat} from "./studentApi.jsx";

export default function ChatRoom({id,token,onBack,onChange}) {
  const request=useCallback((action,data)=>studentChat(id,token,action,data),[id,token]);
  if (!token) return <p>학생 링크로 다시 열어 주세요. <button onClick={onBack}>뒤로</button></p>;
  return <Thread key={id} side="s" title="마플영어 학원" subtitle="원장님 · 선생님" {...{request,onBack,onChange}}/>;
}
