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
const core=part('const W =','const newLayerState')+part('const ENDINGS =','/* ───────── TTS');
const card=(w,...groups)=>({id:1,w,senses:groups.map((m,i)=>({sid:'k'+(i+1),m:[m].flat()}))});
const load=()=>runInNewContext(
  'let S={round:1,words:{}};'+core+'({grade,S,W,writtenParts,senseUsable,writtenPool})'
);
const check=(word,yes,no=[])=>{
  const {grade}=load(),original=JSON.stringify(word);
  for(const a of yes){
    const r=grade(word,a);
    assert(r.ok && r.sid==='k1',word.w+' / '+a);
  }
  for(const a of no)assert(!grade(word,a).ok,word.w+' / '+a);
  assert.equal(JSON.stringify(word),original);
};

test('273 소수점의 위치를 유지해 원문과 기호를 뺀 짧은 답 모두 채점한다',()=>{
  check(card('feet','30.48cm'),['30.48cm','30.48 cm.','30．48cm'],['3048cm','304.8cm','30,48cm']);
  check(card('yard',['0.914m','3feet','많은 양']),['0.914m','3feet','많은 양'],['0914m','0.0914m','0.91.4m']);
  check(card('quart','<미> 약 0.95리터, <영> 약 1.14리터'),['약0.95리터','약1.14리터'],['약095리터','약114리터']);
});
test('273 마침표는 뜻으로 세지 않는다. 유효한 번호만 소진한 뒤에는 처음부터 재사용한다',()=>{
  const {S,W,grade,writtenPool,senseUsable}=load();
  S.round=3;
  const w=card("We're almost there.",'거의 다 왔어','.');
  W(w.id).u.k1=1;
  assert.deepEqual([...writtenPool(w).pool],[0]);
  assert(senseUsable(w,0)&&!senseUsable(w,1));
  assert(grade(w,'거의 다 왔어').ok&&!grade(w,'.').ok);
  const multi=card('two','하나','.','둘, 두번째');
  assert.deepEqual([...writtenPool(multi).pool],[2]);
  assert.equal(grade(multi,'하나').prevRound,1);
  assert.equal(grade(multi,'두번째').senseIdx,2);
  W(w.id).u.k3=2;
  assert.deepEqual([...writtenPool(multi).pool],[0,2]);
  assert(grade(multi,'하나').ok&&grade(multi,'둘').ok);
  assert(!grade(card('empty'),'').ok);
});
test('271 낱개, 통째, 쌍반점, 꺾쇠, 화살표 양쪽과 마침표',()=>{
  check(card('insane','제정신이 아닌, 미친'),['제정신이 아닌','미친','제정신이 아닌 미친','제정신이 아닌, 미친'],['제정신','미']);
  check(card('bond','접착제; (pl.) 속박'),['접착제','속박','접착제 속박'],['pl','접착']);
  check(card('benison','<고어> 축복'),['축복'],['고어']);
  check(card('colloquial','〈구어〉 엉덩이'),['엉덩이'],['구어']);
  check(card('voluntary','강제 당하지 않은 → 자발적인'),['강제 당하지 않은','자발적인']);
  check(card('sample','둘째->셋째；넷째，다섯째'),['둘째','셋째','넷째','다섯째']);
  check(card('keep','(약속 등을)지키다. 고수하다'),['지키다','약속 등을 지키다','고수하다'],['약속','등을']);
  check(card('case','추적; 추격, 실행'),['추적','추격','추적; 추격','실행']);
});
test('271 전체 답이 먼저다. 다 쓸 때까지 같은 번호로 다른 회독을 통과하지 못한다',()=>{
  const {grade,S,W}=load();
  const word=card('right','옳은, 정확한',['권리','정확']);
  assert.equal(grade(word,'정확한').sid,'k2');
  W(word.id).u.k2=1;
  S.round=2;assert(grade(word,'정확한').ok);
  S.round=3;
  const used=grade(word,'정확한');
  assert.equal(used.sid,'k2');assert.equal(used.prevRound,1);assert(!used.ok);
  assert.equal(grade(word,'옳은').sid,'k1');
  W(word.id).u.k1=2;
  assert(grade(word,'정확한').ok);
});
test('271 조각끼리 겹쳐도 먼저 정한 번호가 다음 회독에서 바뀌지 않는다',()=>{
  const {S,W,grade}=load();
  const word=card('same','시작, 출발','출발, 개시');
  assert.equal(grade(word,'출발').sid,'k1');
  W(1).u.k1=2;S.round=3;
  assert.equal(grade(word,'출발').prevRound,2);
  assert.equal(grade(word,'시작').prevRound,2);
  assert.equal(grade(word,'개시').sid,'k2');
  check(card('one','시작, 출발'),['출발','시작']);
});
test('271 괄호 안은 분리하지 않고 마침표·쉼표가 든 수치와 단위도 보호한다',()=>{
  check(card('remove','(법률, 규칙 등을) 없애다, 폐지하다'),['없애다','폐지하다'],['법률','규칙 등을','규칙']);
  check(card('play','연기[연주, 공연]하다, 나타내다'),['연기하다','나타내다'],['연주','공연','공연하다']);
  check(card('help','(이름[성, 명] 등을) 적다, 쓰다'),['쓰다'],['성','명','이름']);
  check(card('broken','(한쪽, 다른쪽'),[],['한쪽','다른쪽']);
  check(card('people','청각·언어 장애인'),['청각 언어 장애인'],['청각','언어 장애인']);
  check(card('test','손/발, 어깨'),['손/발','어깨'],['손','발']);
  check(card('mile','약1,609m'),['약1609m'],['약1','609m']);
  check(card('feet','30.48cm'),['30.48cm'],['30','48cm']);
  check(card('protein','5대 영양소: 단백질'),[],['5대 영양소','단백질']);
});
test('271 문장·나열·설명은 조각 답을 받지 않는다',()=>{
  check(card('An eye for an eye; a tooth for a tooth.','눈에는 눈, 이에는 이'),['눈에는 눈 이에는 이'],['눈에는 눈','이에는 이']);
  check(card('for one thing ~, for another ~','첫째로는 ~이고, 그 다음으로는 ~이다.'),['첫째로는 이고 그 다음으로는 이다'],['첫째로는 이고']);
  check(card('This granted, what next?','이것은 그렇다 치고, 다음은 어떤가?'),['이것은 그렇다 치고 다음은 어떤가'],['이것은 그렇다 치고','다음은 어떤가']);
  check(card('Good job!','〈구어〉 잘했어, 애썼어!'),['잘했어 애썼어'],['잘했어','애썼어']);
  check(card('see','책, 신문, TV를 보다'),['TV를 보다'],['책','신문']);
  check(card('profession','변호사, 의사 등 대체로 전문직'),['변호사 의사 등 대체로 전문직'],['변호사','의사']);
  check(card('cost','주로 물건의 생산, 유지에 들어가는 비용 → 원가'),['원가'],['주로 물건의 생산']);
  check(card('not A; instead, B','대신, B'),['대신'],['B']);
  check(card('example','예, 모범'),['예','모범'],['','~']);
});
