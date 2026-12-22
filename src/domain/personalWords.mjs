import { matchSense } from "./personalGrading.mjs";

// 별표가 있는 교재만 세 권씩 확인한다. 같은 단어 번호라도 교재가 다르면 섞지 않는다.
export async function readStars(stars,load){
  const books=new Map(),words=[];
  for(const star of stars){
    if(!/^[A-Za-z0-9._-]{1,160}$/.test(star.book))continue;
    if(!books.has(star.book))books.set(star.book,[]);
    books.get(star.book).push(star);
  }
  const todo=[...books];
  let missing=false;
  async function read(){
    while(todo.length){
      const [book,items]=todo.pop();
      try{
        const list=await load(book);
        const byId=new Map(list.map(row=>[String(row.id),row]));
        for(const {id,at} of items){
          const row=byId.get(String(id));
          if(!row?.w){missing=true;continue;}
          const means=(row.senses||[]).flatMap(s=>s.m||[]).filter(m=>typeof m==="string"&&m.trim());
          words.push({w:row.w,means,at,source:"교재 별표"});
        }
      }catch{missing=true;}
    }
  }
  await Promise.all(Array.from({length:Math.min(3,todo.length)},read));
  return {words,missing};
}

const normalize=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[’‘]/g,"'").trim().replace(/\s+/g," ");
export const folderKey=w=>"w:"+normalize(w);
export const inFolder=(folders,id,w)=>!id||!!folders?.items?.[folderKey(w)]?.includes(id);
export function savedDate(at){
  const t=Number(at);
  if(!Number.isFinite(t)||t<946684800000||t>253402268799999-9*3600000)return "";
  return new Date(t+9*3600000).toISOString().slice(0,10);
}
export const monthLabel=month=>month==="all"?"단어 전체":month==="unknown"?"날짜 미상":
  month.slice(0,4)+"년 "+Number(month.slice(5))+"월";

// 한 단어에 서로 다른 뜻이 있으면 함께 보여 주고 저장한 달에는 각각 남긴다.
export function wordGroups(events){
  const groups=new Map([["all",new Map()]]);
  for(const event of [...events].sort((a,b)=>(Number(b.at)||0)-(Number(a.at)||0))){
    const key=normalize(event.w);
    if(!key)continue;
    const date=savedDate(event.at),month=date.slice(0,7)||"unknown";
    if(!groups.has(month))groups.set(month,new Map());
    for(const list of [groups.get("all"),groups.get(month)]){
      if(!list.has(key))list.set(key,{key,w:event.w,date,means:new Set(),sources:new Set(),forms:new Set()});
      const item=list.get(key);
      for(const m of event.means||[])if(m?.trim())item.means.add(m.trim());
      item.sources.add(event.source);
      if(event.surface&&normalize(event.surface)!==key)item.forms.add(event.surface);
    }
  }
  return [...groups].map(([month,list])=>({month,words:[...list.values()].map(item=>({
    ...item,means:[...item.means],sources:[...item.sources],forms:[...item.forms],
  }))}));
}

export const filterWords=(words,q)=>words.filter(row=>[row.w,...row.means,...row.forms].some(text=>normalize(text).includes(normalize(q))));

// 단어장과 본문노트의 여러 뜻 구분자를 풀어서 기존 한글 뜻 채점에 넘긴다.
export function checkMeaning(value,means){
  const keys=means.flatMap(m=>[m,...m.split(/[,，;/·ㆍ|\n]+/)]).map(s=>s.trim()).filter(Boolean);
  return !!value.trim() && matchSense(value,{m:keys});
}

export function practiceSet(words,count){
  const list=words.filter(row=>row.means.length);
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list.slice(0,count||list.length);
}
