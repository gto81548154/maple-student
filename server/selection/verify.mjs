// Offline regression gate. Input is the actual next full server source, never an app file.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {parse} from '@babel/parser';

export function assertSelection(text){
  // Check executable syntax; names or a marker in a comment are insufficient.
  const ast=parse(text,{sourceType:'module',attachComment:false});
  const handler=ast.program.body.find(n=>n.type==='FunctionDeclaration' && n.id.name==='handleVoca');
  const route=handler?.body.body.find(n=>n.type==='IfStatement' &&
    n.test.operator==='===' && n.test.left?.name==='path' && n.test.right?.value==='/voca/staff-selection');
  assert.ok(route?.consequent?.type==='ReturnStatement' &&
    route.consequent.argument?.callee?.name==='handleStaffSelection','단어 선별 연결 누락');
  const bindings=ast.program.body.filter(n=>n.type==='VariableDeclaration').flatMap(n=>n.declarations);
  const seed=bindings.find(n=>n.id.name==='handleStaffSelection')?.init;
  assert.equal(seed?.callee?.name,'createSelection','단어 선별 내용 누락');
  const pair=seed.arguments[0]?.argument?.elements;
  const prop=(n,k)=>n?.properties?.find(p=>(p.key?.value??p.key?.name)===k)?.value;
  const all=new Set();
  for(const [key,count] of [['jigak',1201],['sukje',1115]]){
    const rows=prop(prop(pair?.[0],key),'rows')?.elements;
    assert.ok(rows?.length===count,'단어 자료 수가 달라졌습니다');
    for(const row of rows){
      const id=prop(row,'id')?.value;
      assert.ok(id?.startsWith(key+'-') && !all.has(id),'단어 ID 오류');
      all.add(id);
    }
  }
  const factory=ast.program.body.find(n=>n.type==='FunctionDeclaration' && n.id.name==='createSelection');
  assert.ok(factory,'단어 선별 처리 누락');
  const body=text.slice(factory.start,factory.end);
  for(const mark of ['staff-selection/self-v2/',"feature:'staff-selection/self-v2'","url.searchParams.get('mode')!=='self'","if (owner)","item.aiRemoved=row.initial==='예비'","status:'남김'",'assertTeacherAccess','etagMatches','etagDoesNotMatch',
    "request.method==='GET'","request.method!=='PUT'",'env.PRINT_FILES.put(','reply(409)'])
    assert.ok(body.includes(mark),'권한 또는 편집 기록 보호 확인 필요');
  return true;
}

export function checkReleaseSource(text) {
  assert.ok(!text.includes('/*@base171:') && !text.includes('__STAFF_ACCOUNTS_AT_RELEASE__'),
    '비공개 값 자리가 남은 검토용 파일입니다.');
  return assertSelection(text);
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    checkReleaseSource(readFileSync(0,'utf8'));
    console.log('PASS staff-selection/self-v2 · 조회, 저장, 권한 검사와 원본 2316개 확인');
  }catch{
    console.error('STOP 단어 선별 연결 또는 서버 구성 확인 필요. 운영 반영을 중단하세요.');
    process.exitCode=1;
  }
}
