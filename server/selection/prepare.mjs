// Shared by the sealed review source and the offline release builder. No network or storage writes.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

export const baseline = '2fe7d6012872f07ba5b55e0d3d8afa42d90fae9a60efc97b6ab82d237183a422';
export const buildLabel = '마플싱커 1223 선생님 지각·숙제 미완료 단어 선별';
export const sha = text => createHash('sha256').update(text).digest('hex');
export const kinds = {jigak:'지각 단어 선별', sukje:'숙제 미완료 단어 선별'};

export function readBooks(source) {
  const books = JSON.parse(source.replace(/^\uFEFF/, ''));
  assert.equal(books.단어장.length,10);
  assert.equal(books.단어.length,2316);
  const used = new Set(), result = {};
  for (const [key,title] of Object.entries(kinds)) {
    const rows = [], seen = new Set();
    const reserves = key==='jigak' ? [41,40,40,40,40] : [23,23,23,23,23];
    for (let level=1; level<=5; level++) {
      const match = item => item.종류===title && item.단계===level;
      const labels = books.단어장.filter(match);
      assert.equal(labels.length,1);
      assert.equal(labels[0].이름,title+' '+level+'단계');
      const part = books.단어.filter(match);
      assert.equal(part.length,200+reserves[level-1]);
      const numbers = new Set();
      for (const item of part) {
        const {id,단어:word,뜻:meaning,번호:num,상태:status} = item;
        const spare = status==='예비';
        assert.ok(!used.has(id) && id.startsWith(key+'-') &&
          (spare ? /-x\d{3}$/ : /-\d{4}$/).test(id), '중복 또는 잘못된 단어 ID');
        assert.ok(word.trim() && meaning.trim() && !seen.has(word));
        if (spare) assert.ok(num===null && item['뺀 이유'].trim());
        else {
          assert.ok(status==='남김' && Number.isInteger(num) && num>200*(level-1) && num<=200*level);
          assert.ok(!numbers.has(num));
          numbers.add(num);
        }
        seen.add(word);
        used.add(id);
        rows.push({id,word,meaning,num,original:level,initial:status,
          reason:item['뺀 이유']||'',check:Boolean(item.확인)});
      }
      assert.equal(numbers.size,200);
    }
    result[key]={title,rows};
  }
  return result;
}

export function validateAccounts(accounts) {
  const ids=Object.keys(kinds).map(key=>accounts[key]);
  assert.ok(ids.every(id=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id) && id!=='admin'));
  assert.notEqual(...ids);
  return Object.fromEntries(Object.keys(kinds).map(key=>[key,accounts[key]]));
}

export function mergeSource(worker, books, accounts) {
  const hook='async function handleVoca(request, env, url, path, corsHeaders) {';
  assert.equal(worker.split(hook).length,2);
  assert.ok(!worker.includes('handleStaffSelection'));
  const previous='const WORKER_PATCH_BUILD = "마플싱커 1222 교직원 태블릿 사용 종료까지 연결 유지";';
  if (worker.includes('const WORKER_PATCH_BUILD')) {
    assert.equal(worker.split(previous).length,2,'서버 판 표시가 달라졌습니다.');
    worker=worker.replace(previous,'const WORKER_PATCH_BUILD = '+JSON.stringify(buildLabel)+';');
  }
  const code=readFileSync(new URL('./selection.mjs',import.meta.url),'utf8')
    .replace('export function createSelection','function createSelection');
  const mount='  if (path === "/voca/staff-selection") return handleStaffSelection(request, env, url, corsHeaders);';
  const data=JSON.stringify([books,accounts]);
  return worker.replace(hook,hook+'\n'+mount)+'\n'+code+
    '\nconst handleStaffSelection = createSelection(...'+data+
    ',{assertTeacherAccess,MASTER_ID,TEACHER_OWNER_ID,TEACHER_VOCA_PREFIX});\n';
}
