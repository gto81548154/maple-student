// 제출은 선택한 숙제/연습별로 구분하고, 작성 중인 같은 회차의 다른 답안도 보호한다.
export function sameRoundDrafts(slot,drafts){
  return drafts.filter(d=>d.slot.round===slot.round&&d.slot.first===slot.first&&d.count>0);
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
