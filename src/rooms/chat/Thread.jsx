import React, {useEffect, useRef, useState} from "react";
import {dayLabel, timeLabel, limitDraft, mergeMessages} from "./logic.mjs";
import "./chat.css";

export default function Thread({side, title, subtitle, onBack, request, onChange}) {
  const [messages,setMessages] = useState([]);
  const [peerRead,setPeerRead] = useState("");
  const [status,setStatus] = useState("loading");
  const [draft,setDraft] = useState("");
  const [sending,setSending] = useState(false);
  const [failed,setFailed] = useState(false);
  const cursor = useRef("");
  const refresh = useRef(null);
  const change = useRef(onChange);
  change.current = onChange;
  const attempt = useRef(null);
  const locked = useRef(false);
  const log = useRef(null);
  const follow = useRef(true);
  useEffect(() => {
    let active = true, busy = false, again = false, opened = false;
    async function load() {
      if (!active || document.hidden) return;
      if (busy) { again = true; return; }
      busy = true;
      try {
        const data = await request("list",{since:cursor.current});
        if (!active || document.hidden) return;
        setMessages(old => mergeMessages(old,data.msgs));
        setPeerRead(side === "s" ? data.readT : data.readS);
        cursor.current = data.msgs.at(-1)?.at || cursor.current;
        if (!opened || (data.unread && cursor.current)) {
          const result = await request("read",{through:cursor.current});
          opened = true;
          if (active) change.current?.({unread:result.unread,through:cursor.current});
        } else if (active) change.current?.({unread:0,through:cursor.current});
        if (active) setStatus("ready");
      } catch { if (active) setStatus("error"); }
      finally {
        busy = false;
        if (again) { again = false; void load(); }
      }
    }
    let timer;
    function visible() {
      clearInterval(timer);
      if (!document.hidden) { void load(); timer = setInterval(load,10000); }
    }
    refresh.current = load;
    visible();
    document.addEventListener("visibilitychange",visible);
    return () => {active=false; clearInterval(timer); document.removeEventListener("visibilitychange",visible); refresh.current=null;};
  },[request,side]);
  useEffect(() => {
    if (follow.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  },[messages]);
  async function send() {
    const text = draft.trim();
    if (!text || locked.current) return;
    locked.current = true;
    setSending(true);
    if (attempt.current?.text !== text) attempt.current = {text,clientId:crypto.randomUUID()};
    try {
      const result = await request("send",attempt.current);
      if (!refresh.current) return;
      follow.current = true;
      setMessages(old => mergeMessages(old,[result.msg]));
      change.current?.({msg:result.msg});
      setDraft(""); setFailed(false); attempt.current=null;
      void refresh.current();
    } catch { setFailed(true); }
    finally { locked.current=false; setSending(false); }
  }
  return <section className={'maple-chat '+(side === "t" ? "staff" : "student")} aria-label="대화창">
    <header>{onBack && <button type="button" aria-label="뒤로" onClick={onBack}>‹</button>}
      <strong>{title}</strong><small>{subtitle}</small></header>
    <div className="chat-log" ref={log} role="log" onScroll={e => {const el=e.currentTarget; follow.current=el.scrollHeight-el.clientHeight-el.scrollTop<65;}}>
      {status === "loading" && <p>대화를 불러오는 중이에요.</p>}
      {status === "error" && <p role="alert">대화를 확인하지 못했어요. <button onClick={() => refresh.current?.()}>다시 확인</button></p>}
      {status === "ready" && !messages.length && <p>첫 메시지를 보내 보세요.</p>}
      {messages.map((m,i) => {
        const mine=m.from===side, date=new Date(m.at);
        const label=dayLabel.format(date);
        return <React.Fragment key={m.id}>
          {(!i || label!==dayLabel.format(new Date(messages[i-1].at))) && <div className="chat-date">{label}</div>}
          <div className={'chat-line'+(mine?' mine':'')}>
            {side==="s" && !mine && <small>{m.by}</small>}
            <div className="chat-bubble">{m.text}</div>
            <small>{mine && side==="t" && m.by+" · "}{mine && peerRead>=m.at && "읽음 · "}{timeLabel.format(date)}</small>
          </div></React.Fragment>;
      })}
    </div>
    <form onSubmit={e=>{e.preventDefault(); void send();}}>
      {failed && <span role="alert">못 보냈어요</span>}
      <textarea rows={1} aria-label="메시지 쓰기" placeholder={side==="s"?"메시지 쓰기 (500자까지)":"메시지 쓰기 · 엔터로 보내기"} value={draft} disabled={sending}
        onChange={e=>{setDraft(limitDraft(e.target.value)); setFailed(false);}}
        onKeyDown={e=>{if(side==="t" && e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode!==229){e.preventDefault(); void send();}}}/>
      <button disabled={!draft.trim() || sending}>{sending?"보내는 중":failed?"다시 보내기":"보내기"}</button>
    </form>
  </section>;
}
