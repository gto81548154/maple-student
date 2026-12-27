import {useEffect,useRef,useState} from "react";
import {getSelfAccessToken} from "../../core/bundle.jsx";
import {IS_STAFF_VIEW} from "../../core/auth.jsx";
import {WORKER_ORIGIN} from "../../core/config.jsx";
import {fetchWithTimeout} from "../../core/net.jsx";
import {useWordVoice} from "../../ui/useWordVoice.jsx";
import {groupHitsByMean} from "../../domain/wordSearch.jsx";
import {withoutPos} from "../../domain/english.mjs";
import "./savedWords.css";

const keyOf=w=>String(w||"").normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
const match=w=>keyOf(w).replace(/[’‘]/g,"'").replace(/[‐–—]/g,"-");

// 공용 기기에 개인 단어를 남기지 않는다. 계정이 바뀌거나 홈을 떠나면 메모리도 폐기한다.
export function useSavedWords(studentId){
  const enabled=!!studentId&&!IS_STAFF_VIEW&&!!getSelfAccessToken();
  const [words,setWords]=useState(null),[open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const flight=useRef(null);
  useEffect(()=>()=>{flight.current=null;},[]);
  async function request(action="list",entry){
    if(!enabled||flight.current)return;
    const token={},w=entry?.w;
    flight.current=token;
    setError("");setBusy(true);
    try{
      const means=action==="save"?groupHitsByMean(entry.hits.filter(h=>!h.below)).map(g=>withoutPos(g.mean)).filter(Boolean).slice(0,8):undefined;
      if(action==="save"&&!means.length)throw Error("뜻이 있는 단어만 저장할 수 있어요.");
      const res=await fetchWithTimeout(WORKER_ORIGIN+"/student-words",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({studentId,t:getSelfAccessToken(),action,w,means})
      },12000);
      const data=await res.json().catch(()=>null);
      if(flight.current!==token)return;
      if(!res.ok||!data?.success)throw Error(data?.error||"단어장 연결을 확인해 주세요.");
      if(action==="list")setWords(data.words);
      else setWords(prev=>{
        const rest=(prev||[]).filter(x=>keyOf(x.w)!==keyOf(w));
        return action==="save"?[data.word,...rest]:rest;
      });
    }catch(e){
      if(flight.current===token)setError(e.name==="Error"?e.message:"연결이 끊겼어요. 다시 눌러 주세요.");
    }finally{
      if(flight.current===token){flight.current=null;setBusy(false);}
    }
  }
  const ids=new Set((words||[]).map(x=>keyOf(x.w)));
  const has=w=>ids.has(keyOf(w));
  return {enabled,words,busy,open,error,has,
    load:()=>{if(!words)request();},refresh:()=>request(),
    toggle:entry=>request(has(entry.w)?"remove":"save",entry),
    show:()=>{setOpen(true);request();},close:()=>setOpen(false)};
}

export function SaveStar({box,entry}){
  if(!box.enabled)return null;
  const on=box.has(entry.w);
  return <button type="button" className="sw-star" aria-pressed={on}
    aria-label={entry.w+(on?" 저장 해제":" 저장")} disabled={box.busy||!box.words}
    onClick={()=>box.toggle(entry)}><span aria-hidden="true">{on?"★":"☆"}</span></button>;
}
export function SaveNotice({box}){
  return box.error?<div role="alert" className="sw-notice">{box.error}
    <button type="button" onClick={box.refresh}>목록 새로고침</button></div>:null;
}
function shuffled(words){
  const order=words.slice();
  for(let i=order.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  return order;
}

export function SavedWords({box}){
  const {speak,stopVoice,speechNote}=useWordVoice();
  const [quiz,setQuiz]=useState(null),[value,type]=useState(""),[feedback,judge]=useState(null);
  const panel=useRef(null),input=useRef(null);
  const {words,busy}=box;
  const current=quiz?.order[quiz.i];
  const move=q=>{
    stopVoice();setQuiz(q);type("");judge(null);
    panel.current?.scrollIntoView({block:"start"});
  };
  const start=rows=>move({order:shuffled(rows),i:0,wrong:[]});
  const close=()=>{stopVoice();box.close();};
  function submit(e){
    e.preventDefault();
    if(feedback!==null){
      move({...quiz,i:quiz.i+1,wrong:feedback?quiz.wrong:[...quiz.wrong,current]});
      return;
    }
    if(!value.trim()){input.current?.focus();return;}
    judge(match(value)===match(current.w));
  }
  return <section className="sw-panel" data-update-hold="" ref={panel} aria-label="내 단어장">
    <div className="sw-head">
      <button className="sw-back" type="button" onClick={quiz?()=>move(null):close}>‹ {quiz?"내 단어장":"단어 검색"}</button>
      {quiz?<b>단어 TEST</b>:<b>검색에서 저장한 단어 {words?.length??0}개</b>}
    </div>
    {!quiz?<><SaveNotice box={box}/>
      {busy&&!words?<p role="status">저장한 단어를 불러오고 있어요.</p>:words?.length?
        <>
          <button type="button" className="sw-go" disabled={busy} onClick={()=>start(words)}>저장한 단어 TEST · {words.length}개</button>
          <div className="sw-words">{words.map(item=>
            <div className="sw-entry" key={keyOf(item.w)}>
              <div><button type="button" className="sw-voice" aria-label={item.w+" 발음 듣기"} onClick={()=>speak(item.w)}>
                <b lang="en">{item.w}</b><small>발음 듣기</small>
              </button>
              <p>{item.means.join(" · ")}</p></div>
              <SaveStar box={box} entry={item}/>
            </div>)}</div>
        </>:!box.error&&<div className="sw-empty"><b>아직 저장한 단어가 없어요.</b><p>검색 결과에서 ☆을 눌러 모아 보세요.</p></div>}
    </>:current?
      <form onSubmit={submit} autoComplete="off">
        <div className="sw-question">
          <small>{quiz.i+1} / {quiz.order.length}</small>
          <h3>{current.means.join(" · ")}</h3>
        </div>
        <input key={quiz.i} ref={input} type="text" value={value} onChange={e=>type(e.target.value)} readOnly={feedback!==null}
          aria-label="영어 답" placeholder="영어로 써 보세요" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"/>
        {feedback!==null&&<div className="sw-feedback" role="status">
          <b style={{color:feedback?"#08754e":"#bf3932"}}>{feedback?"정답이에요":"다시 연습해 봐요"}</b>
          <button type="button" className="sw-voice" onClick={()=>speak(current.w)}>
            <b lang="en">{current.w}</b><small>발음 듣기</small>
          </button>
        </div>}
        <button type="submit" className="sw-go" disabled={feedback===null&&!value.trim()}>
          {feedback===null?"정답 확인":quiz.i+1===quiz.order.length?"결과 보기":"다음 단어"}
        </button>
        {feedback===null&&<button className="sw-skip" type="button" onClick={()=>judge(false)}>모르겠어요</button>}
      </form>:
      <div className="sw-result">
        <h3>{quiz.order.length}개 중 {quiz.order.length-quiz.wrong.length}개 정답</h3>
        {quiz.wrong.length>0?<><button type="button" className="sw-go" onClick={()=>start(quiz.wrong)}>틀린 단어만 다시 풀기 · {quiz.wrong.length}개</button>
          {quiz.wrong.map(item=><p key={item.w}><b>{item.w}</b> {item.means.join(" · ")}</p>)}</>:
          <button type="button" className="sw-go" onClick={()=>move(null)}>내 단어장으로</button>}
      </div>}
    {speechNote&&<div role="status">{speechNote}</div>}
  </section>;
}
