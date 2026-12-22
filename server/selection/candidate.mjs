// The private MYBOX handover stores a merged, reviewable source with sealed values
// omitted. Only the verified base can fill the numbered slots. No live key is persisted.
import assert from 'node:assert/strict';
import {parse} from '@babel/parser';
import {baseline,sha,mergeSource,validateAccounts} from './prepare.mjs';
import {assertSelection} from './verify.mjs';

const marker='__STAFF_ACCOUNTS_AT_RELEASE__';
const tag='// 마플싱커 통합 검토 원고 · 운영용 비공개 값 제외 · 직접 배포 금지\n';
const barrier='throw Error("비공개 항목을 복원하지 않은 검토용 원고입니다.");\n';
export function readBase(text){
  const original=[text,text.replace(/\r?\n$/,''),text.replace(/\r\n/g,'\n').replace(/\n$/,'')]
    .find(s=>sha(s)===baseline);
  if(!original) throw Error('171판과 다릅니다. 다른 변경분부터 대조하세요.');
  return original;
}

function sealed(worker){
  assert.ok(sha(worker)===baseline,'서버 기준 판이 다릅니다.');
  const file=parse(worker,{sourceType:'module',attachComment:false});
  const ranges=[];
  const privateValues=new Set();
  const hide=(n,repl='""')=>ranges.push([n.start,n.end,repl]);
  // Legacy header contains personal and authentication fields. Never duplicate it.
  for(const decl of file.program.body.filter(n=>n.type==='VariableDeclaration')){
    for(const {id,init} of decl.declarations){
      if (/^MASTER_(NAME|TAIL|KEY|ID)$/.test(id?.name)) privateValues.add(init.value);
    }
  }
  assert.ok(privateValues.size===4 && !privateValues.has(undefined),'서버 비공개 필드가 바뀌었습니다.');
  for(const comment of file.comments) hide(comment,'');
  function walk(n,parent) {
    if (!n || typeof n!=='object') return;
    if (n.type==='StringLiteral'||n.type==='TemplateElement'){
      const value=n.type==='StringLiteral'?n.value:n.value.raw;
      if(privateValues.has(value) || /(?:SECRET|PASSWORD|PRIVATE|VAPID|MASTER_KEY)/i.test(parent?.id?.name||'') ||
        /[A-Za-z0-9_+\/=-]{25,}|\d{9,}|@[\w.-]+\.[a-z]+|https?:\/\/[^\s]+[?&](?:t|tk|key)=/i.test(value))
        hide(n,n.type==='StringLiteral'?'""':'');
      return;
    }
    if (n.type==='NumericLiteral' && n.value>=100000000) hide(n,'0');
    for(const [key,value] of Object.entries(n))
      if(!['loc','extra','comments','leadingComments','trailingComments','innerComments'].includes(key)) walk(value,n);
  }
  walk(file.program);
  let cursor=0, body='';
  const secrets=[];
  for(const [start,end,replacement] of ranges.sort((a,b)=>a[0]-b[0])){
    assert.ok(start>=cursor,'중복된 보호 영역');
    const index=secrets.push(worker.slice(start,end))-1;
    body+=worker.slice(cursor,start)+replacement+'/*@base171:'+index+'*/';
    cursor=end;
  }
  body+=worker.slice(cursor);
  for(const value of privateValues) if (value.length>=8) assert.ok(!body.includes(value),'비공개 값이 남았습니다.');
  return {body,secrets};
}

export function snapshot(worker,books){
  const {body}=sealed(worker);
  const candidate=tag+barrier+mergeSource(body,books,marker);
  assertSelection(candidate);
  return candidate;
}

export function resolveCandidate(worker,candidate,books,accounts){
  const {body,secrets}=sealed(worker);
  const expected=tag+barrier+mergeSource(body,books,marker);
  // Reject mismatched code, baseline or dataset before inserting private values.
  assert.ok(candidate===expected,'통합 원고와 서버·단어 원본이 다릅니다. 다시 대조하세요.');
  const ids=validateAccounts(accounts);
  const restored=candidate.slice((tag+barrier).length)
    .replace(/(?:""|0)?\/\*@base171:(\d+)\*\//g,(_,i)=>secrets[Number(i)])
    .replace(JSON.stringify(marker),()=>JSON.stringify(ids));
  assert.ok(restored===mergeSource(worker,books,ids),'비공개 값 복원 오류');
  assertSelection(restored);
  return restored;
}
