// 응시 순서는 따로 저장하지 않는다. 같은 책·회차·범위에서 제출 시각이 빠른 순서로 1번째, 2번째를 센다.
export function groupAttempts(rows) {
  const groups=new Map(), seen=new Set();
  for(const [i,a] of rows.entries()) {
    if(!a?.code || !Array.isArray(a.answers) || !Array.isArray(a.wrong))continue;
    if(a.id!=null && seen.has(a.id))continue;
    if(a.id!=null)seen.add(a.id);
    const key=JSON.stringify([a.code,a.round,a.first,a.answers.length,a.total]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({a,i,time:Date.parse(a.at)||0});
  }
  return Array.from(groups,([key,list])=>{
    const tries=list.sort((x,y)=>x.time-y.time || x.i-y.i).map(x=>x.a);
    return {key,first:tries[0],second:tries[1],rest:tries.slice(2),latest:list.at(-1).time};
  }).sort((x,y)=>y.latest-x.latest);
}

// 두 번 응시한 결과를 한 표에 놓는다. 한 번이라도 틀리거나 안 쓴 번호만 남긴다.
export function compareAttempts(first,second,feedback) {
  const one=feedback(first), two=feedback(second);
  const rows=new Map();
  for(const [side,{mistakes}] of [["one",one],["two",two]])
    for(const {number,type,rate,blank} of mistakes)
      rows.set(number,{number,type,rate,...rows.get(number),[side]:blank?"blank":"wrong"});
  const list=[...rows.values()].sort((a,b)=>a.number-b.number);
  return {one,two,rows:list,again:list.filter(r=>r.one&&r.two).map(r=>r.number)};
}
