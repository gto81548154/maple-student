import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../public/voca.html',import.meta.url),'utf8');
function part(a,b){
  const i=html.indexOf(a),j=html.indexOf(b,i);
  assert(i>=0&&j>i,a);
  return html.slice(i,j);
}
const load=()=>runInNewContext('let S={round:1,words:{}};'+part('const W =','const newLayerState')+
  part('const ENDINGS =','/* ───────── TTS')+'({grade,S,W,WRITTEN_REVIEW})');
// 271 검토표에서 가져온 원문에만 적용되는지 각 카드마다 정답과 반례를 확인한다.
const cases=[
  [1401052,'incardinate','사제, 추기경에 임명하다','사제로 임명하다','사제'],
  [1401053,'delegate/deputize','대표자, 대리인으로 임명하다','대표자로 임명하다','대표자'],
  [3801036,'An eye for an eye; a tooth for a tooth.','눈에는 눈, 이에는 이(같은 방법에 의한 보복)','당한 대로 갚다','눈에는 눈'],
  [10101075,'sidebar','(배심원을 제외한) 판사, 검사와 변호사 사이의 협의','판사와 변호사의 비공개 협의','판사'],
  [10901016,'for one thing ~, for another ~','첫째로는 ~이고, 그 다음으로는 ~이다.','첫째로, 둘째로','첫째로'],
  [11001035,'This granted, what next?','이것은 그렇다 치고, 다음은 어떤가?','그렇다 치고 다음은?','다음은 어떤가'],
  [12101006,'Good job!','〈구어〉 잘했어, 애썼어!','잘했어!','구어'],
  [13901025,'see','책, 신문, TV를 보다','보다','신문'],
  [14201030,'stupor','약이나 음주, 충격 등으로 멍한 상태','멍한 상태','약이나 음주','k2'],
  [14501049,'refit','배 등을 수리, 개장하다','배를 수리하다','배 등을 수리'],
  [14501130,'food','먹거리, 음식의 가장 보편적인 말','음식','음식의 가장 보편적인 말'],
  [14601091,'cost','주로 물건의 생산, 유지에 들어가는 비용 → 원가','생산비','주로 물건의 생산'],
  [14701005,'profession','변호사, 의사 등 대체로 전문직','전문직','변호사'],
  [14701007,'business','실업, 상업 등 영리를 추구하는 직업','사업','실업'],
  [14701030,'wage','시급, 일당, 주급 등 기간 단위로 지급하거나 육체 노동의 대가로 지급되는 임금','임금','일당'],
  [14701036,'skilled','경험이나 지식, 능력을 가지고 있는','숙련된','경험이나 지식'],
  [14901018,'profess','개인의 감정, 신념 등을 고백[공언]하다','공언하다','개인의 감정'],
  [15601043,'mile','약1,609m','약 1.6 km','609m'],
  [4002,'not A; instead, B','대신, B','A가 아니라 B','B',1],
  [9201053,'protein','5대 영양소: 단백질','단백질','5대 영양소'],
  [14401090,'rent','be rent asunder: 산산조각이 나다','산산조각이 나다','be rent asunder','k2'],
  [4001019,'drone','(꿀벌의)수벌→게으름뱅이','수벌에 빗댄 게으름뱅이','빈둥거리는','k2']
];
const fixture=([id,w,raw,,,sid='k1'])=>({id,w,senses:[{sid,m:[raw]}]});
test('272 쉼표 19칸과 기호 4묶음은 한 장이 겹친다. 22장의 새 답이 의도한 번호에만 맞는다',()=>{
  const {grade,WRITTEN_REVIEW}=load();
  assert.equal(WRITTEN_REVIEW.size,22);
  assert.equal(new Set(cases.map(c=>c[0])).size,22);
  for(const c of cases){
    const word=fixture(c),raw=JSON.stringify(word);
    const [,,,yes,no,sid='k1']=c;
    for(const a of [yes,...WRITTEN_REVIEW.get(word.id)[3]]){
      const r=grade(word,a);
      assert(r.ok&&r.sid===sid,word.w+' / '+a);
    }
    assert(!grade(word,no).ok,word.w+' / '+no);
    assert.equal(JSON.stringify(word),raw);
  }
});
test('272 카드 번호, 영어, 뜻 번호, 원문 중 하나라도 달라지면 새 답을 적용하지 않는다',()=>{
  const {grade}=load();
  for(const c of cases){
    const w=fixture(c),s=w.senses[0];
    for(const override of [{id:-1},{w:'other'},{senses:[{...s,sid:'k99'}]},{senses:[{...s,m:['다른 뜻']}]}]){
      assert(!grade({...w,...override},c[3]).ok,w.w);
    }
  }
});
test('272 mile에서 소수점과 천 단위 쉼표를 구별하고 단위가 있어야 한다',()=>{
  const {grade}=load(),w=fixture(cases.find(c=>c[1]==='mile'));
  for(const a of ['약1,609m','약 1609 m','1,609미터','1.609 km','약 1.6킬로미터','1.609344km','1,609.344 m']){
    assert(grade(w,a).ok,a);
  }
  for(const a of ['약1','609m','1609','1.609m','약1.609m','1.609미터','16km','1,6km','1609km','160,9m','1609.344km']){
    assert(!grade(w,a).ok,a);
  }
});
test('272 drone, rent의 짧은 답은 사용한 뜻을 건너뛰어 다른 번호가 되지 않는다',()=>{
  for(const [word,first,answer] of [['drone',['수벌','게으름뱅이'],'수벌처럼 일하지 않는 사람'],['rent',['찢어진 틈'],'산산조각 나다']]){
    const {grade,S,W}=load(),w=fixture(cases.find(c=>c[1]===word));
    w.senses.unshift({sid:'k1',m:first});
    W(w.id).u.k1=1;
    for(const a of first)assert.equal(grade(w,a).sid,'k1');
    S.round=3;
    for(const a of first){
      const r=grade(w,a);
      assert(!r.ok&&r.sid==='k1'&&r.prevRound===1);
    }
    assert.equal(grade(w,answer).sid,'k2');
    W(w.id).u={k2:1};
    const used=grade(w,answer);
    assert(!used.ok&&used.sid==='k2'&&used.prevRound===1);
    W(w.id).u.k1=2;
    assert(grade(w,answer).ok);
  }
});
