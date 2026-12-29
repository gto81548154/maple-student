import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {checkReviewedAnswers} from '../scripts/voca/check-reviewed-answers.mjs';

const html=readFileSync(new URL('../public/voca.html',import.meta.url),'utf8');
function part(a,b){
  const i=html.indexOf(a),j=html.indexOf(b,i);
  assert(i>=0&&j>i,a);
  return html.slice(i,j);
}
const load=()=>runInNewContext('const S={round:1,words:{}};'+part('const W =','const newLayerState')+
  part('const ENDINGS =','/* ───────── TTS')+'({grade,S,W,writtenPool,senseUsable,WRITTEN_REVIEW})');
const card=(id,w,...groups)=>({id,w,senses:groups.map((m,i)=>({sid:'k'+(i+1),m:[m].flat()}))});
const drone=card(4001019,'drone',['게으름뱅이','(꿀벌의)수벌','무인비행기'],'(꿀벌의)수벌→게으름뱅이');
const ahead=['출세하다, 돈을 왕창 벌다','나아가다, 진보하다'];
test('274 실제 겹침 세 장은 한 뜻으로 센다. 예전 k2 기록과 원래 카드 배열을 바꾸지 않는다',()=>{
  for (const [word,inputs] of [
    [drone,['수벌','게으름뱅이','무인비행기','수벌 게으름뱅이','수벌처럼 빈둥거리는 사람']],
    [card(11101016,'get ahead',ahead,ahead),['출세하다','진보','나아가다',...ahead]],
    [card(14001260,'unwatchful','방심하고 있는 , 부주의한','방심하고 있는, 부주의한'),['방심하고 있는','부주의한','부주의']]
  ]){
    const {grade,S,W,writtenPool,senseUsable}=load();
    const raw=JSON.stringify(word);
    for(const [round,u] of [[1,{}],[3,{k1:1}],[3,{k2:2}],[4,{k1:1,k2:2}]]){
      S.round=round;
      W(word.id).u=Object.freeze({...u});
      assert.deepEqual([...writtenPool(word).all],[0]);
      assert.deepEqual([...writtenPool(word).pool],[0]);
      assert(senseUsable(word,0)&&!senseUsable(word,1));
      for(const a of inputs){
        const r=grade(word,a);
        assert(r.ok&&r.sid==='k1'&&r.senseIdx===0,a);
      }
      assert.deepEqual(W(word.id).u,u);
    }
    assert.equal(JSON.stringify(word),raw);
  }
});
test('274 일부만 같은 다의어, 어미만 같은 명사와 동사, 셋 다 소진한 경우를 구별한다',()=>{
  const {grade,S,W,writtenPool}=load();
  const right=card(2301024,'right',['옳은, 정확한','오른쪽의','똑바른'],['권리, 소유권','정당, 정의','정확']);
  S.round=3;
  W(right.id).u.k2=1;
  assert.equal(grade(right,'정확한').prevRound,1);
  assert.equal(grade(right,'옳은').sid,'k1');
  const abuse=card(1,'abuse','모욕하다','모욕','오용');
  W(1).u.k1=1;
  assert.equal(grade(abuse,'모욕하다').sid,'k2');
  W(1).u.k2=2;
  assert(!grade(abuse,'모욕하다').ok);
  assert.equal(grade(abuse,'오용').sid,'k3');
  W(1).u.k3=2;
  assert.deepEqual([...writtenPool(abuse).pool],[0,1,2]);
  const mixed=card(2,'sample','시작, 출발','시작, 출발','시작, 개시');
  W(2).u.k1=1;
  assert.deepEqual([...writtenPool(mixed).pool],[2]);
  assert(!grade(mixed,'시작').ok&&grade(mixed,'개시').ok);
});
test('274 조각에도 같은 어미 규칙을 적용하되 통째 답, 정확한 조각, 특별 답부터 찾는다',()=>{
  const {grade,S,W}=load();
  const w=card(3,'sample','없애다, 폐지하다','잘 익은, 성숙한','다른 뜻');
  assert.equal(grade(w,'폐지').sid,'k1');
  assert.equal(grade(w,'성숙').sid,'k2');
  S.round=3;W(3).u.k1=1;
  assert.equal(grade(w,'폐지').prevRound,1);
  const exact=card(4,'sample','폐지하다, 없애다','폐지, 고지');
  assert.equal(grade(exact,'폐지').sid,'k2');
  const see=card(14501049,'refit','배 등을 수리, 개장하다');
  assert(grade(see,'재정비하다').ok&&!grade(see,'재정비').ok);
  assert(!grade(see,'배 등을 수리').ok);
  assert(!grade(card(11,'example','(법률, 규칙 등을) 없애다, 폐지하다'),'법률').ok);
});
test('274 쌍점 네 곳의 짧은 답과 설명·영어 예문·숫자를 구별한다',()=>{
  const {grade}=load();
  for(const [raw,yes,no] of [
    ['유순한: (사람이) 다루기 쉬운',['유순한','다루기 쉬운'],['사람이']],
    ['동요: 흥망',['동요','흥망'],['흥']],
    ['(~에) 따르는, 응하는: (~에) 따라서',['따르는','응하는','따라서'],['에']],
    ['(친목회 등의) 사교적인 모임이나 집회: 군중, 수확물',['군중','집회','사교적인 모임','수확물'],['친목회']],
    ['5대 영양소: 단백질',[],['5대 영양소']],
    ['be rent asunder: 산산조각이 나다',[],['be rent asunder']],
    ['12:30',[],['12','30']]
  ]){
    const w=card(5,'test',raw);
    for(const x of yes)assert(grade(w,x).ok,x);
    for(const x of no)assert(!grade(w,x).ok,x);
  }
});
test('274 특별 목록 검사기가 원문 한 글자가 바뀌거나 카드가 빠지면 멈춘다',()=>{
  const {WRITTEN_REVIEW}=load();
  const books=[[],[],[]];
  for(const [id,[w,sid,raw]] of WRITTEN_REVIEW){
    const group=id===4002?2:id>=9000000?1:0;
    books[group].push(id===drone.id?drone:{id,w,senses:[{sid,m:[raw]}]});
  }
  assert.deepEqual(checkReviewedAnswers(books),{cards:22,answers:104});
  const protein=books[1].find(w=>w.id===9201053);
  protein.senses[0].m[0]+='.';
  assert.throws(()=>checkReviewedAnswers(books),/9201053 protein/);
  books[2].pop();
  assert.throws(()=>checkReviewedAnswers(books),/4002 not A/);
});
