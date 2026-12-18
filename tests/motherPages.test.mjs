import assert from "node:assert/strict";
import {test} from "node:test";
import {motherPages,pageOf} from "../src/screens/books/motherPages.mjs";

for(const reading of [false,true]){
  test(reading?"독해는 2~3쪽 중 18번부터":"듣기 포함은 한 쪽, 두 쪽씩, 마지막 한 쪽 순서",()=>{
    const spreads=motherPages(45,reading);
    const expected=[["1쪽",1,12],["2~3쪽",reading?18:13,24],["4~5쪽",25,32],["6~7쪽",33,40],["8쪽",41,45]];
    assert.deepEqual(spreads.map(s=>[s.label,s.start,s.end]),expected.slice(reading?1:0));
    const first=reading?18:1;
    const ids=[];
    spreads.forEach((s,i)=>{
      for(const {start,end} of s.parts){
        for(let n=start;n<=end;n++){
          ids.push(n);
          assert.equal(pageOf(spreads,n),i);
        }
      }
    });
    assert.deepEqual(ids,Array.from({length:46-first},(_,i)=>i+first));
    assert.equal(pageOf(spreads,first-1),spreads.length);
    assert.deepEqual(spreads[reading?0:1].parts,[{page:2,start:reading?18:13,end:20},{page:3,start:21,end:24}]);
  });
}
test("미니 교재 문제 수 유지",()=>{
  for(const count of [8,12]){
    const pages=motherPages(count,false);
    assert.deepEqual(pages.map(s=>[s.start,s.end]),count===8?[[1,8]]:[[1,8],[9,12]]);
    assert.equal(pageOf(pages,count),pages.length-1);
  }
});
