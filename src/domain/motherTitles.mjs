// 색·대비 연도·학년·회차가 모두 적힌 마더텅만 대조한다.
// 표지, 중복 확인, 투두 진도에서 같은 규칙을 쓰되 옛 기록은 다시 저장하지 않는다.
const gap=String.raw`[ \t_·‐–—-]*`;
const yearSuffix="(?:"+gap+"년)?(?:"+gap+"대비)?";
const se=String.raw`(?:\(|\[)?[ \t]*s[ \t]*e(?![a-z])(?:판)?(?:[ \t]*[)\]])?`;
export function motherTitle(name){
  const raw=String(name??"");
  if(!raw.includes("마더텅"))return null;
  const key=raw.normalize("NFKC").toLowerCase().replace(/[-\s_·()[\]‐–—]/g,"");
  const m=/^(독해)?마더텅(빨간책|노란책|파란책)(20\d\d)(?:년)?(?:대비)?고([123])(.*)$/.exec(key);
  if(!m)return null;
  const [,area,color,year,grade,tail]=m;
  let end;
  if(color==="빨간책"&&grade==="3"&&/^30회(?:se판?)?$/.test(tail)){
    // 일반판 이름 전체가 SE판의 앞부분이다. 뒤의 SE까지 확인해야 한다.
    end="30"+gap+"회"+(tail==="30회"?"(?!"+gap+se+")":gap+se);
  }else if(color==="빨간책"&&grade!=="3"&&/^(?:3개년)?12회$/.test(tail)){
    end="(?:3"+gap+"개년"+gap+")?12"+gap+"회";
  }else if(color==="노란책"&&tail==="20분24회"){
    end=["20","분","24","회"].join(gap);
  }else if(color==="파란책"&&grade==="3"&&tail==="고난도20분24회"){
    end=["고난도","20","분","24","회"].join(gap);
  }else return null;
  const source=(area?"독해"+gap:"")+["마더텅",color,year+yearSuffix,"고",grade,end].join(gap);
  return {key:[color,year,grade,tail.replace(/^3개년/,"").replace(/se판$/,"se")].join("-"),source};
}
