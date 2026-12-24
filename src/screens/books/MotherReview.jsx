import {useEffect,useState} from "react";
import {getSelfAccessToken} from "../../core/bundle.jsx";
import {IS_STAFF_VIEW} from "../../core/auth.jsx";
import {WORKER_ORIGIN} from "../../core/config.jsx";
import {fetchTextWithTimeout} from "../../core/net.jsx";
import {NoListening} from "../../ui/MotherFeedback.jsx";
import {readState} from "./motherDrafts.mjs";
import {reviewPlan} from "./motherReview.mjs";

const muted={fontSize:13,color:"#526680",lineHeight:1.6};
const line={display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap",padding:"9px 0",borderBottom:"1px solid #e7edf5",fontSize:14};
const label=q=>q.round+"회 "+q.number+"번";

function Report({plan,first}){
  const {points,weak,repeat,questions}=plan;
  if(!points.length)return <p style={muted}>이 범위에 아직 제출한 기록이 없어요. 한 회만 풀어도 복습할 문제를 알려 드려요.</p>;
  const next=questions[0];
  return <>
    <div style={{background:next?"#eef4ff":"#e8f6ee",padding:15,borderRadius:14,marginTop:12,wordBreak:"keep-all"}}>
      <strong style={{display:"block",fontSize:19,color:next?"#164fb2":"#087451",marginBottom:5}}>
        {next?label(next)+"부터 다시 풀어 보세요":"다시 풀 문제가 없어요!"}
      </strong>
      <div style={muted}>{next?
        next.type+" · "+(next.times?next.times+"번 틀린 문제예요.":"최근에 어려웠던 문제예요."):
        "최근 회차에서 모두 맞혔어요."}</div>
      {questions.length>1&&<details>
        <summary style={{paddingTop:12,minHeight:44,cursor:"pointer",fontWeight:750,fontSize:14}}>복습 순서 모두 보기 · {questions.length}문제</summary>
        {questions.map(q=><div style={line} key={label(q)}><b>{label(q)}</b><span>{q.type}{q.times?" · "+q.times+"번 틀림":""}</span></div>)}
      </details>}
    </div>
    <h3>최근 {points.length}개 회차 점수 {first===18&&<NoListening small/>}</h3>
    <div style={muted}>제출 순서대로 최대 세 회차를 보여 드려요.{points.some(p=>p.scores.length>1)&&" 두 번 응시한 회차는 점수를 둘 다 보여 줘요."}
      {first===18&&" 듣기 37점은 만점으로 더했어요."}</div>
    <div aria-label="회차별 점수" role="list" style={{marginTop:12}}>
      {points.map((p,i)=>p.scores.map((v,k)=><div role="listitem" key={p.round+"-"+k} style={{display:"grid",gridTemplateColumns:"46px 1fr auto",
        alignItems:"center",gap:8,marginTop:k?4:10,fontSize:14}}>
        {k?<small style={{fontSize:12.5}}>2번째</small>:<b>{p.round}회</b>}<div style={{background:"#edf1f7",borderRadius:6,height:k?9:12,overflow:"hidden"}}>
          <div style={{width:v.percent+"%",height:"100%",borderRadius:6,background:i===points.length-1?"#2466d9":"#86adef"}}/>
        </div><span><b>{v.score}</b> / {v.total}점</span>
      </div>))}
    </div>
    {weak.length>0&&<>
      <h3>더 연습할 유형</h3>
      <div style={muted}>첫 번째 응시에서 틀린 비율이 높은 순서로 최대 세 가지예요.</div>
      {weak.map(t=><div key={t.type} style={line}>
        <b>{t.type}</b><span>{t.total}문제 중 <b style={{color:"#b03a2e"}}>{t.miss}개 틀림</b></span>
      </div>)}
    </>}
    <h3>두 번 이상 틀린 문제</h3>
    {!repeat.length?<div style={muted}>같은 회차에서 반복해서 틀린 문제가 없어요.</div>:
      repeat.map(q=><div key={label(q)} style={line}>
        <b>{label(q)}</b><span>{q.times}번 틀림{q.solved&&<b style={{color:"#087451"}}> · 최근 정답</b>}</span>
      </div>)}
  </>;
}

const Failed=({text,again})=><><p role="alert">{text}</p><button className="ms-link" onClick={again}>다시 불러오기</button></>;
const Waiting=()=><p role="status" style={muted}>내 복습 기록을 확인하고 있어요…</p>;

// 홈의 「마더텅 오답」처럼 답안지를 열지 않은 곳에서 쓴다. 낸 답안을 한 번 읽어 온다.
export function ReviewBody({studentId,bookId,code,first,last,rounds}){
  const [state,set]=useState({});
  const [retry,refresh]=useState(0);
  useEffect(()=>{
    let active=true;
    async function load(){
      const t=getSelfAccessToken();
      if(!t||!studentId||IS_STAFF_VIEW)throw new Error();
      const {resp,text}=await fetchTextWithTimeout(WORKER_ORIGIN+"/mother/state",{
        method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({studentId,t,bookId,code})
      },12000,"내 복습 기록");
      if(!active)return;
      if(!resp.ok){
        set({error:resp.status===403?"본인 계정과 교재 배정을 확인해 주세요.":resp.status===409?
          "교재가 변경됐어요. 내 교재를 다시 열어 주세요.":"복습 기록을 불러오지 못했어요."});
        return;
      }
      const data=readState(JSON.parse(text),{rounds,count:last});
      if(!data)throw new Error();
      set({attempts:data.attempts});
    }
    load().catch(()=>{if(active)set({error:"복습 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요."});});
    return ()=>{active=false;};
  },[studentId,bookId,code,last,rounds,retry]);
  if(state.error)return <Failed text={state.error} again={()=>{set({});refresh(n=>n+1);}}/>;
  const plan=state.attempts&&reviewPlan(state.attempts,code,first,last);
  return plan?<Report {...{plan,first}}/>:<Waiting/>;
}

export function MotherReview({store,book,first}){
  const [open,toggle]=useState(false);
  if(IS_STAFF_VIEW)return null;
  const {code,count:last}=book.omr,{phase,attempts}=store.box;
  return <section style={{margin:"14px 0",textAlign:"left"}}>
    <button aria-expanded={open} style={{width:"100%",color:"#1754b9",fontSize:15,padding:"10px 4px",background:"#f4f8ff"}}
      onClick={()=>toggle(!open)}>{open?"내 복습 접기":"내 점수와 복습할 문제"} · {first}~{last}번 {open?"⌃":"⌄"}</button>
    {open&&(phase==="wait"?<Waiting/>:phase==="ready"?<Report plan={reviewPlan(attempts,code,first,last)} first={first}/>:
      <Failed text="복습 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요." again={()=>store.load(true)}/>)}
  </section>;
}
