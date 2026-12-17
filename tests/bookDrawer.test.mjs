import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {lectureBooks, schoolPictures} from "../src/domain/bookDrawer.mjs";
import {bookPictures} from "../src/domain/bookPictures.mjs";

const source = await readFile(new URL("../src/domain/voca.jsx",import.meta.url),"utf8");
const code=source.replace(/"\.\/(bookDrawer|vocaCompletion)\.mjs"/g,
  (_,name)=>JSON.stringify(new URL("../src/domain/"+name+".mjs",import.meta.url).href));
const {studentShelf,guessVocaBooks}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const photo="data:image/webp;base64,QUJDRA==";
const name="워드마스터 수능 26개정";
const row={areaId:"vocab",bookId:"x",name,stage:5,coverThumb:photo};
const cfg={student:{assignedBooks:{vocab:["x"]}},drawer:[row]};
const pics=name=>bookPictures({name},"독해");

test("같은 ID의 옛 강의명으로 다른 판을 열지 않고 실제 다른 ID·숙제·검색은 보존한다",()=>{
  const old={areaId:"vocab",bookId:"x",subject:"워마 수능 22개정"};
  const mine={...cfg,studentVideos:[old]};
  assert.deepEqual(studentShelf(mine).ids,["wm_sn26"]);
  assert.deepEqual(studentShelf({...mine,studentVideos:[{...old,bookId:"y"}]}).ids,["wm_sn26","wm_sn"]);
  assert.deepEqual(studentShelf({...mine,taskVoca:{book:"wm_sn"},vocaExtraBook:"dv_core"}).ids,["wm_sn26","wm_sn","dv_core"]);
  assert.deepEqual(studentShelf({...mine,drawer:[]}).ids,["wm_sn"]);
  assert.deepEqual(studentShelf({...mine,studentVideos:[{subject:old.subject}]}).ids,["wm_sn26","wm_sn"]);
});

test("옛 교재명과 연도 표기는 숙제와 같은 워드마스터 판본으로 연결한다",()=>{
  for(const title of ["워마 수능 2000 2026","워드마스터 수능 2026년도 개정","Word Master 수능 2000 (26개정)","위마 2000 26년판"]){
    const shelf=studentShelf({...cfg,drawer:[{...row,name:title}]});
    assert.deepEqual(shelf.ids,["wm_sn26"]);
    assert.equal(shelf.pictures.wm_sn26.urls[0],photo);
  }
  assert.deepEqual(guessVocaBooks(null,[{subject:"워마 수능 2000 개정판"}]),["wm_sn"]);
  assert.deepEqual(guessVocaBooks(null,[{subject:"워마 수능 2000 2027"}]),[]);
  assert.deepEqual(guessVocaBooks(null,[{subject:"워마 수능 2022 / 2026"}]),[]);
});

test("개정 연도는 한 권씩 가르고 같은 제목의 연도 생략은 종전 규칙 유지",()=>{
  assert.deepEqual(guessVocaBooks(null,[{subject:name}]),["wm_sn26"]);
  assert.deepEqual(guessVocaBooks(null,[{subject:name},{subject:"워마 수능 2000"}]),["wm_sn26","wm_sn"]);
  assert.deepEqual(guessVocaBooks(null,[{subject:"워마 수능 22개정 26개정"}]),[]);
  assert.notDeepEqual(pics(name),pics("워드마스터 수능 22개정"));
});
test("강의 제목과 영역·ID가 일치하는 사진만 우선한다",()=>{
  const v={areaId:"vocab",bookId:"x",subject:name};
  const groups=lectureBooks([v,{...v,bookId:"y"},{...v,subject:"워드마스터 수능 22개정"},{...v,areaId:"reading"}],[row]);
  assert.equal(groups.size,4);
  assert.equal([...groups.values()].filter(g=>g.urls[0]===photo).length,1);
  assert.equal(lectureBooks([{subject:"__proto__"},{subject:"__all__"}]).size,2);
  assert.equal(lectureBooks([]).size,0);
});
test("연도·SE·권수·영문 단계가 다른 표지를 섞지 않는다",()=>{
  const red="마더텅 빨간책 2027 고3 30회";
  assert.notDeepEqual(pics(red),pics(red+" SE"));
  assert.deepEqual(pics(red.replace("2027","2026")+" SE"),[]);
  assert.notDeepEqual(pics("리딩그라피 3권"),pics("리딩그라피 4권"));
  assert.notDeepEqual(pics("천일문 베이직 A"),pics("천일문 베이직 E"));
  assert.notDeepEqual(pics("26년 고2 자이스토리"),pics("26년 고3 자이스토리"));
});
test("공용 진도표와 다른 학생 표지는 노출하지 않고 숙제·허용된 검색 이동 유지",()=>{
  const tree={lanes:[{nodes:[{name:"워마 수능 22개정"},row]}]};
  const mine=studentShelf({...cfg,progressTree:tree,vocaExtraBook:"vocabible"});
  assert.deepEqual(mine.ids,["wm_sn26"]);
  assert.equal(mine.pictures.wm_sn26.urls[0],photo);
  assert.equal(mine.pictures.wm_sn26.stage,"4단계");
  assert.deepEqual(studentShelf({...cfg,taskVoca:{book:"ve_ess"},vocaExtraBook:"dv_pro"}).ids,["wm_sn26","ve_ess","dv_pro"]);
  assert.deepEqual(studentShelf({...cfg,drawer:[],progressTree:tree}).ids,["wm_sn26"]);
  assert.deepEqual(studentShelf({...cfg,drawer:[]}).ids,["toeic_hk"]);
  assert.deepEqual(studentShelf({}).ids,[]);
});
test("교과서도 배정한 책만 후보로 사용한다",()=>{
  const s={assignedBooks:{naesin_textbook:["x"]}};
  const b={...row,areaId:"naesin_textbook",name:"중2-동아-윤정미"};
  const result=schoolPictures(s,[b,{...b,bookId:"z"},row]);
  assert.equal(result.length,1);
  assert.equal(result[0].urls[0],photo);
  assert.match(result[0].urls[1],/26315/);
});
