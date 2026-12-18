import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {editionSelection} from "../src/domain/vocaEditions.mjs";
import {matchesVocaTask,regularTask} from "../src/domain/vocaCompletion.mjs";

test("교재 서랍은 현재 판만, 같은 날 교체한 숙제는 같은 범위만",()=>{
  const drawer=[22,26,28].map(bookId=>({bookId,name:"단어-워드마스터-수능-"+bookId+"개정"}));
  assert.deepEqual(editionSelection([26,"22",8],drawer).ids,["22",8]);
  assert.deepEqual(editionSelection([22,26,28],drawer).ids,[28]);
  const task=regularTask("단어-워드마스터-수능-22개정 DAY 1 2 3 앱 단어 통과");
  assert.ok(matchesVocaTask({b:"wm_sn26",assignedAs:"wm_sn",l:[1,2,3]},task));
  assert.ok(!matchesVocaTask({b:"wm_sn26",assignedAs:"wm_sn",l:[2,3,4]},task));
  assert.equal(regularTask("워드마스터 수능 29개정 DAY 3 앱 단어 통과"),null);
});

test("실제 마플보카 인계 코드로 순번·뜻 순서 변경, 중복, 새 단어, 블랙홀 확인",()=>{
  const src=readFileSync(new URL("../public/voca.html",import.meta.url),"utf8");
  const deps=src.slice(src.indexOf("const isObj = v =>"),src.indexOf("function mergeRoot("));
  const code=src.slice(src.indexOf("// 개정판 인계 시작"),src.indexOf("// 개정판 인계 끝"));
  const project=Function(deps+"\n"+code+"\nreturn projectEdition;")();
  const word=(id,w,m,k=0)=>({id,w,k,senses:m.map((text,i)=>({sid:"s"+(i+1),m:[text]}))});
  const state={round:3,crowns:1,words:{101:{r:{2:1},u:{s1:2},x:1}},hwAsk:{101:4}};
  const old=[word(101,"object",["물체","목표"])];
  const list=[word(101,"provide",["제공하다"]),word(136,"object",["목표","물체"])];
  const next=project(state,old,list,false);
  assert.equal(next.round,3);assert.equal(next.crowns,1);assert.deepEqual(next.hwAsk,{136:4});
  assert.deepEqual(next.words,{136:{r:{2:1},u:{s2:2},x:1}});
  assert.deepEqual(project(next,list,old,false).words,state.words);
  assert.deepEqual(project(state,old,list,true).words,{});
  for(const other of [[...list,list[1]],[word(101,"object",["반대하다"])],[word(101,"object",["물체"],1)]]){
    assert.deepEqual(project(state,old,other,false).words,{});
  }
  assert.deepEqual(project(state,[word(101,"old",["옛"],1)],[word(201,"old",["옛"],1)],true).words[201],state.words[101]);
});
