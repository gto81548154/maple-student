import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {joinDictionaries,lookupEnglish,mapleBelow,withEnglishResults,withMapleBelow,withoutPos} from "../src/domain/english.mjs";
import {HIDDEN_WORDS} from "../src/domain/hiddenWords.mjs";
import {checkMeaning} from "../src/domain/personalWords.mjs";

const read=path=>JSON.parse(readFileSync(new URL("../"+path,import.meta.url),"utf8"));
const maple=read("public/maple-dict-268.json"), old=read("public/en-ko-231.json");
const both=joinDictionaries(maple,old), look=(w,books)=>lookupEnglish(w,"",books,both);

test("원장 승인을 받은 사전 파일만 배포한다",()=>{
  assert.equal(maple.승인,true,"원고에 앱에넣어도됨 표시가 없는 시험용 파일입니다. build_dict.py로 승인본을 다시 만드세요.");
});
test("사전 파일의 모양",()=>{
  assert(Object.keys(maple.words).length>28000);
  for(const [w,m] of Object.entries(maple.words)){
    assert.match(w,/^[a-z][a-z' -]*$/);assert.match(m,/^\[[가-힣]+\] /,w);assert.match(withoutPos(m),/[가-힣]/);
    assert(!/\[[가-힣]+사\]/.test(withoutPos(m)),w);assert(m.length<=175,w);
  }
  for(const [w,b] of Object.entries(maple.forms)){assert(!maple.words[w],w);assert(maple.words[b],w);}
});
test("마플 사전이 먼저, 없는 낱말만 옛 영한사전",()=>{
  const row=look("drowsiness")[0];
  assert(row.maple&&!row.extra);assert.equal(row.meaning,"[명사] 졸음");
  assert.equal(look("Glaciers")[0].base,"glacier");
  assert(look("a fortiori")[0].extra);
  assert.deepEqual(look("qazxwsqaz"),[]);
  // 옛 사전에서 찾아지던 낱말은 가린 것 말고는 모두 계속 찾아진다.
  const lost=[...Object.keys(old.words),...Object.keys(old.forms)].filter(w=>!look(w).some(r=>r.meaning));
  assert(lost.every(w=>HIDDEN_WORDS.has(w)||HIDDEN_WORDS.has(old.forms[w])||HIDDEN_WORDS.has(maple.forms[w])),lost.filter(w=>!HIDDEN_WORDS.has(w)&&!HIDDEN_WORDS.has(old.forms[w])).slice(0,20).join());
  assert(lost.length<400,String(lost.length));
});
test("교재 뜻이 있으면 교재 뜻만 고르고, 마플 사전은 그 아래에 붙는다",()=>{
  const books=new Map([["glacier","수업에서 배운 뜻"],["automatic","자동의, 무의식적인"]]);
  assert.equal(look("glaciers",books)[0].meaning,"수업에서 배운 뜻");
  assert(!look("glacier",books)[0].maple);
  assert.match(mapleBelow("glacier","수업에서 배운 뜻",both).meaning,/빙하/);
  assert.equal(mapleBelow("automatic","자동의, 무의식적인",both),null,"새로 알려 줄 뜻이 없으면 붙이지 않는다");
  assert.equal(mapleBelow("qazxwsqaz","뜻",both),null);
  const entry={key:"river",w:"river",hits:[{srcId:"wm_sn",lec:1,mean:"교재의 뜻"}]};
  assert.equal(withEnglishResults([entry],"river",both)[0],entry,"목록 줄은 전과 같다");
  const card=withMapleBelow(entry,both);
  assert.deepEqual(card.hits.map(h=>[h.label||"",!!h.below]),[["",false],["마플 사전",true]]);
  assert.equal(entry.hits.length,1);
  assert.equal(withEnglishResults([],"glaciers",both)[0].hits[0].label,"마플 사전 · glacier");
  const own=withEnglishResults([],"drowsiness",both)[0];
  assert.equal(withMapleBelow(own,both),own,"이미 마플 사전 줄이면 또 붙이지 않는다");
  assert.equal(withMapleBelow(entry,null),entry);
});
test("가린 낱말은 두 사전 모두에서 안 보이고, 교재 뜻은 그대로 보인다",()=>{
  const hidden=[...HIDDEN_WORDS,...Object.keys(old.forms).filter(w=>HIDDEN_WORDS.has(old.forms[w]))];
  for(const w of hidden){
    assert(!look(w).some(r=>r.maple||r.extra),w);
    assert.equal(mapleBelow(w,"",both),null,w);
    assert(!maple.words[w],w);
  }
  assert.equal(look("intercourse",new Map([["intercourse","교류"]]))[0].meaning,"교류");
  for(const w of ["sperm","reproductive","sex","breast","adolescent"])assert(look(w)[0].maple,w);
});
test("저장한 뜻으로 뜻 쓰기 시험을 볼 수 있다",()=>{
  for(const [w,answer] of [["drowsiness","졸음"],["aardvark","땅돼지"],["brief","간단한"],["brief","간단히 알려 주다"],["outfield","외야"],["return","반납"],["ajar","조금 열린"]])
    assert(checkMeaning(answer,[withoutPos(maple.words[w])]),w+" "+answer);
  assert(!checkMeaning("명사",[withoutPos(maple.words.drowsiness)]));
});

test('마플 사전의 difficile과 spline은 고친 뜻을 쓴다',()=>{
  assert.equal(maple.words.difficile,'[형용사] 다루기 어려운, 까다로운, 이해하기 어려운');
  assert.match(maple.words.spline,/돌기 또는 맞은편 부품에서 그 돌기와 맞물리는 홈/);
});
