import assert from "node:assert/strict";
import test from "node:test";
import {restoreDraft,markAnswer,submissionId,validGrade} from "../src/screens/books/motherSubmission.mjs";

function complete(){
  let d=restoreDraft(null,8);
  for(let i=0;i<8;i++)d=markAnswer(d,i,i%5+1);
  return d;
}
test("통신이 끊긴 뒤 답을 지우고 복원하거나 화면을 다시 열어도 같은 제출 번호",async()=>{
  const draft=complete(), id=await submissionId(draft);
  assert.match(id,/^[a-z0-9-]{20,64}$/i);
  const blank=markAnswer(draft,2,3);
  assert.equal(blank.answers[2],0);
  assert.equal(draft.answers[2],3);
  const changed=markAnswer(blank,2,5);
  assert.notEqual(await submissionId(changed),id);
  const resumed=restoreDraft(JSON.parse(JSON.stringify(changed)),8);
  assert.equal(await submissionId(markAnswer(resumed,2,3)),id);
  assert.equal(await submissionId(markAnswer(markAnswer(changed,2,4),2,5)),await submissionId(changed));
  assert.notEqual(await submissionId(complete()),id);
});
test("이전 앱에서 작성한 답안의 재전송을 지원하고 손상된 임시 답은 쓰지 않는다",async()=>{
  const id="01234567-1234-5678-9012-876543210987";
  const old={id,answers:Array(8).fill(1)};
  const d=restoreDraft(old,8);
  assert.equal(await submissionId(d),id);
  const revised=markAnswer(d,0,3);
  assert.notEqual(await submissionId(revised),id);
  assert.equal(await submissionId(markAnswer(restoreDraft(revised,8),0,1)),id);
  for(const bad of [null,{...old,id:"bad"},{...old,answers:[0,0,1,2,3,4,5,6]}, {...old,answers:"11111111"}])
    assert.deepEqual(restoreDraft(bad,8).answers,Array(8).fill(0));
  assert.deepEqual(restoreDraft(d,12).answers,Array(12).fill(0));
});
test("점수와 만점 누락, 오답 번호 중복·범위 오류, 점수와 정오 개수 불일치 거부",()=>{
  const valid={score:58,total:63,wrong:[18,45]};
  assert(validGrade(valid,18,28));
  for(const bad of [null,{}, {wrong:[]},...[
    {score:"58"},{total:undefined},{total:100},{score:62},{score:56},{score:64},{score:-1},
    {wrong:[18,18]},{wrong:[17,45]},{wrong:[18,46]},{wrong:["18",45]},{wrong:[]},{wrong:null}
  ].map(change=>({...valid,...change}))])assert.equal(validGrade(bad,18,28),false);
  assert(!validGrade({score:1,total:21,wrong:[1,2,3,4,5,6,7,8]},1,8));
});
test("빨간책 전체·독해만과 8·12문항 미니의 만점, 전부 오답과 혼합 점수",()=>{
  for(const [first,len,total] of [[1,45,100],[18,28,63],[1,8,21],[1,12,29]]){
    const ids=Array.from({length:len},(_,i)=>first+i);
    assert(validGrade({score:total,total,wrong:[]},first,len));
    assert(validGrade({score:0,total,wrong:ids},first,len));
    assert(validGrade({score:total-3,total,wrong:[ids.at(-1)]},first,len));
  }
});
