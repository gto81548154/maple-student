import test from "node:test";
import assert from "node:assert/strict";
import {wordBoxesFromTextItems} from "../src/screens/notebook/wordSpeech.mjs";
import {attachContext,contextMeaning} from "../src/screens/notebook/contextMeaning.mjs";

const hint=(box,meaning)=>contextMeaning(box.context,meaning,"shelf-rg5-1-note");
function page(runs) {
  const rows=runs.map(([text,x,y,w,h])=>({text,x,y,w,h}));
  const items=rows.map(({text:str,x,y,w:width,h:height})=>({str,width,height,transform:[height,0,0,height,x,842-y]}));
  const boxes=wordBoxesFromTextItems(items,{viewW:595,viewH:842,toView:(x,y)=>[x,842-y]});
  attachContext(boxes,rows,595,842);
  return boxes;
}

test("gloss above the exact word outranks a different sense in the translation",()=>{
  const [box,other]=page([["01",49,130,20,17],["characters",392,126,56,11.6],["등장인물",406,112.5,28,7],
    ["주어",412,137,14,7],["all",465,126,12,11.6],["성격이 좋다.",76,151.5,44,8.8]]);
  const h=hint(box,"성격, 특징, 등장인물");
  assert.equal(h.first,"등장인물");assert.equal(h.other,"성격, 특징");assert.equal(h.save,h.first);
  assert.equal(hint(other,"모든, 모두"),null);
  assert.equal(contextMeaning(box.context,"성격, 특징","shelf-rg5-1-test"),null);
});

test("split Korean glyphs, compact print and no dictionary entry",()=>{
  for(const scale of [1,.9]){
    const [box]=page([["01",46,128,19,16.1],["capacity",356,125,46,11],["능",373,112.3,6,6.6],["력",379,112.3,6,6.6]]
      .map(([s,...coords])=>[s,...coords.map(n=>n*scale)]));
    assert.equal(hint(box,"").first,"능력");
  }
});

test("each occurrence uses only its own numbered sentence",()=>{
  const boxes=page([["02",49,298,20,17],["wear",179,294,26,11.6],["장갑을 끼고 있을까?",76,319.5,90,8.8],
    ["03",49,393,20,17],["wear",179,389,26,11.6],["옷을 입는 아이",76,414.5,90,8.8]]);
  const results=boxes.map(b=>hint(b,"입다, 쓰다, 끼다"));
  assert.deepEqual(results.map(h=>h.first),["끼다","입다"]);
  assert.equal(results[0].other,"입다, 쓰다");
});

test("untranslated, ambiguous, repeated and non-body matches keep the dictionary",()=>{
  for(const translation of ["옷을 입고 장갑을 끼다","떠끼고 끼워",""]){
    assert.equal(contextMeaning({translation},"입다, 끼다","note"),null);
  }
  const two=page([["01",49,130,20,17],["wear wear",75,126,64,11.6],["끼고",76,151.5,18,8.8]]);
  assert.ok(two.every(b=>!hint(b,"입다, 끼다")));
  const [title]=page([["character",74,126,40,11.6],["성격",87,112.5,14,7]]);
  assert.equal(hint(title,"성격, 등장인물"),null);
});

test("an expression is labelled separately and is never saved as one component's definition",()=>{
  const [head,object]=page([["01",49,130,20,17],["share",74,126,30,11.6],["one thing in common",108,126,118,11.6],
    ["share A in common",95,214,84,9],["의 뜻: (",179,214,29,9],["A를 공통으로 가지다",211,214,85,9],[")",299,214,3,9]]);
  const h=hint(head,"공유하다, 함께 가지다");
  assert.equal(h.phrase,"share A in common");assert.equal(h.first,"A를 공통으로 가지다");
  assert.equal(h.save,"공유하다, 함께 가지다");assert.equal(hint(object,"하나"),null);
});

test("a named vocabulary label belongs only to its own word, not the entire group",()=>{
  const [good,people]=page([["01",49,130,20,17],["good people",75,126,70,11.6],["people 사람들",89,112.5,42,7]]);
  assert.equal(hint(good,"좋은, 알맞은"),null);
  assert.equal(hint(people,"국민, 사람들").first,"사람들");
});
