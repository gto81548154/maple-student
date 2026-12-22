import {useEffect,useRef,useState} from "react";
import {WORKER_ORIGIN} from "../../core/config.jsx";
import {folderKey} from "../../domain/personalWords.mjs";
import "./folders.css";

async function send(auth,action,data,signal){
  const res=await fetch(WORKER_ORIGIN+"/student-words",{
    method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",redirect:"error",signal,
    body:JSON.stringify({studentId:auth.student,t:auth.token,action,...data}),
  });
  const result=await res.json();
  if(!res.ok||!result.success||!result.folders)throw Error(result.error||"목록을 확인하지 못했어요.");
  return result.folders;
}

export function FolderFilter({folders,selected,pick}){
  if(!folders?.names?.length)return null;
  return <div className="wf-filter" role="group" aria-label="내 단어 목록 선택">
    <button type="button" aria-pressed={!selected} onClick={()=>pick("")}>모든 목록</button>
    {folders.names.map(f=><button key={f.id} type="button" aria-pressed={selected===f.id} onClick={()=>pick(f.id)}>
      {f.name}
    </button>)}
  </div>;
}

export function WordFolders({auth,w,close,saved}){
  const dialog=useRef(null);
  const [folders,load]=useState(null),[ids,select]=useState([]),[name,type]=useState("");
  const [busy,lock]=useState(false),[error,warn]=useState(""),[creating,create]=useState(false);
  const key=folderKey(w);
  useEffect(()=>{
    const el=dialog.current,c=new AbortController();
    el.showModal();
    send(auth,"folders",{},c.signal).then(data=>{
      if(!c.signal.aborted){load(data);select(data.items[key]||[]);}
    }).catch(()=>{if(!c.signal.aborted)warn("목록을 읽지 못했어요. 닫고 다시 시도해 주세요.");});
    return ()=>{c.abort();el.close();};
  },[auth.student,auth.token,key]);
  async function submit(e){
    e.preventDefault();
    if(!folders||busy||(creating&&!name.trim()))return;
    lock(true);warn("");
    try{
      const result=await send(auth,"fileWord",{w,ids,before:folders.items[key]||[],name:name.trim()},AbortSignal.timeout(12000));
      if(dialog.current)saved(result);
    }catch(err){
      lock(false);warn(err.name==="Error"?err.message:"연결을 확인하고 다시 시도해 주세요.");
    }
  }
  return <dialog className="wf-sheet" ref={dialog} aria-label="단어 목록에 담기"
    onCancel={e=>{e.stopPropagation();e.preventDefault();if(!busy)close();}}>
    <form onSubmit={submit}>
      <div className="wf-heading"><h2>내 단어에 담기</h2><button type="button" disabled={busy} onClick={close} aria-label="목록 닫기">×</button></div>
      <strong lang="en">{w}</strong>
      <p>단어 전체에 저장돼요. 여러 목록을 함께 고를 수 있어요.</p>
      {!folders&&!error&&<p role="status">목록을 불러오고 있어요…</p>}
      {folders&&<>
        <div className="wf-items">
          {folders.names.map(f=><label key={f.id}>
            <input type="checkbox" disabled={busy} checked={ids.includes(f.id)} onChange={e=>
              select(e.target.checked?[...ids,f.id]:ids.filter(id=>id!==f.id))}/>
            <span>{f.name}</span>
          </label>)}
        </div>
        {creating?<div className="wf-entry">
          <input type="text" aria-label="새 목록 이름" maxLength={36} autoFocus autoComplete="off" value={name}
            placeholder="예) 리딩그라피 5권" disabled={busy} onChange={e=>type(e.target.value)}/>
          <button type="button" disabled={busy} onClick={()=>{type("");create(false);}}>취소</button>
        </div>:<button type="button" className="wf-add" disabled={busy} onClick={()=>create(true)}>＋ 새 목록 만들기</button>}
      </>}
      {error&&<p role="alert">{error}</p>}
      <button className="wf-save" type="submit" disabled={!folders||busy||(creating&&!name.trim())}>{busy?"저장 중…":"완료"}</button>
    </form>
  </dialog>;
}
