import {test} from "node:test";
import assert from "node:assert/strict";
import {arrowStep,clampedZoom,coverStart,defaultPen,readTools,samePen,validPen} from "../src/screens/notebook/readerTools.mjs";
import {inFolder,folderKey} from "../src/domain/personalWords.mjs";

test("방향키 두 쌍과 입력창·조합키 보호",()=>{
  for(const [key,n] of [["ArrowDown",1],["ArrowRight",1],["ArrowUp",-1],["ArrowLeft",-1],["Enter",0]]){
    assert.equal(arrowStep({key}),n);
    for(const tagName of ["INPUT","TEXTAREA","SELECT"])assert.equal(arrowStep({key,target:{tagName}}),0);
    for(const flag of ["ctrlKey","altKey","isComposing","defaultPrevented","metaKey","shiftKey"])assert.equal(arrowStep({key,[flag]:true}),0);
  }
});

test("표지 두 종류와 서술형 시험 원래 첫줄",()=>{
  const view={height:840,convertToViewportPoint:(x,y)=>[x,y]};
  const line=(text,y)=>[...text].map(str=>({str,transform:[1,0,0,1,55,y],height:16}));
  for(const title of ["마플영어 · 정규커리","정규커리 · 독해"]){
    assert.equal(coverStart([...line("이름 사인",82),...line(title,301)],view),273/840);
  }
  assert.equal(coverStart(line("리딩그라피 본문노트 TEST",301),view),0);
  assert.equal(coverStart([...line("마플영어",202),...line("정규커리",301)],view),0);
  assert.equal(coverStart(line("마플영어 · 정규커리",33),view),0);
});
test("축소·확대와 기존 파란색 펜",()=>{
  assert.deepEqual([10,25,80,100,200,500].map(clampedZoom),[25,25,80,100,200,275]);
  assert.ok(samePen(defaultPen,{type:"ball",color:"#185196",width:2.8}));
  for(const invalid of [undefined,null,{...defaultPen,color:"red"},{...defaultPen,type:"bogus"},{...defaultPen,width:0}])assert.ok(!validPen(invalid));
});
test("기본 상하와 학생별 펜 설정 분리",()=>{
  const store=new Map();
  globalThis.localStorage={getItem:k=>store.get(k)};
  try{
    const a=readTools("a");
    assert.equal(a.direction,"vertical");
    store.set(a.key,JSON.stringify({direction:"horizontal",favorites:[defaultPen,{width:0}]}));
    assert.deepEqual(readTools("a").favorites,[defaultPen]);
    assert.equal(readTools("a").direction,"horizontal");
    assert.equal(readTools("b").direction,"vertical");
    assert.equal(readTools("b").favorites.length,0);
    store.set(a.key,"not json");
    assert.deepEqual(readTools("a"),a);
  }finally{delete globalThis.localStorage;}
});
test("단어별 여러 목록과 전체, 표기 차이",()=>{
  const folders={items:{[folderKey(" It's ")]:["a","b"]}};
  assert.ok(inFolder(folders,"a","IT’S"));
  assert.ok(inFolder(folders,"b","it's"));
  assert.equal(inFolder(folders,"c","it's"),false);
  assert.ok(inFolder(null,"","test"));
  assert.equal(inFolder(folders,"a","__proto__"),false);
});
