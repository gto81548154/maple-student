import test from "node:test";
import assert from "node:assert/strict";
import {regularTask, matchesVocaLine, matchesVocaTask, badgeRecord} from "../src/domain/vocaCompletion.mjs";

const title="단어-워드마스터-수능2000-26개정";
const line=(units,book=title)=>book+" DAY "+units+" 앱 단어 통과";
const rec={b:"wm_sn26",l:[4,5,6],k:"test",late:false};
const task={book:rec.b,lecs:rec.l};

test("수능 26개정과 22개정은 50개 DAY 모두 따로 판정한다",()=>{
  for (let d=1;d<=50;d++) {
    const entry={...rec,l:[d]};
    const legacy=line(d,"단어-워드마스터-수능");
    assert.ok(matchesVocaLine(entry,line(d)));
    assert.ok(!matchesVocaLine(entry,legacy));
    assert.ok(matchesVocaLine({...entry,b:"wm_sn"},legacy));
    assert.ok(!matchesVocaLine({...entry,b:"wm_sn"},line(d)));
  }
});
test("교재명·개정 연도·수업 회차는 DAY가 아니다",()=>{
  for(const book of [title,"단어-워마-수능-26개정","워드마스터 수능 2000 (2026년도 개정판)","워마 수능 26개정","수능2000 2026"]) {
    assert.deepEqual(regularTask(line("04~06",book)),task);
    assert.deepEqual(regularTask(book+" 4 5 6 앱 단어 통과"),task);
  }
  assert.deepEqual(regularTask("2차-단어-워마-수능-26개정 DAY 4,5,6 앱 단어 통과 → 수업-다른 책 9"),task);
  assert.deepEqual(regularTask("단어-워마-수능 DAY 26 앱 단어 통과"),{book:"wm_sn",lecs:[26]});
  assert.deepEqual(regularTask("워마 수능 22개정 DAY 26 앱 단어 통과"),{book:"wm_sn",lecs:[26]});
  assert.deepEqual(regularTask(line("22")), {book:"wm_sn26",lecs:[22]});
});
test("순서·중복·여러 표기 허용, 일부·다른 범위와 초과 범위는 거절",()=>{
  for (const r of ["4 5 6","6, 4, 5","4~6","4 - 6","04 ~ 06","4·5·6","4–6","4 5 6 6","4~6 (12/17까지)","4~6 2회독 10개","4~DAY 6","4~6 (p.24–33)","4~6 (12월 17일 까지)"]) {
    assert.ok(matchesVocaLine(rec,line(r)),r);
  }
  assert.ok(matchesVocaLine({...rec,l:["06",4,5,4]},line("4~6")));
  for(const l of [[4],[4,6],[3,4,5,6],[4,5,6,7],[25],[],null,["x",4,5,6],[4,5.5,6],["",4,5,6],[4,5,6,0]]) {
    assert.ok(!matchesVocaLine({...rec,l},line("4~6")));
  }
  for (const units of ["4 5","4~7","6~4","4, 5, 6, 52","0","","4~","4, 5, 6, 0","4~6~8","4~6~6"]) {
    assert.ok(!matchesVocaLine(rec,line(units)),units);
  }
});
test("선별 완료·기록 없음·숙제 이외의 문구는 단어 통과로 세지 않는다",()=>{
  for(const r of [null,{}, {...rec,k:"pick"}, {...rec,b:"wm_hi"}, {...rec,b:""}, {...rec,k:"other"}]) assert.ok(!matchesVocaLine(r,line("4~6")));
  assert.ok(matchesVocaLine({...rec,k:undefined},line("4~6")));
  assert.ok(!matchesVocaLine(rec,title+" DAY 4~6 단어 TEST"));
  assert.ok(!matchesVocaLine(rec,"앱 단어 통과"));
  assert.ok(!matchesVocaTask(rec,null));
  assert.ok(!matchesVocaLine(rec,"내신-교과서 5과 앱 단어 통과"));
  assert.ok(matchesVocaLine({b:"ns_test",k:"test",l:[13]},"내신-교과서 5과 앱 단어 통과"));
});
test("다른 정규 교재와 UNIT도 교재별로 판정",()=>{
  for (const [book,id] of [["어휘끝 중등필수","ve_ess"],["단어-어휘끝-고난도","ve_adv"],["워드마스터 고등 Basic","wm_basic"],["단어-워드마스터-하이스트","wm_hi"],["더블보카 Core","dv_core"],["더블보카 프로","dv_pro"]]){
    const text=book+" UNIT 4~6 앱단어 통과";
    assert.ok(matchesVocaLine({...rec,b:id},text),book);
    assert.ok(!matchesVocaLine(rec,text));
  }
});
test("완료 배지는 ①의 모든 지정 범위와 맞아야 하고 ②의 다른 범위로 대체하지 않는다",()=>{
  const steps=[{sourceKey:"step1",items:[{text:line("4~6")}]},{sourceKey:"step2",items:[{text:line("9").replace("앱 단어 통과","단어 TEST")}]}];
  assert.equal(badgeRecord(rec,steps),rec);
  assert.equal(badgeRecord({...rec,l:[9]},steps),null);
  steps[0].items.push({text:line("4~6","워마 수능 22개정")});
  assert.equal(badgeRecord(rec,steps),null);
});

// 이 모듈은 확장자만 jsx다. Node가 읽을 수 있도록 상대 경로를 절대 주소로 연결한다.
test("학생앱은 ①의 앱 단어만 숙제로 읽고 ② 종이 시험이나 일반 암기 줄을 대신 쓰지 않는다",async()=>{
  const {readFile}=await import("node:fs/promises");
  const src=await readFile(new URL("../src/domain/voca.jsx",import.meta.url),"utf8");
  const code=src.replace("./vocaCompletion.mjs",new URL("../src/domain/vocaCompletion.mjs",import.meta.url).href)
    .replace("./bookDrawer.mjs",new URL("../src/domain/bookDrawer.mjs",import.meta.url).href);
  const {findTaskVocaRange,findTaskVocaAssignment,buildVocaAliasIndex}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
  const aliases=buildVocaAliasIndex({lanes:[{nodes:[{name:title,alias:"단어-워마-수능-26개정"}]}]});
  const exam={_sourceStep:"step2",type:"ac",text:"단어-워마-수능 DAY 8 단어 TEST"};
  const hw={_sourceStep:"step1",type:"hw",text:line("4~6")};
  assert.deepEqual(findTaskVocaRange([exam,hw],aliases),task);
  assert.deepEqual(findTaskVocaRange([hw],aliases),task);
  assert.equal(findTaskVocaRange([{...hw,text:line("4~6~6")},exam],aliases),null);
  assert.equal(findTaskVocaAssignment([exam,hw],aliases).source,hw);
  for(const items of [[exam],[{...exam,text:hw.text}],[{...exam,text:"내신 5과 앱 단어 통과"}],
    [{...hw,text:"단어-워마-수능 DAY 3 외우기"},exam],[{...hw,text:"독해 숙제"},exam],
    [{...hw,text:"단어-워마-수능-26개정 DAY 5 뜻 써 오기"}]]){
    assert.deepEqual(findTaskVocaAssignment(items,aliases),{task:null});
  }
  assert.deepEqual(findTaskVocaRange([{...hw,text:"내신-교과서 5~6과 앱 단어 통과"}],aliases),{ns:true,lessons:[5,6]});
});
