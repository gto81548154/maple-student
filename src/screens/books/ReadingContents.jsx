import {lazy,Suspense,useEffect,useState} from "react";
import {request} from "../notebook/journal.mjs";

export const Notebook=lazy(()=>import("../notebook/Notebook.jsx"));
const number=n=>String(n).padStart(2,"0");
const examDate=exam=>{
  const [year,month,grade]=exam.split("-");
  return year+"년 "+(grade==="g3"&&month==="11"?"수능":Number(month)+"월");
};
// 41번과 42번은 한 지문이라 자료도 하나다.
export const examQuestion=num=>(num===41?"41~42":num)+"번";
export const examLesson=(shelf,{round,exam},num,kind)=>({
  id:[shelf,round,num,kind].join("-"),fromShelf:true,
  title:round+"회 "+examQuestion(num)+" "+(kind==="note"?"본문노트":"TEST")+" · "+examDate(exam)
});

export function ReadingContents({book,auth,onBooks,selectedRound}){
  const shelf="shelf-"+(book.exam?book.omr.code:book.notebookShelf);
  const [rows,setRows]=useState([]),[error,setError]=useState(""),[attempt,retry]=useState(0);
  const [opened,open]=useState(null);
  useEffect(()=>{
    const ctrl=new AbortController();
    setError("");
    request(auth,shelf,"contents",null,ctrl.signal).then(result=>{
      if(!result.rows?.length)throw Error("목차를 찾을 수 없어요.");
      if(!ctrl.signal.aborted)setRows(result.rows);
    }).catch(err=>{if(!ctrl.signal.aborted)setError(err.status?err.message:"목차를 불러오지 못했어요.");});
    return ()=>ctrl.abort();
  },[shelf,auth.student,auth.token,attempt]);
  if(error)return <p role="alert">{error} <button onClick={()=>retry(n=>n+1)}>다시 시도</button></p>;
  if(!rows.length)return <p role="status">목차를 불러오고 있어요…</p>;
  return <div className="ms-toc">
    {book.textbook?<TextbookRows {...{rows,shelf,open,book}}/>:book.exam?<ExamRows {...{rows,shelf,open,selectedRound}}/>:<ReadingRows {...{rows,shelf,open}}/>}
    {opened&&<Suspense fallback={<p role="status">본문노트를 열고 있어요…</p>}>
      <Notebook onBooks={onBooks} assignment={opened} auth={auth} close={()=>open(null)}/>
    </Suspense>}
  </div>;
}

function TextbookRows({rows,shelf,open,book}){
  const title=book.name.replace(/-/g," ");
  return <>
    <div className="ms-line"><h3>본문노트 · TEST</h3><small>총 {rows.length}과</small></div>
    {[1,2].map(term=>{
      const units=rows.filter(r=>r.term===term);
      if(!units.length)return null;
      return <section key={term} className="ms-text-term" aria-label={term+"학기"}>
        <h4>{term}학기</h4>
        <div className="ms-exam-list">{units.map(({num})=>
          <div className="ms-kinds" key={num}>
            <b>{num}과</b>
            {["note","test"].map(kind=>{
              const label=kind==="note"?"본문노트":"TEST";
              return <button type="button" key={kind} className={kind==="note"?"ms-main":""}
                aria-label={num+"과 "+label}
                onClick={()=>open({id:shelf+"-"+num+"-"+kind,fromShelf:true,textbook:true,
                  title:title+" · "+num+"과 "+label})}>{label}</button>;
            })}
          </div>)}
        </div>
      </section>;
    })}
  </>;
}

function ExamRows({rows,shelf,open,selectedRound}){
  const [round,choose]=useState(selectedRound??null);
  const paper=rows.find(row=>row.round===round);
  const select=n=>{choose(n);window.scrollTo(0,0);};
  if(!paper&&selectedRound)return <p role="status">{round}회 본문노트가 아직 준비되지 않았어요.</p>;
  if(!paper)return <>
    <div className="ms-line"><h3>본문노트 + TEST</h3><small>회차 선택</small></div>
    <div className="ms-exams">
      {rows.map(row=><button type="button" key={row.round} onClick={()=>select(row.round)}>
        {row.round}회<small>{examDate(row.exam)}</small>
      </button>)}
    </div>
    <p className="ms-exam-info">본문노트가 있는 회차만 표시됩니다.</p>
  </>;
  const heading=round+"회 · "+examDate(paper.exam);
  return <>
    <div className="ms-line">
      <h3>{heading}</h3>
      {!selectedRound&&<button type="button" className="ms-link" onClick={()=>select(null)}>회차 변경</button>}
    </div>
    <div className="ms-exam-list">
      {paper.numbers.map(num=>{
        const question=examQuestion(num);
        return <div className="ms-kinds" key={num}>
          <b>{question}</b>
          {["note","test"].map(kind=>{
            const label=kind==="note"?"본문노트":"TEST";
            return <button key={kind} type="button" className={kind==="note"?"ms-main":""}
              aria-label={question+" "+label} onClick={()=>open(examLesson(shelf,paper,num,kind))}>{label}</button>;
          })}
        </div>;
      })}
    </div>
  </>;
}

function ReadingRows({rows,shelf,open}){
  const [group,show]=useState(0),[selected,choose]=useState(null);
  return <>
    <div className="ms-line"><h3>지문 목차</h3><small>총 {rows.length}개</small></div>
    <div className="ms-ranges" role="group" aria-label="지문 번호 범위">
      {rows.map((row,i)=>i%6===0&&<button key={i} aria-pressed={group===i} onClick={()=>{show(i);choose(null);}}>
        {number(row.num)}–{number(rows[Math.min(i+5,rows.length-1)].num)}</button>)}
    </div>
    {rows.slice(group,group+6).map(({num,title})=>{
      const expanded=selected===num;
      return <div className="ms-passage" key={num}>
        <button className="ms-title" aria-expanded={expanded} onClick={()=>choose(expanded?null:num)}>
          <b>{number(num)}</b><span lang="en">{title}</span>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path d="M4 7l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
        </button>
        {expanded&&<div className="ms-kinds">{["note","test"].map(kind=>{
          const label=kind==="note"?"본문노트":"본문노트 TEST";
          return <button className={kind==="note"?"ms-main":""} key={kind}
            onClick={()=>open({id:shelf+"-"+num+"-"+kind,title:number(num)+"번 · "+title+" · "+label,fromShelf:true})}>{label}</button>;
        })}</div>}
      </div>;
    })}
  </>;
}

// 천일문 고등 GRAMMAR 6~7쪽의 장별 시작 단원과 쪽수
const grammar=[
  ["문장의 기본 구조",1,18],["동사의 시제",8,32],["동사의 태",13,44],["조동사",19,56],
  ["가정법",25,70],["부정사",32,84],["동명사",40,98],["분사와 분사구문",45,110],
  ["준동사",53,124],["접속사",59,136],["관계사",71,154],["비교",80,170],["품사",86,182],["특수구문",96,200],
];
// 천일문 기본 10~11쪽
const syntax=[
  ["동사와 문장의 기본 구조",1,24],["주어의 이해",8,36],["목적어의 이해",15,46],["보어의 이해",21,60],
  ["동사의 시제",27,72],["동사에 의미를 더하는 조동사",32,82],["동사의 태",38,94],["가정법",44,104],
  ["수식어구 · to부정사, 분사",51,116],["분사구문",57,128],["등위절과 병렬구조",60,138],["관계사절",64,150],
  ["부사절",73,164],["전명구를 동반하는 동사구문",81,178],["비교구문",87,188],["특수구문",94,200],
];
export function ChapterContents({area}){
  const chapters=area==="syntax"?syntax:grammar;
  return <div className="ms-toc"><div className="ms-line"><h3>교재 목차</h3><small>총 {chapters.length}장</small></div>
    {chapters.map(([title,start,page],i)=><div key={title} className="ms-passage ms-chapter">
      <b>{number(i+1)}</b><div>{title}<small>UNIT {number(start)}–{number((chapters[i+1]?.[1]??102)-1)}</small></div><small>{page}쪽</small>
    </div>)}
  </div>;
}
