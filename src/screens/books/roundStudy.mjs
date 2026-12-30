// 제출은 선택한 숙제/연습별로 구분하고, 작성 중인 같은 회차의 다른 답안도 보호한다.
export function sameRoundDrafts(slot,drafts){
  return drafts.filter(d=>d.slot.round===slot.round&&d.slot.first===slot.first&&d.count>0);
}

// 제출한 숙제의 기록이 없거나 갱신 중이면 빈 답안으로 넘어가지 않는다.
export function sheetState(box,attempt,writing,submitted){
  if(box.checking||box.phase==="wait")return {detail:"제출 확인 중"};
  if(box.phase==="off")return {detail:"본인 확인 필요",message:"학생 계정으로 다시 열어 주세요."};
  if(box.failed||box.phase!=="ready")return {detail:"제출 확인 필요",message:"제출 기록을 확인하지 못했어요.",retry:true};
  if(submitted&&!attempt)return {detail:"제출 완료",message:"이미 제출한 숙제예요. 제출한 답을 다시 불러와 주세요.",retry:true};
  if(writing)return {detail:"이어서 작성",action:"write"};
  if(attempt)return {detail:"제출한 답 보기",action:"result"};
  return {detail:"답안 작성",action:"write"};
}

export function reviewState(slot,box,drafts,examId){
  const same=s=>s.round===slot.round&&s.first===slot.first;
  const selected=s=>same(s)&&(s.homeworkId??null)===(slot.homeworkId??null);
  const attempt=box.attempts.filter(selected).at(-1);
  const pending=sameRoundDrafts(slot,drafts);
  const locked=slot.first!==1?"듣기 포함 회차에서 열려요"
    :box.phase==="wait"?"제출 확인 중"
    :box.failed?"제출 확인 필요"
    :!attempt?"OMR 제출 후 열려요"
    :pending.length?"작성 중인 답안 제출 후"
    :!examId?"연결된 자료 없음":"";
  return {attempt,locked,writing:pending.some(d=>selected(d.slot))};
}
