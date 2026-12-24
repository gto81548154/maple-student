import React from "react";
import {motherFeedback} from "../domain/motherFeedback.mjs";

export const violet = {color:"#5a30bf",background:"#ece5ff"};
export const NoListening = ({small}) => <span style={{...violet,borderRadius:8,fontWeight:800,whiteSpace:"nowrap",
  display:"inline-block",lineHeight:1.5,padding:small?"1px 7px":"4px 10px",fontSize:small?12:14}}>듣기 안 함</span>;
const light = {bg:"#f1f6fc",muted:"#50647c",line:"#e1e9f3",accent:"#1657bd",good:"#057253",bad:"#ba332d"};

// 두 앱은 동일한 제출 결과와 통계만 사용한다. 원장앱의 인쇄 기능은 이 표와 분리한다.
// [학생앱 242차수] again = 다른 응시에서도 틀린 번호, lesson(번호) = 그 번호로 바로 열 자료,
// bare = 점수는 위 칸에 따로 있으니 빼기. 원장앱에는 없는 칸이다.
export function MotherFeedback({attempt,palette:theme,again,lesson,bare}) {
  const c=theme || light;
  const {score,total,count}=attempt;
  const {band,noListening,shown,outOf,mistakes,blanks,correct}=motherFeedback(attempt);
  const missed=mistakes.length-blanks;
  const compact=!!theme;
  const cell={padding:"9px 6px",borderBottom:"1px solid "+c.line,verticalAlign:"middle"};
  const chip={borderRadius:9,padding:"5px 11px",fontWeight:800,fontSize:compact?15:17,
    color:c.accent,background:c.bg,whiteSpace:"nowrap"};
  const [all,setAll]=React.useState(false),[picked,pick]=React.useState(0);
  const limit=compact?5:10;
  const visible=all?mistakes:mistakes.slice(0,limit);
  return <div data-mother-result="" style={{margin:"12px 0",fontVariantNumeric:"tabular-nums",wordBreak:"keep-all",lineHeight:1.5}}>
    {!bare && <div style={{display:"flex",alignItems:"center",gap:"6px 12px",flexWrap:"wrap"}}>
      <div style={{display:"flex",alignItems:"baseline",gap:6}}>
        <strong style={{fontSize:compact?23:30,lineHeight:1.2,letterSpacing:"-.04em"}}>{shown}점</strong>
        <span style={{color:c.muted,fontWeight:650,fontSize:15}}>/ {outOf}점</span>
      </div>
      {band!==null && <span style={chip}>{band}등급</span>}
      {noListening && <NoListening/>}
    </div>}
    {noListening && <div style={{marginTop:6,fontSize:13,fontWeight:650,color:c.muted}}>
      {bare && <><NoListening small/> </>}독해 {score} / {total}점 + 듣기 37점(만점으로 계산)
    </div>}
    <div style={{marginTop:12,display:"flex",gap:"4px 12px",alignItems:"center",flexWrap:"wrap",fontSize:14,fontWeight:750}}>
      <span>총 {count}문항</span>
      <span style={{color:c.good}}>정답 {correct}개</span>
      <span style={{color:missed?c.bad:c.good}}>틀림 {missed}개</span>
      {blanks>0 && <span style={{color:violet.color}}>안 씀 {blanks}개</span>}
    </div>
    {!mistakes.length ? <p style={{color:c.good,fontSize:16,fontWeight:800,margin:"12px 0"}}>모두 맞았어요!</p> :
    <>
      <table aria-label="틀린 번호와 유형, EBSi 문항별 오답률" style={{width:"100%",tableLayout:"fixed",
        borderSpacing:0,textAlign:"left",fontSize:14,marginTop:12,overflowWrap:"anywhere",color:"inherit"}}>
        <thead style={{background:c.bg,color:c.muted,fontSize:13}}>
          <tr><th scope="col" style={{...cell,width:"23%",borderRadius:"9px 0 0 0",textAlign:"center"}}>번호</th>
            <th scope="col" style={cell}>유형</th>
            <th scope="col" style={{...cell,width:"39%",textAlign:"right",paddingRight:10,borderRadius:"0 9px 0 0"}}>EBSi 오답률</th></tr>
        </thead>
        <tbody>{visible.map(row=>{
          const lessons=lesson?.(row.number),opened=!!lessons && picked===row.number;
          const line=opened?{...cell,borderBottom:0}:cell;
          return <React.Fragment key={row.number}>
            <tr style={{background:opened?c.bg:undefined,cursor:lessons?"pointer":undefined}}
              onClick={lessons?()=>pick(opened?0:row.number):undefined}>
              <th scope="row" style={{...line,color:row.blank?violet.color:c.bad,textAlign:"center",fontWeight:800}}>
                {lessons ? <button type="button" aria-expanded={opened} aria-label={row.number+"번 본문노트와 TEST"}
                  style={{border:0,background:"none",color:"inherit",fontWeight:800,padding:0,minHeight:30,whiteSpace:"nowrap"}}>
                  {row.number}번<svg aria-hidden="true" width="11" height="11" viewBox="0 0 20 20" style={{marginLeft:3,
                    transform:opened?"rotate(180deg)":undefined}}><path d="M4 7l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.6"/></svg>
                </button> : row.number+"번"}</th>
              <td style={{...line,fontWeight:650}}>{row.type}{row.blank && <span style={{...violet,borderRadius:6,fontSize:12,
                fontWeight:800,padding:"2px 7px",marginLeft:7,whiteSpace:"nowrap"}}>안 씀</span>}
                {again?.has(row.number) && <span style={{border:"1px solid #e39c97",color:c.bad,borderRadius:6,fontSize:12,
                  fontWeight:800,padding:"1px 6px",marginLeft:7,whiteSpace:"nowrap"}}>또 틀림</span>}</td>
              <td style={{...line,textAlign:"right",paddingRight:10,fontWeight:row.rate.endsWith("%")?800:500,
                color:row.rate.endsWith("%")?"inherit":c.muted}}>{row.rate}</td>
            </tr>
            {opened && <tr style={{background:c.bg}}><td colSpan={3} style={{...cell,padding:"0 8px 10px"}}>
              <div style={{display:"flex",gap:8}}>{lessons.map(({label,open})=><button type="button" key={label} onClick={open}
                style={{flex:1,color:c.accent,fontSize:14}}>{label}</button>)}</div></td></tr>}
          </React.Fragment>;
        })}</tbody>
      </table>
      {mistakes.length>limit && <button type="button" aria-expanded={all} onClick={()=>setAll(!all)}
        style={{width:"100%",padding:"8px",border:0,background:c.bg,color:c.accent,fontSize:14,minHeight:42,
          fontWeight:750,cursor:"pointer",borderRadius:"0 0 9px 9px"}}>
        {all?"오답 접기":"오답 "+mistakes.length+"개 모두 보기"}</button>}
      {lesson && mistakes.some(row=>lesson(row.number)) && <div style={{color:c.accent,fontSize:13,fontWeight:650,marginTop:8}}>
        번호를 누르면 본문노트와 TEST가 열려요.</div>}
      <div style={{color:c.muted,fontSize:12.5,marginTop:8}}>원시험별 EBSi 오답률 상위 15문항만 수치로 표시해요.</div>
    </>}
  </div>;
}
