import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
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
    part('const ENDINGS =','function senseUsable(')+
    part('function choiceWord(text){','/* [08-06] 채점 결과')+
    '(w, data, all=data, book={}, si=-1)=>{HW=si>=0; HWSI={[w.id]:si}; DATA=data; ALL=all; BOOK=book; return buildChoices(w);}';
  const fn=runInNewContext(code,{atob,Math:Object.assign(Object.create(Math),{random})});
  return (...args)=>Array.from(fn(...args),c=>({...c}));
}
const wrongs = list=> list.filter(c=>!c.ok).map(c=>c.text).sort();
const answers = list=> list.filter(c=>c.ok).map(c=>c.text).sort();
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
test('겹치는 뜻만 남거나 색인이 깨지면 정답만 있는 문제를 내지 않는다',()=>{
  assert.deepEqual(setup()(target,[options[0]]),[]);
  for (const index of ['', "const VOCA_CHOICE_BITS='oops';", "const VOCA_CHOICE_BITS='!';"]){
    assert.deepEqual(setup({index})(target,options),[]);
  }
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
