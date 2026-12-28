// 보카바이블 A권·B권: 이름 알아보기, 누구에게 보이는지, 단원 이름이 마플보카와 학생앱에서 같은지
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";

const at=name=>JSON.stringify(new URL("../src/domain/"+name,import.meta.url).href);
const load=async(name,map)=>{
  let code=await readFile(new URL("../src/domain/"+name,import.meta.url),"utf8");
  for(const [from,to] of map)code=code.replaceAll(JSON.stringify("./"+from),to);
  return "data:text/javascript;base64,"+Buffer.from(code).toString("base64");
};
const vocaUrl=await load("voca.jsx",[["bookDrawer.mjs",at("bookDrawer.mjs")],["vocaCompletion.mjs",at("vocaCompletion.mjs")]]);
const {studentShelf,vocaBookForTitle,vocaFullLabel,vocaUnitLabel,VOCA_UNIT_NAMES}=await import(vocaUrl);
const {searchBooks,SEARCH_REGULAR_BOOKS}=await import(await load("wordSearch.jsx",[["voca.jsx",JSON.stringify(vocaUrl)],["vocaCompletion.mjs",at("vocaCompletion.mjs")]]));
const html=await readFile(new URL("../public/voca.html",import.meta.url),"utf8");

test("책 이름을 A권과 B권으로 가른다",()=>{
  for(const name of ["보카바이블","단어-보카바이블","보카바이블 A·B","단어-보카바이블-AB","보카바이블 A권","단어-보카바이블-A권","보카바이블 A"])assert.equal(vocaBookForTitle(name),"vocabible",name);
  for(const name of ["보카바이블 B권","단어-보카바이블-B권","보카바이블 B","단어 보카바이블 b"])assert.equal(vocaBookForTitle(name),"vocabible_b",name);
  assert.equal(vocaBookForTitle("보카바이블 C권"),"");
});

test("B권은 배정한 학생에게만 보인다",()=>{
  const shelf=(name,more={})=>studentShelf({student:{assignedBooks:{vocab:["v"]}},drawer:[{areaId:"vocab",bookId:"v",name}],...more}).ids;
  assert.deepEqual(shelf("단어-보카바이블-B권"),["vocabible_b"]);
  assert.deepEqual(shelf("단어-보카바이블-A권"),["vocabible"]);
  assert.deepEqual(shelf("보카바이블"),["vocabible"]);
  assert.deepEqual(shelf("보카바이블 A·B"),["vocabible","vocabible_b"]);
  // 검색으로 연 책이나 전체 진도표는 배정이 아니다.
  assert.deepEqual(shelf("워마 하이스트",{vocaExtraBook:"vocabible_b"}),["wm_hi"]);
  const open=studentShelf({progressTree:{lanes:[{nodes:[{name:"워마 하이스트"},{name:"보카바이블 B권"}]}]}});
  assert.ok(!open.ids.includes("vocabible_b")&&!open.plus&&!open.pictures.vocabible_b);
  assert.ok(!SEARCH_REGULAR_BOOKS.includes("vocabible_b"));
  assert.ok(searchBooks(["vocabible_b"]).includes("vocabible_b")&&!searchBooks(["vocabible"]).includes("vocabible_b"));
});

test("책 이름과 단원 이름이 마플보카와 학생앱에서 같다",()=>{
  for(const id of ["vocabible","vocabible_b"])assert.equal(new RegExp("\\{ id:'"+id+"', title:'([^']+)'").exec(html)?.[1],vocaFullLabel(id));
  const names=new Function(html.match(/const VB_B_UNITS = [\s\S]*?\nconst UNIT_NAMES = [\s\S]*?\)\) \};/)[0]+" return UNIT_NAMES;")();
  assert.deepEqual(names.vocabible_b,VOCA_UNIT_NAMES.vocabible_b);
  assert.deepEqual(names.vocabible,VOCA_UNIT_NAMES.vocabible);
  assert.equal(Object.keys(names.vocabible_b).length,96);
  assert.deepEqual([1,40,41,49,76,77,96].map(n=>vocaUnitLabel("vocabible_b",n)),["어원 DAY 01","어원 DAY 40","숙어 DAY 01","숙어 DAY 11","숙어 DAY 38","테마 DAY 01","테마 DAY 20"]);
  assert.deepEqual([61,62,157].map(n=>vocaUnitLabel("vocabible",n)),["강 61","어원 DAY 01","테마 DAY 20"]);
});
