// 원장앱 515차수와 같은 계산을 쓰는지 같은 문제로 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import {groupAttempts,compareAttempts} from "../src/domain/motherAttempts.mjs";
import {motherFeedback} from "../src/domain/motherFeedback.mjs";

const full={code:"r2",round:1,first:1,total:100,bookId:"b"};
const answers=(blank=[],first=1)=>Array.from({length:46-first},(_,i)=>blank.includes(i+first)?0:3);
const one={...full,id:"1",at:"2026-12-24T12:10:00.000Z",score:78,wrong:[13,22,28,30,34,36,38,39,41],answers:answers([28,36])};
const two={...full,id:"2",at:"2026-12-27T11:35:00.000Z",score:91,wrong:[30,38,39,41],answers:answers()};
const read={...full,first:18,total:63,id:"r",at:"2026-12-23T08:58:55.000Z",score:45,wrong:[23,24,30,33,34,38,39],answers:answers([],18)};
const paper=a=>({...a,count:a.answers.length});

test("듣기를 안 하고 독해만 내면 37점을 더해 100점 기준, 저장된 점수는 그대로",()=>{
  const r=motherFeedback(paper(read));
  assert.deepEqual([r.shown,r.outOf,r.band,r.noListening,r.correct],[82,100,2,true,21]);
  assert.deepEqual([read.score,read.total],[45,63]);
  for(const [score,shown,band] of [[63,100,1],[53,90,1],[52,89,2],[0,37,7]]){
    const v=motherFeedback({...paper(read),score});
    assert.deepEqual([v.shown,v.band],[shown,band]);
  }
  const whole=motherFeedback(paper(one));
  assert.deepEqual([whole.shown,whole.outOf,whole.noListening],[78,100,false]);
  const mini=motherFeedback({code:"b3",round:1,first:1,count:8,total:21,score:15,wrong:[1]});
  assert.deepEqual([mini.shown,mini.outOf,mini.noListening,mini.band],[15,21,false,null]);
});
test("듣기 포함으로 내고 1~17번을 비우면 만점으로 치지 않는다",()=>{
  const listening=Array.from({length:17},(_,i)=>i+1);
  const r=motherFeedback(paper({...one,score:63,wrong:listening,answers:answers(listening)}));
  assert.deepEqual([r.shown,r.outOf,r.noListening,r.blanks,r.mistakes.length],[63,100,false,17,17]);
});
test("안 쓴 답은 틀린 답과 나누고, 예전 기록에는 안 씀이 없다",()=>{
  const r=motherFeedback(paper(one));
  assert.deepEqual(r.mistakes.filter(m=>m.blank).map(m=>m.number),[28,36]);
  assert.deepEqual([r.correct,r.mistakes.length-r.blanks,r.blanks],[36,7,2]);
  assert.equal(motherFeedback(paper(two)).blanks,0);
  assert.deepEqual(motherFeedback({...paper(read),answers:undefined,blank:[23]}).mistakes.filter(m=>m.blank).map(m=>m.number),[23]);
});
test("회차마다 카드 하나, 낸 순서대로 1번째와 2번째, 같은 제출은 한 번, 범위가 다르면 따로",()=>{
  const three={...two,id:"3",at:"2026-12-30T00:00:00.000Z"};
  const groups=groupAttempts([two,read,three,one,one,{...one,id:"n",round:2,at:"2026-12-25T00:00:00Z"},null,{id:"broken"}]);
  assert.deepEqual(groups.map(g=>[g.first.id,g.second?.id,g.rest.map(r=>r.id)]),[["1","2",["3"]],["n",undefined,[]],["r",undefined,[]]]);
  assert.deepEqual(groupAttempts([]),[]);
});
test("두 번의 번호별 결과: 또 틀림, 고친 번호, 두 번째에 새로 틀린 번호",()=>{
  const {rows,again}=compareAttempts(paper(one),paper({...two,wrong:[20,30,38]}),motherFeedback);
  assert.deepEqual(again,[30,38]);
  assert.deepEqual(rows.find(r=>r.number===28),{number:28,type:"안내문",rate:"TOP15 밖",one:"blank"});
  assert.deepEqual(rows.find(r=>r.number===20),{number:20,type:"주장",rate:rows.find(r=>r.number===20).rate,two:"wrong"});
  assert.deepEqual(rows.map(r=>r.number),[13,20,22,28,30,34,36,38,39,41]);
});
