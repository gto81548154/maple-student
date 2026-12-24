import {motherFeedback} from "../../domain/motherFeedback.mjs";
import {groupAttempts} from "../../domain/motherAttempts.mjs";
import {stats} from "../../domain/motherStats.mjs";

// 이 범위에서 최근에 낸 서로 다른 세 회차. 회차 번호순이 아니라 제출 순서다.
// 점수는 첫 번째와 두 번째를 둘 다, 약한 유형은 첫 번째 응시로, 틀린 횟수는 모든 응시로 센다(원장 결정 12-24).
export function reviewPlan(attempts,code,first,last){
  if(!Array.isArray(attempts)||!Object.hasOwn(stats,code))return null;
  const count=last-first+1;
  const rows=attempts.filter(a=>a.first===first&&a.answers?.length===count&&stats[code][a.round-1]?.length===last)
    .map(a=>({...a,code}));
  const types=new Map(),questions=[],repeat=[],points=[];
  for(const g of groupAttempts(rows).slice(0,3).reverse()){
    const tries=[g.first,g.second,...g.rest].filter(Boolean),now=tries.at(-1),{round}=g.first;
    points.push({round,scores:tries.slice(0,2).map(a=>{
      const {shown,outOf}=motherFeedback({...a,count});
      return {score:shown,total:outOf,percent:Math.round(100*shown/outOf)};
    })});
    // 분모에는 정답도 포함한다. 미니는 교재 번호와 원시험 번호가 다르다.
    const numbers=Array.from({length:count},(_,i)=>first+i);
    const {mistakes}=motherFeedback({code,round,first,count,score:now.score,total:now.total,wrong:numbers});
    for(const {number,type} of mistakes){
      if(type!=="유형 미확인"){
        const t=types.get(type)||{type,total:0,miss:0};
        t.total++;
        if(g.first.wrong.includes(number))t.miss++;
        types.set(type,t);
      }
      const times=tries.filter(a=>a.wrong.includes(number)).length,missed=now.wrong.includes(number);
      const item={round,number,type,times:times>1?times:0,solved:!missed,index:points.length};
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

// 28 · 36번, 1~17번처럼 이어진 번호는 묶어 적는다.
export function spans(numbers){
  const out=[];
  for(const n of numbers){
    const last=out.at(-1);
    if(last&&last[1]===n-1)last[1]=n;else out.push([n,n]);
  }
  return out.map(([a,b])=>a===b?a+"번":b===a+1?a+"번 · "+b+"번":a+"~"+b+"번").join(" · ");
}
