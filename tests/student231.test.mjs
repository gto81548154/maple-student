import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {joinDictionaries,lookupEnglish,parseEnglish,withEnglishResults} from "../src/domain/english.mjs";
import {englishWordsIn} from "../src/screens/notebook/wordSpeech.mjs";
import {releaseSpeed,wheelBoost} from "../src/screens/notebook/scrollMotion.mjs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const db=parseEnglish(JSON.parse(read("public/en-ko-231.json")));
// [251차수] 옛 사전만 받아 온 폰에서도 전과 똑같이 찾아야 한다.
const onlyOld=joinDictionaries(null,JSON.parse(read("public/en-ko-231.json")));
const lookup=(text,books)=>lookupEnglish(text,"",books,onlyOld);

test("영한사전의 별칭은 뜻이 있는 기본형으로만 이어진다",()=>{
  assert(db.entries.size>48000 && db.aliases.size>44000);
  for(const [k,v] of db.aliases){assert(!db.entries.has(k));assert(db.entries.has(v));}
  for(const meaning of db.entries.values()){
    assert.match(meaning,/[가-힣]/);
    assert(!/[<>]/.test(meaning)&&meaning.length<=175);
  }
  assert.match(read("public/dictionary-sources.txt"),/CC BY-SA 4\.0/);
});
test("본문의 단어장과 기본 뜻을 우선하고 한국어 풀이와 활용형을 보충한다",()=>{
  assert.equal(lookup("glacier",new Map([["glacier","수업에서 배운 뜻"]]))[0].meaning,"수업에서 배운 뜻");
  for(const [w,m] of [["Glaciers","빙하"],["saw","보다"],["cat","고양이"],["won","이기다"],["is","이다"],["news","소식"],
    ["eco-friendly","환경"],["grew","자라다"],["they’re","they are"],["couldn’t","없었다"],["character","등장인물"],["Växjö","스웨덴"],["scammers","사기꾼"]]){
    assert(lookup(w).some(row=>row.meaning.includes(m)),w);
  }
  assert.deepEqual(lookup("qazxwsqaz"),[]);
  assert(!lookup("is").some(row=>row.base==="i"));
  assert(!lookup("news").some(row=>row.base==="new"));
});
test("영어 검색 결과는 교재와 사전을 구별하고 별표 저장에 필요한 뜻을 준다",()=>{
  const hits=[{key:"river",w:"river",hits:[{mean:"교재의 뜻"}]}];
  assert.equal(withEnglishResults(hits,"River",onlyOld),hits);
  assert.equal(withEnglishResults(hits,"빙하",onlyOld),hits);
  assert.equal(withEnglishResults([],"in common",onlyOld)[0].hits[0].mean,"공통으로");
  assert.equal(withEnglishResults([],"glaciers",onlyOld)[0].hits[0].mean,"빙하");
  assert.equal(withEnglishResults([],"glaciers",onlyOld)[0].hits[0].dictionary,true);
  assert.deepEqual(withEnglishResults([],"qazxwsqaz",onlyOld),[]);
});
test("특수 문자·대체 철자의 화면 위치를 유지한다",()=>{
  assert.deepEqual(englishWordsIn("one-in-a\u0002million tried\u0002and-tested").map(t=>t.text),["one-in-a-million","tried-and-tested"]);
  const text="Växjö caffè favo(u)rable dis(as)sociate!";
  const terms=englishWordsIn(text);
  assert.deepEqual(terms.map(t=>t.text),["Växjö","caffè","favourable","disassociate"]);
  assert.equal(text.slice(terms[2].start,terms[2].end),"favo(u)rable");
  for(const term of terms)assert(lookup(term.text)[0].meaning);
});
test("손을 떼기 직전의 속도와 방향, 정지 및 짧은 탭",()=>{
  const samples=[{x:20,y:600,t:0},{x:21,y:400,t:70}];
  assert(releaseSpeed(samples,80)>2);
  assert.equal(releaseSpeed(samples,200),0);
  assert.equal(releaseSpeed([{x:0,y:300,t:1},{x:1,y:290,t:10}],12),0);
  assert.equal(releaseSpeed([{x:0,y:300,t:1},{x:140,y:350,t:30}],36),0);
  assert.equal(releaseSpeed([{x:0,y:300,t:1},{x:1,y:600,t:30}],36),-6);
});
test("빠른 연속 휠만 보조한다",()=>{
  const prev={timeStamp:1,deltaY:110};
  const e={timeStamp:40,deltaX:0,deltaY:100,deltaMode:0};
  assert(wheelBoost(prev,e,800)>0);
  for(const patch of [{timeStamp:120},{deltaY:-120},{deltaY:4},{deltaX:130},{ctrlKey:true},{shiftKey:true},{deltaMode:2}]){
    assert.equal(wheelBoost(prev,{...e,...patch},800),0);
  }
});
test("아이콘의 크기와 일반 시작 주소를 확인한다",()=>{
  const manifest=JSON.parse(read("public/manifest.json"));
  assert.equal(manifest.start_url,"/");
  for(const size of [192,512]){
    const icon=manifest.icons.find(i=>i.sizes===size+"x"+size);
    const bytes=readFileSync(new URL("../public"+icon.src,import.meta.url));
    assert.equal(bytes.readUInt32BE(16),size);
    assert.equal(bytes.readUInt32BE(20),size);
  }
});
