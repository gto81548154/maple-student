import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createContext, runInContext, runInNewContext } from 'node:vm';
import { generate } from '../scripts/voca/build-choice-index.mjs';

const read = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
const html = read('voca.html');
const part = (from,to) => {
  const i = html.indexOf(from), j = html.indexOf(to,i);
  assert(i >= 0 && j > i, from);
  return html.slice(i,j);
};
const card = (id,w,...m) => ({id,w,senses:m.map(text=>({m:[text]}))});
const target = card(1,'Mock Word','첫뜻','두번째뜻','세번째뜻');
const approved = {앱에넣어도됨:true,책들:[{단어들:[
  {단어:'mock  word',종류:'표제어',인정:['같은말','다른[비슷한]표현']},
  {단어:'mock word',종류:'파생어 등',인정:['보관용']},
]}]};
const mock = generate(html,approved,[[card(90,'mock word','다른책뜻, 추가뜻')]]);
const options = ['같은 말','세번째뜻','추가뜻','다른책뜻','비슷한표현','오답가','오답나','오답다']
  .map((m,i)=>card(i+2,'other'+i,m));
function setup({index=mock.src,random=()=>0}={}){
  const code=index+'\n'+
    'let HW=false,HWSI={},BOOK={},ALL=[],DATA=[];\n'+
    part('const roundPool =','function setBookData(')+
    part('const ENDINGS =','/* 반환: {ok, senseIdx, prevRound}')+
    part('function choiceWord(text){','/* [08-06] 채점 결과')+
    '(w, data, all=data, book={}, si=-1)=>{HW=si>=0; HWSI={[w.id]:si}; DATA=data; ALL=all; BOOK=book; return buildChoices(w);}';
  const fn=runInNewContext(code,{atob,Math:Object.assign(Object.create(Math),{random})});
  return (...args)=>Array.from(fn(...args),c=>({...c}));
}
const wrongs = list=> list.filter(c=>!c.ok).map(c=>c.text).sort();
const answers = list=> list.filter(c=>c.ok).map(c=>c.text).sort();
test('272 짧게 맞는 답을 고정·무작위 오답에서 뺀다. 숙제와 색인 없는 경우도 같다',()=>{
  for (const index of ['',mock.src]){
    const choose=setup({index});
    for(const [id,name,raw,a,b] of [
      [9201053,'protein','5대 영양소: 단백질','단백질','단백질!'],
      [9201053,'protein','5대 영양소: 단백질','단백질 (구어)','단백질 (옛말)'],
      [12101006,'Good job!','〈구어〉 잘했어, 애썼어!','애썼어! (구어)','잘했어 (비격식)'],
      [12101006,'Good job!','〈구어〉 잘했어, 애썼어!','애썼어!','잘했어'],
      [15601043,'mile','약1,609m','약 1.6 km','1,609 미터']
    ]){
      const w={...card(id,name,raw),wr:[a,'오답가','오답나']};
      w.senses[0].sid='k1';
      const data=[card(93,'other',b),...options];
      for(const si of [-1,0]){
        const wrong=wrongs(choose(w,data,data,{},si));
        assert.equal(wrong.length,3);
        assert(!wrong.includes(a)&&!wrong.includes(b));
      }
    }
  }
});
test('숙제와 일반 객관식 모두 새로 허용한 직접 쓰기 답을 오답에서 제외한다',()=>{
  const w={...card(87,'sample','<고어> 축복','강제 당하지 않은 → 자발적인'),wr:['축복','자발적인','오답가']};
  const choose=setup({index:''});
  for(const si of [-1,0,1]){
    const wrong=wrongs(choose(w,options,options,{},si));
    assert.equal(wrong.length,3);
    assert(!wrong.includes('축복') && !wrong.includes('자발적인'));
  }
});
test('274 어미를 뺀 조각과 쌍점 답은 숙제와 일반의 고정·무작위 오답에서 빠진다',()=>{
  for(const index of ['',mock.src]){
    const choose=setup({index});
    for(const [raw,fixed,random] of [['없애다, 폐지하다','폐지','폐지함'],['동요: 흥망','동요','흥망']]){
      const w={...card(418,'sample',raw),wr:[fixed,'오답가','오답나']};
      const data=[card(402,'other',random),...options];
      for(const si of [-1,0]){
        const no=wrongs(choose(w,data,data,{},si));
        assert.equal(no.length,3);
        assert(!no.includes(fixed)&&!no.includes(random));
      }
    }
  }
});
test('숙제 회전에서 지정된 뜻이 마침표 하나면 첫 뜻을 내고 정상적인 둘째 뜻은 유지한다',()=>{
  const choose=setup();
  const w=card(6046,"We're almost there.",'거의 다 왔어','.');
  assert.deepEqual(answers(choose(w,options,options,{id:'ns_m1_da'},1)),['거의 다 왔어']);
  assert.deepEqual(answers(choose(target,options,options,{},1)),['두번째뜻']);
});
test('운영용 색인과 HTML 버전, 브라우저 무결성 값이 한 쌍이다',()=>{
  const bytes=read('voca-choice-index.js');
  const hash=algo=>createHash(algo).update(bytes);
  assert(html.includes('voca-choice-index.js?v='+hash('sha256').digest('hex').slice(0,16)));
  assert(html.includes('integrity="sha384-'+hash('sha384').digest('base64')+'"'));
  assert.equal(mock.answers,2);
  assert.throws(()=>generate(html,{...approved,앱에넣어도됨:false},[[target]]));
});
test('고정 보기, 200회 추첨 후 순차 보충에서 인정답과 다른 뜻을 제외한다',()=>{
  const choose=setup();
  const w={...target,wr:['같은말','다른책뜻','세번째뜻']};
  const data=[w,...options];
  for(const id of ['ve_ess','wm_basic','dv_core','toeic_hk','vocabible','vocabible_b','new_book']){
    const list=choose(w,data,data,{id});
    assert.deepEqual(wrongs(list),['오답가','오답나','오답다']);
    assert.deepEqual(answers(list),['첫뜻','두번째뜻'].sort());
  }
});
test('무작위 추첨이 만나는 승인답을 버리고 숙제 지정 정답을 유지한다',()=>{
  let i=0;
  const seq=options.flatMap((_,j)=>[(j+0.1)/options.length,0,0]);
  const choose=setup({random:()=>seq[i++]??0});
  const list=choose(target,options,options,{},2);
  assert.deepEqual(wrongs(list),['오답가','오답나','오답다']);
  assert.deepEqual(answers(list),['세번째뜻']);
  assert(i<100);
});
test('내신 묶음은 회독 범위만 사용하고 현재 책의 같은 단어도 거른다',()=>{
  const duplicate=card(99,' MOCK WORD ','같은책의다른뜻');
  const inBook=[...options,card(83,'other','같은책의다른뜻'),duplicate];
  const choose=setup();
  const w={...target,wr:['같은책의다른뜻','보관용','오답다']};
  const list=choose(w,[card(81,'wrong','잘못된범위')],inBook,{nsx:true});
  assert.deepEqual(wrongs(list),['보관용','오답가','오답다'].sort());
  const next=choose(w,options);
  assert(wrongs(next).includes('같은책의다른뜻'));
});
test('오답이 없으면 비우고 색인 누락·손상 시 일반과 숙제 모두 같은 책 안에서 거른다',()=>{
  assert.deepEqual(setup()(target,[options[0]]),[]);
  for (const index of ['', "const VOCA_CHOICE_BITS='oops';", "const VOCA_CHOICE_BITS='!';"]){
    const choose=setup({index});
    const w={...target,wr:['세번째뜻','같은책뜻','다른책뜻']};
    for (const si of [-1,2]){
      const list=choose(w,options,[...options,card(90,'MOCK WORD','같은책뜻')],{},si);
      assert.deepEqual(answers(list),si<0?['첫뜻','두번째뜻'].sort():['세번째뜻']);
      assert.equal(wrongs(list).length,3);
      assert(wrongs(list).includes('다른책뜻'));
      assert(!wrongs(list).some(t=>['세번째뜻','같은책뜻'].includes(t)));
    }
  }
});
test('색인은 다시 만들어도 비동기로 읽고 도착 후 다음 문제부터 반영한다',()=>{
  for(const page of [html,mock.html]) assert.match(page,/<script src="\.\/voca-choice-index\.js\?[^"]+" async integrity=/);
  const w={...target,wr:['다른책뜻']};
  const ctx=createContext({atob,w,DATA:options,ALL:options,HW:false,BOOK:{}});
  runInContext(part('const roundPool =','function setBookData(')+
    part('const ENDINGS =','/* 반환: {ok, senseIdx, prevRound}')+part('function choiceWord(text){','/* [08-06] 채점 결과'),ctx);
  const has=()=>runInContext("buildChoices(w).some(c=>c.text==='다른책뜻')",ctx);
  assert(has());
  runInContext(mock.src,ctx);
  assert(!has());
});

// 실제 보기 생성부터 renderMc의 첫 기록 접근까지 실행한다. 건너뛴 단어의 W/진도/채점은 호출되면 안 된다.
function session(ids,homework,qi=0,hwFirstWrong=0){
  const Q=ids.map(id=>({...card(id,'w'+id,'뜻'),wr:id>0?['오답']:[]}));
  const HW=homework?{words:[...Q],rec:Q.map(({id})=>({id})),total:Q.length}:null;
  const events=[];
  const ctx={Q,qi,HW,hwFirstWrong,events,ALL:Q,DATA:[],BOOK:{},HWSI:{},mcSel:new Set(),
    stopVoice(){},toast(){},renderHome(){},show:x=>events.push(x),hwAbort:()=>events.push('abort'),
    hwRedoStart:()=>events.push('redo'),finishHw:()=>events.push('finish'),showSummary:()=>events.push('summary'),
    W:id=>events.push(id)};
  runInNewContext(part('const roundPool =','function setBookData(')+part('const ENDINGS =','/* 반환: {ok, senseIdx, prevRound}')+
    part('function choiceWord(text){','/* [08-06] 채점 결과')+
    part('function prepareMcQuestion(){','  mcTopScroll();')+'}\nrenderMc();',ctx);
  return {events,ids:Q.map(w=>w.id),total:HW?.total,rec:HW?.rec.map(r=>r.id),redo:HW?.words.map(w=>w.id)};
}
test('오답 0개인 연속 두 문제를 기록 없이 넘기며 숙제 횟수와 다시 풀기에서도 뺀다',()=>{
  assert.deepEqual(session([-2,-1,1],false).events,[1]);
  assert.deepEqual(session([1,-2,-1,2],true,1),{events:[2],ids:[1,2],total:2,rec:[1,2],redo:[1,2]});
});
test('마지막 문제를 건너뛰면 결과나 숙제 완료로 가고 전부 빠지면 완료 처리하지 않는다',()=>{
  assert.deepEqual(session([1,-1],false,1).events,['summary']);
  assert.deepEqual(session([1,-1],true,1).events,['finish']);
  assert.deepEqual(session([1,2,-1],true,2,1).events,['redo']);
  assert.deepEqual(session([-1,-2],true).events,['abort','home']);
  assert.deepEqual(session([-1],false).events,['home']);
});
test('색인은 단어별로 분리하며 올바른 고정 보기와 카드 내용은 보존한다',()=>{
  const w={...target,w:'separate',wr:['같은말','다른책뜻','보관용']};
  const before=JSON.stringify(w);
  assert.deepEqual(wrongs(setup()(w,options)),[...w.wr].sort());
  assert.equal(before,JSON.stringify(w));
});

test('같은 괄호 설명, 같은 어미만으로 다른 뜻을 거르지 않는다',()=>{
  const choose=setup();
  const w={...card(9,'sample','변형되다[시키다]','(물·음료 등을) 따르다'),wr:['이동하다[시키다]','(물·음료 등을) 얼리다','변형시키다']};
  const result=wrongs(choose(w,options));
  assert(result.includes('이동하다[시키다]') && result.includes('(물·음료 등을) 얼리다'));
  assert(!result.includes('변형시키다'));
});

test('대괄호 속 여러 표현을 어미에 이어 붙이고 소괄호 속 명사는 따로 떼지 않는다',()=>{
  const w={...card(1,'example','연기[연주, 공연]하다','(차·비행기 등을) 타다'),wr:['공연하다','연주하다','(차·비행기 등을) 정비하다']};
  const list=wrongs(setup()(w,options));
  assert(list.includes('(차·비행기 등을) 정비하다'));
  assert(!list.includes('공연하다') && !list.includes('연주하다'));
});
