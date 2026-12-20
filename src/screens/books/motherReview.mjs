import {motherFeedback} from "../../domain/motherFeedback.mjs";
import {stats} from "../../domain/motherStats.mjs";
import {validGrade} from "./motherSubmission.mjs";

// 서버가 보낸 서로 다른 최대 세 회차. 회차 번호순이 아니라 제출 순서다.
export function reviewPlan(rows,code,first,last){
  if(!Array.isArray(rows)||rows.length>3||!Object.hasOwn(stats,code))return null;
  const count=last-first+1;
  const seen=new Set(),types=new Map(),questions=[],repeat=[],points=[];
  for(const row of rows){
    if(!validGrade(row,first,count))return null;
    const {round,score,total,wrong,repeated}=row;
    if(!Number.isInteger(round)||round<1||stats[code][round-1]?.length!==last||seen.has(round)||
        !Array.isArray(repeated))return null;
    seen.add(round);
    const times=new Map();
    for(const pair of repeated){
      if(!Array.isArray(pair)||pair.length!==2)return null;
      const [n,k]=pair;
      if(!Number.isInteger(n)||n<first||n>last||times.has(n)||!Number.isSafeInteger(k)||k<2)return null;
      times.set(n,k);
    }
    points.push({round,score,total,percent:Math.round(100*score/total)});
    // 분모에는 정답도 포함한다. 미니는 교재 번호와 원시험 번호가 다르다.
    const numbers=Array.from({length:count},(_,i)=>first+i);
    const {mistakes}=motherFeedback({code,round,first,count,score,total,wrong:numbers});
    for(const {number,type} of mistakes){
      const missed=wrong.includes(number);
      if(type!=="유형 미확인"){
        const t=types.get(type)||{type,total:0,miss:0};
        t.total++;
        if(missed)t.miss++;
        types.set(type,t);
      }
      const item={round,number,type,times:times.get(number)||0,solved:!missed,index:points.length};
      if(item.times)repeat.push(item);
      if(missed)questions.push(item);
    }
  }
  const ranked=[...types.values()].filter(t=>t.miss)
    .sort((a,b)=>b.miss/b.total-a.miss/a.total||b.miss-a.miss);
  const rank=new Map(ranked.map((t,i)=>[t.type,i]));
  const priority=(a,b)=>Number(a.solved)-Number(b.solved)||b.times-a.times||
    (rank.get(a.type)??999)-(rank.get(b.type)??999)||b.index-a.index||a.number-b.number;
  return {points,weak:ranked.slice(0,3),repeat:repeat.sort(priority),questions:questions.sort(priority)};
}
