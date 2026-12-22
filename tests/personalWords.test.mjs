import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {savedDate,wordGroups,monthLabel,filterWords,checkMeaning,practiceSet} from "../src/domain/personalWords.mjs";
import {isTabletDemo,demoTasks,demoWords} from "../src/domain/studentDemo.mjs";

test("서울의 월 경계와 지난 해를 구분하고 날짜 없는 단어도 유지한다",()=>{
  const at=Date.parse("2026-11-30T15:00:00Z");
  assert.equal(savedDate(at-1),"2026-11-30");
  assert.equal(savedDate(at),"2026-12-01");
  const list=wordGroups([at-1,at,Date.parse("2025-12-03"),null].map(at=>({w:"word",means:["단어"],at})));
  assert.deepEqual(list.map(x=>monthLabel(x.month)),["단어 전체","2026년 12월","2026년 11월","2025년 12월","날짜 미상"]);
});
test("홈과 본문노트에 같은 단어가 있어도 전체는 한 번, 저장 월은 각각 보여 준다",()=>{
  const [all,dec,nov]=wordGroups([
    {w:"Character",means:["성격"],source:"단어 검색",at:Date.parse("2026-11-25")},
    {w:"character",surface:"Characters",means:["등장인물"],source:"본문노트",at:Date.parse("2026-12-01")},
    {w:"character",surface:"characters",means:["등장인물"],source:"본문노트",at:Date.parse("2026-12-02")},
  ]);
  assert.equal(all.words.length,1);
  assert.deepEqual(all.words[0].means,["등장인물","성격"]);
  assert.deepEqual(dec.words[0].means,["등장인물"]);
  assert.deepEqual(nov.words[0].means,["성격"]);
  assert.equal(filterWords(dec.words,"CHARACTERS").length,1);
  assert.equal(filterWords(all.words,"성격").length,1);
});
test("개인 단어장은 마플보카 채점 규칙을 쓴다",()=>{
  const load=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8").replace(/\r/g,"");
  const html=load("public/voca.html");
  const rules=html.slice(html.indexOf("const ENDINGS = ['하다'"),html.indexOf("/* [173차수] 이 뜻(si)")).trim();
  assert.ok(rules.length>1000&&load("src/domain/personalGrading.mjs").includes(rules));
  for(const [input,key] of [["시도","시험, 시도"],["발생","발생하다 / 일어나다"],["허가하다","허락[허가]하다"],["상영하다","(영화를) 상영하다"],["장갑","장갑 · 글러브"]])assert.ok(checkMeaning(input,[key]));
  for(const input of ["","장","갑","신발"])assert.equal(checkMeaning(input,["장갑"]),false);
});
test("뜻 없는 단어는 시험에서 제외하고 중복 출제하지 않는다",()=>{
  const list=[...demoWords,{w:"unknown",means:[]}];
  assert.equal(practiceSet(list,0).length,6);
  assert.equal(new Set(practiceSet(list,5)).size,5);
  assert.equal(list.length,7);
});
test("투두 예시 다섯 칸과 단어 예시는 지정 시연 계정에서만 연다",()=>{
  assert.equal(Object.keys(demoTasks).length,5);
  const demo={name:"태블릿테스트-가상고1",school:"고등학교",grade:1};
  assert.ok(isTabletDemo(demo));
  for(const user of [null,{...demo,name:"가상고1"},{...demo,grade:2},{...demo,school:"다른 학교"}])assert.equal(isTabletDemo(user),false);
});

test("교재별 별표를 단어 번호로 찾고 일부 교재가 없어도 나머지 뜻을 복원한다",async()=>{
  const {readStars}=await import("../src/domain/personalWords.mjs");
  const {words,missing}=await readStars([
    {book:"alpha",id:"1",at:null},{book:"beta",id:"1",at:Date.parse("2026-12-01")},{book:"missing",id:"2"}
  ],async book=>{
    if(book==="missing")throw Error();
    return [{id:1,w:book,senses:[{m:["뜻","의미"]}]}];
  });
  assert.ok(missing);
  assert.equal(words.length,2);
  assert.deepEqual(wordGroups(words).map(g=>g.month),["all","2026-12","unknown"]);
  assert.ok(words.every(r=>checkMeaning("의미",r.means)));
});
test("교재 카드·객관식·시험 별표의 저장일과 해제 처리",()=>{
  const html=readFileSync(new URL("../public/voca.html",import.meta.url),"utf8");
  const toggle=Function(html.slice(html.indexOf("function toggleSavedStar("),html.indexOf("const W = id =>"))+"\nreturn toggleSavedStar;")();
  assert.equal(html.split("toggleSavedStar(W(Q[qi].id))").length-1,3);
  const data={s:0,r:{1:1}};
  toggle(data);assert.equal(data.s,1);assert.ok(savedDate(data.starAt));
  toggle(data);assert.deepEqual(data,{s:0,r:{1:1}});
});
