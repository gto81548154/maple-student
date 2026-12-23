// Exercise file output and execute it using only a synthetic server. Never provide live source here.
import {strict as assert} from 'node:assert';
import {readFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {mergeSource,sha} from '../server/selection/prepare.mjs';
import {writeWorker} from '../server/selection/release.mjs';
import {checkReleaseSource} from '../server/selection/verify.mjs';
import {books,accounts} from './selection-fixture.mjs';
import {Miniflare} from 'miniflare';

const stub=[
  'const MASTER_ID="__master__",TEACHER_OWNER_ID="admin",TEACHER_VOCA_PREFIX="__teacher__";',
  'async function assertTeacherAccess(env,id,t){if(t!==id+"-test")throw {status:403};return {id,name:"시험"};}',
  'async function handleVoca(request, env, url, path, corsHeaders) { return new Response("",{status:404}); }',
  'export default {fetch(request,env){const url=new URL(request.url);return handleVoca(request,env,url,url.pathname,{})}};'
].join('\n');
const code=mergeSource(stub,books,accounts);
assert.throws(()=>writeWorker(stub));
assert.throws(()=>writeWorker(code,process.cwd()));
assert.throws(()=>checkReleaseSource(code.replaceAll('env.PRINT_FILES.put(','missing(')));
const {file,digest}=writeWorker(code);
let mf;
try {
  assert.equal(digest,sha(code));
  assert.ok(readFileSync(file,'utf8')===code);
  mf=new Miniflare({modules:true,script:readFileSync(file,'utf8'),host:'127.0.0.1',r2Buckets:['PRINT_FILES'],r2Persist:false});
  const ask=async (id,edit,token=id+'-test')=>mf.dispatchFetch(
    'http://localhost/voca/staff-selection?mode=self&id=__teacher__'+id,{
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      method:edit?'PUT':'GET',body:edit?JSON.stringify(edit):undefined});
  const list=async id=>(await (await ask(id)).json()).groups;
  assert.deepEqual((await list('admin')).map(g=>g.rows.length),[1201,1115]);
  assert.equal((await list('staff-A')).length,1);
  assert.equal((await ask('staff-A',null,'expired')).status,403);
  const edit={id:'jigak-pollute',rev:0,action:'remove'};
  assert.equal((await ask('staff-B',edit)).status,403);
  assert.equal((await ask('staff-A',edit)).status,200);
  assert.equal((await ask('admin',edit)).status,409);
  assert.equal((await list('admin'))[0].rows.find(x=>x.id===edit.id).status,'뺌');
  console.log('PASS temporary synthetic worker.js generated, verified and run in Miniflare. Role, write, read, conflict and expired login checked.',digest);
}finally{
  try {if (mf) await mf.dispose();}
  finally {unlinkSync(file);rmdirSync(dirname(file));}
}
