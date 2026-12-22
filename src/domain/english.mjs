import {wordForms} from "../screens/notebook/wordForms.mjs";

export const plainLatin=text=>text.replace(/[À-ž]/g,c=>c.normalize("NFD").replace(/[\u0300-\u036f]/g,""));

export function parseEnglish({words, forms}) {
  const entries=new Map(Object.entries(words));
  const aliases=new Map(Object.entries(forms));
  if(!entries.size||!aliases.size)throw new Error("사전이 비어 있어요");
  return {entries,aliases};
}

// 수업에서 쓰는 뜻이 있으면 그대로 유지한다. 접미사를 임의로 떼기 전 사전의 활용표도 확인한다.
export function lookupEnglish(text, material, books, extra) {
  const word=plainLatin(text).trim().toLowerCase().replace(/’/g,"'");
  const known=wordForms(word,material,books);
  if(!extra || known.some(c=>c.meaning))return known;
  const {entries,aliases}=extra;
  const base=aliases.get(word);
  if(base){
    const matched=wordForms(base,material,books).find(c=>c.base===base);
    if(matched?.meaning)return [matched];
    if(entries.has(base))return [{base,meaning:entries.get(base),extra:true}];
  }
  const exact=entries.get(word);
  if(exact)return [{base:word,meaning:exact,extra:true}];
  return wordForms(word,material,entries).map(c=>({...c,extra:!!c.meaning}));
}

export function withEnglishResults(results,query,extra){
  const key=plainLatin(query).trim().toLowerCase().replace(/’/g,"'");
  if(!/^[a-z][a-z' -]{0,79}$/.test(key)||results.some(r=>r.key===key && r.hits.some(h=>h.mean)))return results;
  const matches=lookupEnglish(key,"",undefined,extra).filter(c=>c.meaning);
  if(!matches.length)return results;
  const hits=matches.map(({base,meaning,extra},i)=>({
    srcId:"dictionary",lec:i,mean:meaning,dictionary:true,extra,
    label:(extra?"영한사전":"기본 어휘")+(base===key?"":" · "+base)
  }));
  return [{key,w:plainLatin(query).trim(),hits},...results.filter(r=>r.key!==key)].slice(0,8);
}
