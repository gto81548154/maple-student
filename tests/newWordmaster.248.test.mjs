// 워마 새 7권: 이름 알아보기, 책장·검색에 누구에게 보이는지
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {NEW_WORDMASTER_IDS, matchesVocaTask, regularTask, wordmasterBook} from "../src/domain/vocaCompletion.mjs";

const at=name=>JSON.stringify(new URL("../src/domain/"+name,import.meta.url).href);
const load=async(name,map)=>{
  let code=await readFile(new URL("../src/domain/"+name,import.meta.url),"utf8");
  for(const [from,to] of map)code=code.replaceAll(JSON.stringify("./"+from),to);
  return "data:text/javascript;base64,"+Buffer.from(code).toString("base64");
};
const vocaUrl=await load("voca.jsx",[["bookDrawer.mjs",at("bookDrawer.mjs")],["vocaCompletion.mjs",at("vocaCompletion.mjs")]]);
const {studentShelf,vocaBookForTitle,vocaFullLabel,vocaShortLabel,vocaUnitLabel}=await import(vocaUrl);
const {searchBooks,SEARCH_REGULAR_BOOKS}=await import(await load("wordSearch.jsx",[["voca.jsx",JSON.stringify(vocaUrl)],["vocaCompletion.mjs",at("vocaCompletion.mjs")]]));
const html=await readFile(new URL("../public/voca.html",import.meta.url),"utf8");

const NAMES={
  wm_mb:["단어-워드마스터-중등-BASIC-26개정","워마 중등 베이직","워드마스터(26개정) 중등 BASIC"],
  wm_ms:["단어-워드마스터-중등-실력-26개정","워마-중등-실력"],
  wm_mh:["단어-워드마스터-중등-고난도-26개정","워마 중등 고난도","워드마스터 중학 고난도"],
  wm_idiom:["단어-워드마스터-고등-숙어-1000","워마 숙어"],
  wm_ety:["단어-워드마스터-고등-어원","워드마스터 고등 어원편"],
  wm_comp:["단어-워드마스터-고등-COMPLETE-25개정","Word Master 고등 COMPLETE","워마 컴플리트"],
  wm_ebs:["단어-워드마스터-EBS-파이널-1200","워드마스터 수능 EBS 파이널"],
};
const OLD={"워드마스터 고등 Basic":"wm_basic","단어-워마-베이":"","워마 수능 2000":"wm_sn","단어-워드마스터-수능-26개정":"wm_sn26","워드마스터 하이스트":"wm_hi",
  "어휘끝 중등 필수":"ve_ess","단어-어휘끝-고난도":"ve_adv","어휘끝 어원편":"ve_ety","더블보카 Core":"dv_core","더블보카 Pro":"dv_pro"};

test("새 7권의 이름과 숙제 줄은 그 책으로만 읽는다",()=>{
  assert.deepEqual(Object.keys(NAMES),NEW_WORDMASTER_IDS);
  for(const [id,names] of Object.entries(NAMES))for(const name of names){
    assert.equal(vocaBookForTitle(name),id,name);
    for(const line of [name+" DAY 3 4 앱 단어 통과",name+" 3, 4 앱 단어 통과"])assert.deepEqual(regularTask(line),{book:id,lecs:[3,4]},line);
    assert.ok(vocaFullLabel(id)&&vocaShortLabel(id)!=="단어장"&&vocaUnitLabel(id,3)==="DAY 3",id);
  }
  assert.equal(regularTask("워드마스터 EBS 파이널 1200 DAY 31 앱 단어"),null);
  assert.deepEqual(regularTask("워드마스터 고등 숙어 1000 DAY 50 앱 단어"),{book:"wm_idiom",lecs:[50]});
  assert.ok(matchesVocaTask({b:"wm_mh",l:[3]},regularTask("워마 중등 고난도 3 앱 단어")));
  assert.ok(!matchesVocaTask({b:"ve_adv",l:[3]},regularTask("워마 중등 고난도 3 앱 단어")));
});

test("옛 책은 전과 같고, 다른 판이나 여러 책이 섞인 줄은 짐작하지 않는다",()=>{
  for(const [name,id] of Object.entries(OLD)){assert.equal(vocaBookForTitle(name),id,name);assert.equal(wordmasterBook(name),null,name);}
  assert.equal(wordmasterBook("워마 수능 3 4 / 숙어 정리 TEST"),null);
  for(const text of ["워드마스터 중등 BASIC 22개정","워드마스터 고등 실력","워마 수능 3 / 워마 숙어 4","워마 숙어 4 / 어휘끝 필수 3"]){
    assert.equal(wordmasterBook(text),"",text);assert.equal(regularTask(text+" 앱 단어"),null,text);assert.equal(vocaBookForTitle(text),"",text);
  }
  assert.equal(regularTask("워마 중등 BASIC 22개정 3 앱 단어",[{book:"wm_mb",key:"워마중등basic"}]),null);
});

test("배정·숙제·자기 강의가 있을 때만 새 책이 책장에 들어간다",()=>{
  const name="단어-워드마스터-중등-실력-26개정",node={areaId:"vocab",bookId:"n",name};
  const tree={lanes:[{nodes:[{name:"단어-워드마스터-고등베이직"},node]}]};
  assert.deepEqual(studentShelf({}).ids,[]);assert.equal(studentShelf({}).plus,"");
  assert.deepEqual(studentShelf({progressTree:tree}).ids.filter(id=>NEW_WORDMASTER_IDS.includes(id)),[]);
  assert.deepEqual(studentShelf({student:{assignedBooks:{vocab:["n"]}},drawer:[node],progressTree:tree}).ids,["wm_ms"]);
  assert.deepEqual(studentShelf({student:{assignedBooks:{vocab:["b"]}},drawer:[{areaId:"vocab",bookId:"b",name:"워마 하이스트"}],taskVoca:{book:"wm_ety"}}).ids,["wm_hi","wm_ety"]);
  assert.ok(studentShelf({progressTree:tree,studentVideos:[{subject:"워드마스터 중등 실력"}]}).ids.includes("wm_ms"));
  const open=studentShelf({taskVoca:{book:"wm_ety"}});
  assert.deepEqual(open.ids,[]);assert.equal(open.plus,"wm_ety");assert.ok(open.pictures.wm_ety&&open.pictures.wm_hi&&!open.pictures.wm_mb);
  assert.equal(studentShelf({taskVoca:{book:"wm_hi"}}).plus,"");
});

test("단어 검색은 배우는 책만 더 받는다",()=>{
  assert.deepEqual(searchBooks([]),SEARCH_REGULAR_BOOKS);
  assert.deepEqual(searchBooks(["wm_hi","wm_ety"]),[...SEARCH_REGULAR_BOOKS,"wm_ety"]);
  assert.ok(!SEARCH_REGULAR_BOOKS.some(id=>NEW_WORDMASTER_IDS.includes(id)));
});

test("마플보카 책장의 책 이름과 번호가 학생앱과 같다",()=>{
  for(const id of NEW_WORDMASTER_IDS){
    const row=new RegExp("\\{ id:'"+id+"',\\s+title:'([^']+)'.*own:true \\}").exec(html);
    assert.equal(row?.[1],vocaFullLabel(id));
  }
  assert.equal((html.match(/own:true \}/g)||[]).length,8);   // 새 7권 + 보카바이블 B권
});
