import React from "react";
import {motherFeedback} from "../domain/motherFeedback.mjs";

const light = {bg:"#f1f6fc",muted:"#50647c",line:"#e1e9f3",accent:"#1657bd",good:"#057253",bad:"#ba332d"};

// 두 앱은 동일한 제출 결과와 통계만 사용한다. 원장앱의 인쇄 기능은 이 표와 분리한다.
export function MotherFeedback({attempt,palette:theme}) {
  const c=theme || light;
  const {score,total,count}=attempt;
  const {band,projected,mistakes,correct}=motherFeedback(attempt);
  const predicted=projected!==null;
  const compact=!!theme;
  const cell={padding:"9px 6px",borderBottom:"1px solid "+c.line,verticalAlign:"middle"};
  const chip={borderRadius:9,padding:"5px 11px",fontWeight:800,fontSize:compact?15:17,
    color:c.accent,background:c.bg,whiteSpace:"nowrap"};
  const [all,setAll]=React.useState(false);
  const limit=compact?5:10;
  const visible=all?mistakes:mistakes.slice(0,limit);
  return <div data-mother-result="" style={{margin:"12px 0",fontVariantNumeric:"tabular-nums",wordBreak:"keep-all",lineHeight:1.5}}>
    <div style={{display:"flex",alignItems:"center",gap:"6px 12px",flexWrap:"wrap"}}>
      <div style={{display:"flex",alignItems:"baseline",gap:6}}>
        <strong style={{fontSize:compact?23:30,lineHeight:1.2,letterSpacing:"-.04em"}}>{score}점</strong>
        <span style={{color:c.muted,fontWeight:650,fontSize:15}}>/ {total}점</span>
      </div>
      {band!==null && <span style={chip}>{predicted?"예상 ":""}{band}등급</span>}
    </div>
    {predicted && <div style={{marginTop:6,fontSize:13,fontWeight:650,color:c.muted}}>
      듣기 37점 만점 가정 · 예상 총점 {projected}점
    </div>}
    <div style={{marginTop:12,display:"flex",gap:"4px 12px",alignItems:"center",flexWrap:"wrap",fontSize:14,fontWeight:750}}>
      <span>총 {count}문항</span>
      <span style={{color:c.good}}>정답 {correct}개</span>
      <span style={{color:mistakes.length?c.bad:c.good}}>오답 {mistakes.length}개</span>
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
        <tbody>{visible.map(row=><tr key={row.number}>
          <th scope="row" style={{...cell,color:c.bad,textAlign:"center",fontWeight:800}}>{row.number}번</th>
          <td style={{...cell,fontWeight:650}}>{row.type}</td>
          <td style={{...cell,textAlign:"right",paddingRight:10,fontWeight:row.rate.endsWith("%")?800:500,
            color:row.rate.endsWith("%")?"inherit":c.muted}}>{row.rate}</td>
        </tr>)}</tbody>
      </table>
      {mistakes.length>limit && <button type="button" aria-expanded={all} onClick={()=>setAll(!all)}
        style={{width:"100%",padding:"8px",border:0,background:c.bg,color:c.accent,fontSize:14,minHeight:42,
          fontWeight:750,cursor:"pointer",borderRadius:"0 0 9px 9px"}}>
        {all?"오답 접기":"오답 "+mistakes.length+"개 모두 보기"}</button>}
      <div style={{color:c.muted,fontSize:12.5,marginTop:8}}>원시험별 EBSi 오답률 상위 15문항만 수치로 표시해요.</div>
    </>}
  </div>;
}
