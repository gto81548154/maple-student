// Private pipe only: checked 174-based worker with the two links replaced by u1/u2.
const fs=require('node:fs'),{readFileSync}=fs;
const assert=require('node:assert/strict');
const {checkReleaseSource}=require('../server/selection/verify.mjs');
const prepared=readFileSync(0,'utf8');
assert(prepared.includes('{"jigak":"u1","sukje":"u2"}],{assertTeacherAccess,MASTER_ID,'));
checkReleaseSource(prepared);
assert.throws(()=>checkReleaseSource(prepared.replaceAll('env.PRINT_FILES.put(', 'skipPersist(')));
assert.throws(()=>checkReleaseSource(prepared.replace('return handleStaffSelection(', 'return wrongRoute(')));
assert.throws(()=>checkReleaseSource(prepared.replaceAll('staff-selection/self-v2/', 'staff-selection/v1/')));
function load(code){
  process.env.SYNC_SOURCE='memory:selection';
  process.env.SYNC_PATCH='memory:patch';
  fs.readFileSync=(file,...args)=>file==='memory:selection'?code:
    file==='memory:patch'?'':readFileSync(file,...args);
  try {return require('./tablet/mock.cjs');}
  finally {fs.readFileSync=readFileSync;}
}
const fixture=load(prepared);
const {tokens,save,send,secret,env,students}=fixture;
async function verify(){
  for(const fields of ['authorization','x-mapl-tablet']){
    for(const method of ['GET','PUT']){
      const headers=method==='GET'?fields:fields+',content-type';
      const r=await send('/voca/staff-selection',null,{Origin:'https://app.invalid',
        'Access-Control-Request-Method':method,'Access-Control-Request-Headers':headers},'OPTIONS');
      assert.ok(r.ok);
      assert.ok(['*','https://app.invalid'].includes(r.headers.get('access-control-allow-origin')));
      const allowed=kind=>(r.headers.get('access-control-allow-'+kind)||'').toLowerCase().split(/,\s*/);
      assert.ok(allowed('methods').includes(method.toLowerCase()));
      for (const field of headers.split(',')) assert.ok(allowed('headers').includes(field));
    }
  }
  console.log('PASS actual combined worker OPTIONS for GET/PUT with Authorization and tablet headers');
  tokens.admin={token:secret()};
  save('teacher_tokens3',tokens);
  const ask=async(tid,payload,as=tid)=>{
    const session=tid==='admin' ? '__teacher__admin' : '__teacher__'+tid;
    return send('/voca/staff-selection?mode=self&id='+session,payload,
      {Authorization:'Bearer '+(tokens[as]?.token||students[0].appToken)},payload?'PUT':'GET');
  };
  assert.equal((await ask('u1',null,'u2')).status,403);
  assert.equal((await ask('admin',null,'u1')).status,403);
  assert.equal((await ask('s1')).status,403);
  const get=async tid=>{
    const r=await ask(tid);
    assert.equal(r.status,200);
    const data=await r.json();
    assert.equal(data.feature,'staff-selection/self-v2');
    return data.groups;
  };
  assert.deepEqual((await get('admin')).map(g=>g.rows.length),[1201,1115]);
  assert.deepEqual((await get('u1')).map(g=>g.key),['jigak']);
  assert.deepEqual((await get('u2')).map(g=>g.key),['sukje']);
  const edit={id:'jigak-pollute',action:'remove',rev:0};
  assert.equal((await ask('u2',edit)).status,403);
  assert.equal((await ask('u1',edit)).status,200);
  assert.equal((await ask('admin',edit)).status,409);
  assert.equal((await ask('admin',{...edit,rev:1,action:'restore'})).status,200);
  const word=(await get('u1'))[0].rows.find(x=>x.id===edit.id);
  assert.equal(word.status,'남김');
  assert.equal(word.editor,'원장');
  const bucket=env.PRINT_FILES;
  assert.deepEqual((await bucket.list()).objects.map(o=>o.key),['staff-selection/self-v2/jigak.json']);
  const key='staff-selection/self-v2/jigak.json';
  assert.equal(await bucket.put(key,'stale',{onlyIf:{etagDoesNotMatch:'*'}}),null);
  assert.equal(await bucket.put(key,'stale',{onlyIf:{etagMatches:'old'}}),null);
  console.log('PASS current worker + SELF in memory, SQLite staff auth, local R2 conditional put, scopes, edits, no legacy writes');
}
async function run(){
  const {Miniflare}=require('miniflare');
  const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("fixture")}}',
    r2Buckets:['PRINT_FILES'],r2Persist:false,host:'127.0.0.1'});
  try{
    env.PRINT_FILES=await mf.getR2Bucket('PRINT_FILES');
    await verify();
    if(process.env.SELECTION_LAB) await require('./selection-lab.cjs');
  }finally {await mf.dispose();}
}
run().catch(e=>{console.error('FAIL',e.name,e.message.slice(0,120).replace(/[0-9a-z_-]{25,}/gi,'...'),
  e.stack?.split('\n').filter(s=>s.includes('selection-integrate.cjs:')).slice(-2));process.exitCode=1;});
