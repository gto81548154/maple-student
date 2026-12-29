import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../public/voca.html',import.meta.url),'utf8');
function part(a,b){
  const i=html.indexOf(a),j=html.indexOf(b,i);
  assert(i>=0 && j>i,a);
  return html.slice(i,j);
}
const {mcPromptText,matchSense,grade,S}=runInNewContext(
  'const S={round:1,words:{}};\n'+part('const W =','const newLayerState')+
  part('const ENDINGS =','/* ───────── TTS')+
  part('const MC_USAGE_NOTES =','function renderMc(){')+'({mcPromptText,matchSense,grade,S})'
);

test('풀이 전에는 앞·뒤 주의 문구만 감춘다',()=>{
  for(const note of ['낮잡는 말','낮잡는 번역','낮잡는 옛 표현','사람을 낮잡는 말','비하하는 말',
    '모욕적인 말','모욕적인 속어','옛말, 모욕적인 말','지금은 쓰지 않는 말','옛 이름','옛 글에서',
    '옛 표현','옛 뜻','속어','명칭 주의','넓게 이르는 말','사람에게는 주의',
    '구어','비격식','경멸적','경멸적으로']){
    assert.equal(mcPromptText('보기 ('+note+')'),'보기');
    assert.equal(mcPromptText('('+note+') 보기'),'보기');
  }
  assert.equal(mcPromptText('(매우 모욕적인 말) 보기 (옛말)'),'보기');
});
test('목적어·분야·대괄호·복합 설명과 빈칸 방지',()=>{
  for(const text of ['(법률 등을) 폐지하다','(주의를) 딴 데로 돌리다','(주의, 이목을) 끌다',
    '(수학) 지수','허락[허가]하다','(옛 건물을) 수리하다','(옛말, 다른 설명) 그대로','(옛말)'])
    assert.equal(mcPromptText(text),text);
  assert.equal(mcPromptText('(법률 등을) 폐지하다 (옛 표현)'),'(법률 등을) 폐지하다');
});
test('같은 뜻 번호에 추가한 표현도 3회독부터 같은 번호를 소진한다',()=>{
  const word={id:1,senses:[{sid:'s1',m:['원래 뜻','추가한 뜻 (옛 이름)']},{sid:'s2',m:['둘째 뜻']}]};
  assert.equal(grade(word,'추가한 뜻').sid,'s1');
  assert(!grade(word,'옛 이름').ok);
  S.words[1].u.s1=1;
  S.round=2;
  assert(grade(word,'추가한 뜻').ok);
  S.round=3;
  assert.equal(grade(word,'추가한 뜻').prevRound,1);
  assert(grade(word,'둘째 뜻').ok);
  S.words[1].u.s2=2;
  assert(grade(word,'추가한 뜻').ok);
  assert(!matchSense('미친',{m:['제정신이 아닌, 미친']}));
});
