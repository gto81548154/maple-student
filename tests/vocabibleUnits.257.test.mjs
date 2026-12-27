// 보카바이블 B권 단원 이름: 마플보카와 단어 검색이 같은 이름을 쓰는지
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
const read=p=>readFile(new URL(p,import.meta.url),"utf8");
test("62~157 이름이 두 곳에서 같다",async()=>{
  const html=await read("../public/voca.html"),jsx=await read("../src/domain/voca.jsx");
  const a=new Function("return "+html.match(/const VB_UNIT_NAMES = (\(\(\) => \{[\s\S]*?\n\}\)\(\));/)[1])();
  const b=new Function("return ("+jsx.match(/const vbUnitNames = (\(\) => \{[\s\S]*?\n\});/)[1]+")()")();
  assert.deepEqual(a,b);
  assert.equal(Object.keys(a).length,96);
  assert.deepEqual([a[62],a[101],a[102],a[110],a[137],a[138],a[157],a[61],a[158]],["어원 DAY 01","어원 DAY 40","숙어 DAY 01","숙어 DAY 11","숙어 DAY 38","테마 DAY 01","테마 DAY 20",undefined,undefined]);
});
