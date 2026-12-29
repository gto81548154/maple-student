// 단어책 변경 전후에 로컬 파일만 사용한다. 단어책·인정답·학습 기록을 저장하지 않는다.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../../public/voca.html',import.meta.url),'utf8');
function part(a,b){
  const from=html.indexOf(a),to=html.indexOf(b,from);
  assert(from>=0&&to>from,a);
  return html.slice(from,to);
}
const {grade,reviewedAnswers,WRITTEN_REVIEW}=runInNewContext(
  'const S={round:1,words:{}};'+part('const W =','const newLayerState')+
  part('const ENDINGS =','/* ───────── TTS')+'({grade,reviewedAnswers,WRITTEN_REVIEW})'
);
const books=['vocabible','vocabible_b','ns_g2_no'];
export function checkReviewedAnswers(lists){
  assert.equal(lists.length,books.length,'보카바이블 A·B, ns_g2_no 순서로 세 권을 넣어 주세요.');
  const found=new Map();
  const counts=[0,0,0];
  let answers=0;
  for(const [i,words] of lists.entries()){
    for(const w of words){
      if(!WRITTEN_REVIEW.has(w.id))continue;
      for(const s of w.senses){
        const items=reviewedAnswers(w,s);
        if(!items)continue;
        assert(!found.has(w.id),'중복 카드 '+w.id);
        found.set(w.id,books[i]);
        counts[i]++;
        for(const input of items){
          const r=grade(w,input);
          const expected=w.id===4001019?'k1':s.sid;
          assert(r.ok&&r.sid===expected,books[i]+' '+w.id+' '+w.w+' / '+input+' → '+expected+' 확인 필요');
          answers++;
        }
      }
    }
  }
  const missing=[...WRITTEN_REVIEW].filter(([id])=>!found.has(id)).map(([id,[w,sid]])=>[id,w,sid].join(' '));
  assert(!missing.length,'특별 답이 꺼짐. 카드·영어·뜻 번호·원문 확인 필요\n'+missing.join('\n'));
  assert.deepEqual(counts,[4,17,1],'책별 적용 장수 변경');
  assert.equal(answers,104,'기존 약1609m 한 가지와 추가 답 103개');
  return {cards:found.size,answers};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const files=process.argv.slice(2);
  assert.equal(files.length,3,'node scripts/voca/check-reviewed-answers.mjs vocabible.json vocabible_b.json ns_g2_no.json');
  const result=checkReviewedAnswers(files.map(f=>JSON.parse(readFileSync(f,'utf8').replace(/^\uFEFF/,''))));
  console.log('특별 답 활성화',result.cards,'장 /',result.answers,'개 입력 통과 (추가 103 + 기존 1)');
}
