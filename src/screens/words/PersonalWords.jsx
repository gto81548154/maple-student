import { useEffect, useMemo, useRef, useState } from "react";
import { getSelfAccessToken } from "../../core/bundle.jsx";
import { IS_STAFF_VIEW } from "../../core/auth.jsx";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { useWordVoice } from "../../ui/useWordVoice.jsx";
import { demoWords, isTabletDemo } from "../../domain/studentDemo.mjs";
import { WordFolders,FolderFilter } from "./WordFolders.jsx";
import { inFolder,readStars, checkMeaning, filterWords, monthLabel, practiceSet, wordGroups } from "../../domain/personalWords.mjs";
import "./words.css";

export function PersonalWords({studentId,student,goTab,busyRef,refreshed}){
  const t=getSelfAccessToken(),allowed=!IS_STAFF_VIEW&&!!studentId&&!!t;
  const [folders,setFolders]=useState(null);
  const [events,setEvents]=useState(null),[error,setError]=useState(""),[retry,reload]=useState(0);
  const [demo,seesDemo]=useState(false);
  const canShow=isTabletDemo(student);
  useEffect(()=>{
    if(!allowed)return;
    const ctrl=new AbortController();
    let active=true;
    const timer=setTimeout(()=>ctrl.abort(),12000);
    async function read(){
      setError("");
      try{
        const response=await fetch(WORKER_ORIGIN+"/student-words",{
          method:"POST",headers:{"Content-Type":"application/json"},signal:ctrl.signal,cache:"no-store",
          body:JSON.stringify({studentId,t,action:"collection"}),
        });
        const data=await response.json();
        if(!response.ok||!data.success||!Array.isArray(data.notebookWords))throw Error();
        const stars=await readStars(data.stars||[],async book=>{
          const r=await fetch(WORKER_ORIGIN+"/voca/books/"+book+".json",{signal:ctrl.signal});
          if(!r.ok)throw Error();
          return r.json();
        });
        if(active){
          setFolders(data.folders);
          setEvents([...data.words.map(x=>({...x,source:"단어 검색"})),
            ...data.notebookWords.map(x=>({...x,source:"본문노트"})),...stars.words]);
          if(data.starsUnavailable||stars.missing)setError("단어 교재의 별표를 일부 불러오지 못했어요.");
        }
      }catch{
        if(active)setError("저장 목록을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.");
      }finally{clearTimeout(timer);}
    }
    read();
    return ()=>{active=false;clearTimeout(timer);ctrl.abort();};
  },[studentId,t,allowed,refreshed,retry]);
  const sample=demo&&canShow;
  const rows=sample?demoWords:events;
  const groups=useMemo(()=>wordGroups(rows||[]),[rows]);
  return <section className="pw" aria-label="개인 단어장">
    {!allowed?<div className="pw-card">본인 계정에서 저장한 단어를 볼 수 있어요.</div>:<>
      {error&&<div className="pw-card" role="alert">{error} <button onClick={()=>reload(r=>r+1)}>다시 시도</button></div>}
      {!rows&&!error&&<p role="status">단어를 불러오고 있어요…</p>}
      {rows&&<Collection key={String(sample)} groups={groups} busyRef={busyRef} goTab={goTab}
        auth={{student:String(studentId),token:t}} folders={sample?null:folders} setFolders={setFolders}
        sample={sample} toggle={canShow?()=>seesDemo(!sample):null}/>}
    </>}
  </section>;
}

function Collection({groups,busyRef,goTab,sample,toggle,auth,folders,setFolders}){
  const [folder,filter]=useState(""),[filing,file]=useState(null);
  const [month,select]=useState("all"),[query,search]=useState(""),[limit,more]=useState(40);
  const [count,choose]=useState(20),[quiz,run]=useState(null);
  const {speak,stopVoice,speechNote}=useWordVoice();
  const current=groups.find(g=>g.month===month)||groups[0];
  const visible=useMemo(()=>filterWords(current.words,query).filter(row=>inFolder(folders,folder,row.w)),[current,query,folders,folder]);
  const [omit,skip]=useState(new Set());
  const available=visible.filter(row=>row.means.length),selected=available.filter(row=>!omit.has(row.key));
  const size=count?Math.min(selected.length,count):selected.length;
  function reset(){more(40);skip(new Set());}
  function move(next){stopVoice();run(next);window.scrollTo(0,0);}
  if(quiz)return <WrittenTest rows={quiz} sample={sample} busyRef={busyRef} onClose={()=>move(null)}/>;
  return <>
    <div className="pw-line pw-head">
      <h2>{sample?"예시 단어장":"내 단어장"} <small>{groups[0].words.length}개</small></h2>
      {toggle&&<button className="pw-link" onClick={toggle}>{sample?"내 단어로":"예시 보기"}</button>}
    </div>
    {!sample&&groups.some(g=>g.month==="unknown")&&<p className="pw-example">저장한 날짜가 없는 예전 단어는 ‘날짜 미상’에서 볼 수 있어요.</p>}
    {sample&&<p className="pw-example">11월과 12월에 저장한 상황을 보여 주는 예시예요.</p>}
    {!groups[0].words.length?<div className="pw-card pw-empty">
      <h3>아직 저장한 단어가 없어요</h3>
      <p>홈 검색이나 단어 교재에서 ☆을 눌러 보세요.<br/>본문노트에서 담은 단어도 여기에 모여요.</p>
      <button className="pw-main" onClick={()=>goTab("home")}>홈에서 단어 찾기</button>
      <button onClick={()=>goTab("books")}>교재 열기</button>
    </div>:<>
      <div className="pw-months" data-compact={groups.length<=3} role="group" aria-label="저장한 달">
        {groups.map(g=><button key={g.month} aria-pressed={current.month===g.month}
          onClick={()=>{select(g.month);search("");reset();}}>{monthLabel(g.month)} <b>{g.words.length}</b></button>)}
      </div>
      <FolderFilter folders={folders} selected={folder} pick={id=>{reset();filter(id);search("");}}/>
      {filing&&<WordFolders w={filing} auth={auth} close={()=>file(null)} saved={data=>{setFolders(data);file(null);}}/>}
      <div className="pw-card pw-start">
        <div className="pw-line">
          <div><h3>서술형 TEST</h3><small>영어를 보고 한글 뜻 쓰기</small></div>
          <select value={count} aria-label="문제 수" onChange={e=>choose(Number(e.target.value))}>
            {[5,10,20,50,0].map(n=><option value={n} key={n}>{n?"최대 "+n+"개":"선택 전체"}</option>)}
          </select>
        </div>
        <button className="pw-main" disabled={!size} onClick={()=>move(practiceSet(selected,count))}>
          {size?`TEST 만들기 · ${size}문제`:"시험 볼 단어를 골라 주세요"}
        </button>
        <small>{selected.length>size?"선택한 단어에서 무작위로 골라요. ":""}연습 점수는 성적에 반영되지 않아요.</small>
      </div>
      <div className="pw-card pw-words">
        <input type="search" autoComplete="off" placeholder="영어 또는 한글 뜻 검색" aria-label="저장 단어 검색" value={query}
          onChange={e=>{search(e.target.value);reset();}}/>
        <div className="pw-line">
          <strong>{selected.length}개 선택</strong>
          {!!available.length&&<button className="pw-link" onClick={()=>skip(selected.length===available.length?
            new Set(available.map(x=>x.key)):new Set())}>{selected.length===available.length?"선택 해제":"전체 선택"}</button>}
        </div>
        {speechNote&&<p role="status">{speechNote}</p>}
        {!visible.length&&<p>맞는 단어가 없어요.</p>}
        {available.length<visible.length&&<p>뜻이 없는 단어는 시험에서 빠져요.</p>}
        {visible.slice(0,limit).map(row=><div className="pw-line pw-row" key={row.key}>
          <label><input type="checkbox" aria-label={row.w+" 선택"} disabled={!row.means.length}
            checked={!!row.means.length&&!omit.has(row.key)} onChange={e=>{
              const next=new Set(omit);
              if(e.target.checked)next.delete(row.key);else next.add(row.key);
              skip(next);
            }}/>
            <span><strong lang="en">{row.w}</strong> {row.forms.length>0&&<small>{row.forms.join(", ")}</small>}
              <span className="pw-mean">{row.means.join(" · ")||"뜻 확인 필요"}</span>
              <small>{row.date?row.date.replaceAll("-","."):"날짜 미상"} · {row.sources.join(" · ")}</small>
            </span>
          </label>
          <div className="pw-controls">
          {!sample&&<button className="pw-file" aria-label={row.w+" 목록에 담기"} onClick={()=>file(row.w)}>목록 담기</button>}
          <button className="pw-speak" aria-label={row.w+" 발음 듣기"} onClick={()=>speak(row.w)}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12"/>
            </svg>
          </button></div>
        </div>)}
        {visible.length>limit&&<button className="pw-wide" onClick={()=>more(limit+40)}>단어 더 보기</button>}
      </div>
    </>}
  </>;
}

function WrittenTest({rows,sample,busyRef,onClose}){
  const [order,change]=useState(rows),[answers,record]=useState([]),[value,type]=useState("");
  const [grade,judge]=useState(null);
  const input=useRef(null);
  const index=answers.length,current=order[index],wrong=answers.filter(item=>!item.ok);
  const running=!!current;
  useEffect(()=>{
    busyRef.current=running;
    return ()=>{busyRef.current=false;};
  },[running,busyRef]);
  useEffect(()=>{if(current)input.current?.focus({preventScroll:true});},[current]);
  function submit(e){
    e.preventDefault();
    if(grade===null){
      if(!value.trim()){input.current?.focus();return;}
      judge(checkMeaning(value,current.means));
    }else{
      record([...answers,{row:current,value,ok:grade}]);type("");judge(null);
    }
  }
  return <div data-update-hold="" className="pw-test">
    <div className="pw-line pw-head"><h2>{sample?"예시 ":""}서술형 TEST</h2>
      <button className="pw-link" onClick={()=>{if(!running||window.confirm("시험을 끝내고 단어장으로 갈까요? 풀던 답은 사라져요."))onClose();}}>단어장으로</button>
    </div>
    {current?<form className="pw-card" onSubmit={submit}>
      <div className="pw-line"><b>{index+1} / {order.length}</b><small>한글 뜻을 하나 쓰세요</small></div>
      <progress aria-label="시험 진행" value={index+1} max={order.length}/>
      <h3 lang="en">{current.w}</h3>
      <input ref={input} type="text" autoComplete="off" enterKeyHint="done" aria-label="한글 뜻" placeholder="한글 뜻 입력" maxLength={350}
        value={value} readOnly={grade!==null} onChange={e=>type(e.target.value)}
        onKeyDown={e=>{if(e.key==="Enter"&&e.nativeEvent.isComposing)e.preventDefault();}}/>
      {grade!==null&&<div className={grade?"pw-right":"pw-wrong"} role="status"><b>{grade?"정답이에요":"다시 외워 보세요"}</b>
        <div>{current.means.join(" · ")}</div></div>}
      <button className="pw-main" type="submit" disabled={grade===null&&!value.trim()}>
        {grade===null?"정답 확인":index+1===order.length?"결과 보기":"다음 단어"}
      </button>
      {grade===null&&<button type="button" className="pw-link" onClick={()=>{type("");judge(false);}}>모르겠어요</button>}
    </form>:<div className="pw-card">
      <h3>{order.length}문제 중 {order.length-wrong.length}개 정답</h3>
      {wrong.length>0&&<button className="pw-main" onClick={()=>{record([]);change(practiceSet(wrong.map(x=>x.row)));}}>오답 {wrong.length}개 다시 풀기</button>}
      <button className="pw-wide" onClick={onClose}>내 단어장으로</button>
      {wrong.map(({row,value})=><div className="pw-review" key={row.key}><strong>{row.w}</strong>
        <div>내 답 · {value||"모르겠어요"}</div><div>저장한 뜻 · {row.means.join(" · ")}</div></div>)}
    </div>}
  </div>;
}
