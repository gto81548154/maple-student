import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { planHome, practiceList } from "../src/screens/home/homePlan.mjs";
import { isReviewWord, isWeeklyReviewWord } from "../src/domain/vocabReview.mjs";

const line = Object.freeze({text:"단어-워마-수능 DAY 12 앱 단어 통과"});
const plan = opts => planHome({
  paper:[line], vocaSource:line, vocab:true, today:true,
  checked:x=>!!x.done, failed:x=>!!x.failed, videos:[], phonics:[], ...opts
});
const kinds = p => p.tasks.map(t=>t.kind);

test("정규·내신 앱 TEST를 만든 줄만 합치고 다른 범위와 별도 숙제를 남긴다",()=>{
  for (const text of [line.text,"내신-교과서 5~6과 → 앱 단어 통과","어휘끝 필수 UNIT 4~6 앱단어 TEST"]){
    const source = {text}, other = {text:"단어-워마-수능 DAY 13 앱 단어 통과"}, done = {done:true};
    const p = plan({paper:[source,other,done],vocaSource:source});
    assert.deepEqual(kinds(p),["vocab","paper"]);
    assert.equal(p.tasks[1].item,other);
    assert.equal(p.pending,1);
    assert.deepEqual(p.done,[done]);
    assert.equal(p.countable,p.pending+p.done.length);
  }
});

test("같은 문구만으로 합치지 않고 추가 필기·제출 지시를 보존한다",()=>{
  assert.deepEqual(kinds(plan({vocaSource:{...line}})),["vocab","paper"]);
  for (const text of [line.text+" + 오답 2번 쓰기","단어 뜻 써 오기","필기 제출 → "+line.text,"문법 7쪽 풀기, "+line.text]){
    const item = {text};
    assert.deepEqual(kinds(plan({paper:[item],vocaSource:item})),["vocab","paper"]);
  }
});

test("앱 재시에는 사유를 찾을 원문이 남고 다른 재시와 오답 순서를 유지한다",()=>{
  const retry = {...line,failed:true,done:true};
  const p = plan({review:true,paper:[retry,{failed:true}],vocaSource:retry});
  assert.deepEqual(kinds(p),["review","vocab","redo"]);
  assert.equal(p.tasks[1].item,retry);
  assert.equal(p.tasks[1].retry,true);
  assert.equal(p.countable,0);
});

test("앱 시험을 띄우지 않는 경우 선생님이 정한 미완료·재시·완료를 바꾸지 않는다",()=>{
  assert.deepEqual(kinds(plan({vocab:false})),["paper"]);
  for (const item of [{...line,failed:true},{...line,done:true}]){
    const p = plan({vocab:false,paper:[item],vocaSource:item});
    assert.deepEqual(kinds(p),item.failed?["redo"]:[]);
    assert.equal(p.done.length,item.done?1:0);
  }
});

test("오답의 빈 항목은 무시하고 유효한 단어와 원래 자료를 보존한다",()=>{
  const word = {word:"one", correctAnswers:["하나"]};
  const words = [null,word,{...word,status:"archived"},false,{}, {correctAnswers:[]}];
  const before = structuredClone(words);
  assert.deepEqual(words.filter(isReviewWord),[word]);
  assert.deepEqual(practiceList({dec:{words}}),[word]);
  assert.deepEqual(words,before);
});

// JSX 문법을 쓰지 않는 세 모듈의 상대 경로를 Node에서 읽을 수 있게 연결한다.
async function domain(name, dep) {
  let src = await readFile(new URL("../src/domain/"+name+".jsx",import.meta.url),"utf8");
  if (dep) src=src.replace("./"+dep.name+".jsx",()=>dep.url);
  return {name,url:"data:text/javascript;base64,"+Buffer.from(src).toString("base64")};
}
test("교재 이름만 쓴 줄이 있어도 지정한 강의가 첫 화면과 강의 탭에서 우선한다",async()=>{
  const video = await domain("videoMatch",await domain("todo",await domain("time")));
  const {buildVideoPickerV2} = await import(video.url);
  const list = [1,4,7].map(i=>({id:i,title:"문법기초 "+i+"강",subject:"문법기초"}));
  const pick = (...lines) => buildVideoPickerV2(null,lines.map(text=>({text})),list);
  const vague="문법기초 수강", exact="문법기초 4강 수강";
  for (const lines of [[vague,exact],[exact,vague],[exact,exact]]){
    const p=pick(...lines);
    assert.equal(p.main.video.id,4);
    assert.deepEqual(p.tasks.map(v=>v.id),[4]);
  }
  assert.deepEqual(pick(vague,"문법기초 7강 수강",exact).tasks.map(v=>v.id),[4,7]);
  assert.equal(pick(vague).main.video.id,1);
});

test("월별 TEST에는 수업실과 채점 단어가 함께 보이고 주간 경고에는 실제 오답만 센다",()=>{
  const graded={status:"active",correctAnswers:["생각하다"]};
  const checked={...graded,saveSource:"classroom",wrongCount:0};
  const words=[checked,graded,{...checked,status:"passed"},{...graded,status:"archived"},{...graded,correctAnswers:[]}];
  assert.deepEqual(words.filter(isReviewWord),[checked,graded]);
  assert.deepEqual(words.filter(isWeeklyReviewWord),[graded]);
  assert.equal(isWeeklyReviewWord({...checked,saveSource:"auto_wrong",wrongCount:1}),true);
});
