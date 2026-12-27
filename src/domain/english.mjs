import {wordForms} from "../screens/notebook/wordForms.mjs";
import {HIDDEN_WORDS} from "./hiddenWords.mjs";

export const plainLatin=text=>text.replace(/[À-ž]/g,c=>c.normalize("NFD").replace(/[\u0300-\u036f]/g,""));
const keyOf=text=>plainLatin(text).trim().toLowerCase().replace(/’/g,"'");

export function parseEnglish({words, forms}) {
  const entries=new Map(Object.entries(words));
  const aliases=new Map(Object.entries(forms));
  if(!entries.size||!aliases.size)throw new Error("사전이 비어 있어요");
  return {entries,aliases};
}

// [251차수] 마플 사전(우리가 만든 것)을 먼저 보고, 없는 낱말만 지금까지 쓰던 영한사전에서 찾는다(원장 결정 12-27).
//   HIDDEN_WORDS는 두 사전 모두에서 안 보인다. 교재에 있는 낱말이면 교재 뜻은 그대로 나온다.
//   둘 중 하나만 받아 와도 받은 것으로 찾는다. 둘 다 없으면 null.
export function joinDictionaries(maple, old) {
  if(!maple&&!old)return null;
  return {...(maple?parseEnglish(maple):{entries:new Map(),aliases:new Map()}),old:old?parseEnglish(old):null};
}

// 뜻 앞에 붙은 품사 표시([명사] 등)를 뗀 글. 본문 해석과 견줄 때 쓴다.
export const withoutPos=meaning=>String(meaning||"").replace(/\[(?:명사|동사|형용사|부사|감탄사|전치사|대명사|수사|접속사|한정사|접사|조동사)\] /g,"");

const mapleRow=(base,extra)=>({base,meaning:extra.entries.get(base),maple:true});
function hiddenWord(word,extra){
  return [word,extra.aliases.get(word),extra.old?.aliases.get(word)].some(w=>HIDDEN_WORDS.has(w));
}
// 마플 사전에서 낱말 하나 찾기: 그대로 → 활용표 → 옛 사전의 활용표(glaciers → glacier)
function mapleBase(word,extra){
  const {entries,aliases,old}=extra;
  return [word,aliases.get(word),old?.aliases.get(word)].find(base=>base&&entries.has(base))||"";
}

// 수업에서 쓰는 뜻이 있으면 그대로 유지한다. 접미사를 임의로 떼기 전 사전의 활용표도 확인한다.
export function lookupEnglish(text, material, books, extra) {
  const word=keyOf(text);
  const known=wordForms(word,material,books);
  if(!extra || known.some(c=>c.meaning))return known;
  const {entries,aliases,old}=extra;
  for(const base of new Set([aliases.get(word),old?.aliases.get(word)])){
    const matched=base&&wordForms(base,material,books).find(c=>c.base===base);
    if(matched?.meaning)return [matched];
  }
  if(hiddenWord(word,extra))return [];
  const base=mapleBase(word,extra);
  if(base)return [mapleRow(base,extra)];
  const show=rows=>rows.filter(c=>!HIDDEN_WORDS.has(c.base));
  if(old){
    const link=old.aliases.get(word);
    if(old.entries.has(link))return [{base:link,meaning:old.entries.get(link),extra:true}];
    if(old.entries.has(word))return [{base:word,meaning:old.entries.get(word),extra:true}];
  }
  const mine=wordForms(word,material,entries);
  if(mine.some(c=>c.meaning))return show(mine.map(c=>({...c,maple:!!c.meaning})));
  return show(wordForms(word,material,old?.entries).map(c=>({...c,extra:!!c.meaning})));
}

// 교재(또는 기본 어휘) 뜻 아래에 덧붙일 마플 사전 줄. 새로 알려 줄 뜻이 없으면 null.
const senseKeys=meaning=>withoutPos(meaning).replace(/\([^)]*\)/g,"").split(/[,;/]/).map(s=>s.replace(/[\s~∼〜～]/g,"")).filter(Boolean);
export function mapleBelow(text,meaning,extra){
  const word=keyOf(text);
  if(!extra||!word||hiddenWord(word,extra))return null;
  const base=mapleBase(word,extra);
  if(!base||HIDDEN_WORDS.has(base))return null;
  const have=new Set(senseKeys(meaning));
  const row=mapleRow(base,extra);
  return senseKeys(row.meaning).every(s=>have.has(s))?null:row;
}

const hitOf=({base,meaning,extra,maple},key,i)=>({
  srcId:"dictionary",lec:i,mean:meaning,dictionary:true,extra,maple,
  label:(maple?"마플 사전":extra?"영한사전":"기본 어휘")+(base===key?"":" · "+base)
});
export function withEnglishResults(results,query,extra){
  const key=keyOf(query);
  if(!/^[a-z][a-z' -]{0,79}$/.test(key)||results.some(r=>r.key===key && r.hits.some(h=>h.mean)))return results;
  const matches=lookupEnglish(key,"",undefined,extra).filter(c=>c.meaning);
  if(!matches.length)return results;
  const hits=matches.map((m,i)=>hitOf(m,key,i));
  return [{key,w:plainLatin(query).trim(),hits},...results.filter(r=>r.key!==key)].slice(0,8);
}

// 뜻 카드: 교재 뜻이 먼저, 마플 사전은 맨 아래(원장 결정 12-27). below 표시가 있는 줄은 ★ 저장에 넣지 않는다.
export function withMapleBelow(entry,extra){
  if(!entry||entry.hits.some(h=>h.maple||h.extra))return entry;
  const row=mapleBelow(entry.key,entry.hits.map(h=>h.mean).join(", "),extra);
  return row?{...entry,hits:[...entry.hits,{...hitOf(row,entry.key,entry.hits.length),below:true}]}:entry;
}
