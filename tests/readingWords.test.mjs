import test from "node:test";
import assert from "node:assert/strict";
import {wordForms} from "../src/screens/notebook/wordForms.mjs";
test("본문 단어의 복수형, 불규칙 동사와 단어장 기본형",()=>{
  const source=new Map([["explore","탐험하다"],["curiosity","호기심"]]);
  for (const [surface,base,meaning] of [["Gloves","glove","장갑"],["characters","character","등장인물"],
    ["wore","wear","끼다"],["drawn","draw","그리다"],["exploring","explore","탐험하다"],["curiosities","curiosity","호기심"]]){
    const result=wordForms(surface,"shelf-rg5-1-note",source);
    assert.ok(result.some(row=>row.base===base&&row.meaning.includes(meaning)));
  }
  assert.deepEqual(wordForms("curio","other",source),[]);
  assert.deepEqual(wordForms("constructor","other",source),[]);
});
test("기존 수업 뜻을 단어장보다 먼저 표시",()=>{
  const source=new Map([["hiker","일반 뜻"]]);
  assert.match(wordForms("hikers","academy/misa1/neung-min/unit1/notebook",source)[0].meaning,/등산객/);
  assert.equal(wordForms("hikers","other",source)[0].meaning,"일반 뜻");
});
