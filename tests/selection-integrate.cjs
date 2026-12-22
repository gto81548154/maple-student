// Input: unchanged 171 worker on stdin. Tests only, using the existing memory SQLite fixture.
// Never copy the worker, staff links, or live credentials into this repository.
const {readFileSync}=require('node:fs');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {readBooks}=require('../server/selection/prepare.mjs');
const {resolveCandidate,readBase}=require('../server/selection/candidate.mjs');
const {buildWorker}=require('../server/selection/release.mjs');
const {assertSelection,checkReleaseSource}=require('../server/selection/verify.mjs');
const source=readBase(readFileSync(0,'utf8'));
const books=readBooks(readFileSync(process.env.SELECTION_SOURCE,'utf8'));
const snapshot=readFileSync(process.env.SELECTION_CANDIDATE,'utf8');
const payload={worker:source,accounts:{jigak:'u1',sukje:'u2'}};
const dataText=readFileSync(process.env.SELECTION_SOURCE,'utf8');
const prepared=buildWorker(payload,dataText,snapshot);
assert.throws(()=>buildWorker(payload,dataText+' ',snapshot));
assert.throws(()=>buildWorker({...payload,worker:source+' '},dataText,snapshot));
assert.throws(()=>buildWorker({...payload,accounts:{jigak:'u1',sukje:'u1'}},dataText,snapshot));
console.log('PASS release assembly in memory with mock IDs, changed source, data and duplicate IDs rejected');
assert.throws(()=>assertSelection(source));
assert.throws(()=>checkReleaseSource(snapshot));
assert.throws(()=>checkReleaseSource(prepared.replaceAll('env.PRINT_FILES.put(', 'skipPersist(')));
assert.ok(checkReleaseSource(prepared));
assert.throws(()=>assertSelection(prepared.replace('return handleStaffSelection(', 'return wrongRoute(')));
assert.throws(()=>resolveCandidate(source,snapshot+' ',books,{jigak:'u1',sukje:'u2'}));
console.log('PASS rejected old worker, unfilled template, missing route, missing save and changed source');
function load(code){
  process.env.SYNC_SOURCE='memory:selection';
  process.env.SYNC_PATCH='memory:patch';
  fs.readFileSync=(file,...args)=>file==='memory:selection'?code:
    file==='memory:patch'?'':readFileSync(file,...args);
  try {return require('./tablet/mock.cjs');}
  finally {fs.readFileSync=readFileSync;}
}
const previous=load(source);
delete require.cache[require.resolve('./tablet/mock.cjs')];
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
    return send('/voca/staff-selection?id='+session,payload,
      {Authorization:'Bearer '+(tokens[as]?.token||students[0].appToken)},payload?'PUT':'GET');
  };
  assert.equal((await ask('u1',null,'u2')).status,403);
  assert.equal((await ask('admin',null,'u1')).status,403);
  assert.equal((await ask('s1')).status,403);
  const get=async tid=>{
    const r=await ask(tid);
    assert.equal(r.status,200);
    const data=await r.json();
    assert.equal(data.feature,'staff-selection/v1');
    return data.groups;
  };
  assert.deepEqual((await get('admin')).map(g=>g.rows.length),[1201,1115]);
  assert.deepEqual((await get('u1')).map(g=>g.key),['jigak']);
  assert.deepEqual((await get('u2')).map(g=>g.key),['sukje']);
  const edit={id:'jigak-0401',action:'remove',rev:0};
  assert.equal((await ask('u2',edit)).status,403);
  assert.equal((await ask('u1',edit)).status,200);
  assert.equal((await ask('admin',edit)).status,409);
  assert.equal((await ask('admin',{...edit,rev:1,action:'restore'})).status,200);
  const word=(await get('u1'))[0].rows.find(x=>x.id===edit.id);
  assert.equal(word.status,'남김');
  assert.equal(word.editor,'원장');
  const bucket=env.PRINT_FILES;
  assert.deepEqual((await bucket.list()).objects.map(o=>o.key),['staff-selection/v1/jigak.json']);
  const key='staff-selection/v1/jigak.json';
  assert.equal(await bucket.put(key,'stale',{onlyIf:{etagDoesNotMatch:'*'}}),null);
  assert.equal(await bucket.put(key,'stale',{onlyIf:{etagMatches:'old'}}),null);
  console.log('PASS 171 + selection in memory, SQLite staff auth, local R2 conditional put, scopes, edits, no legacy writes');
}
async function run(){
  const {Miniflare}=require('miniflare');
  const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("fixture")}}',
    r2Buckets:['PRINT_FILES'],r2Persist:false,host:'127.0.0.1'});
  try{
    env.PRINT_FILES=await mf.getR2Bucket('PRINT_FILES');
    previous.env.PRINT_FILES=env.PRINT_FILES;
    const oldResponse=await previous.send('/voca/staff-selection?id=__teacher__u1',null,
      {Authorization:'Bearer '+previous.tokens.u1.token},'GET');
    console.log('Frozen 171 GET before merge',oldResponse.status);
    assert.notEqual(oldResponse.status,403,'권한 없음과 기능 없음 구별 필요');
    await verify();
    if(process.env.SELECTION_LAB) await require('./selection-lab.cjs');
  }finally {await mf.dispose();}
}
run().catch(e=>{console.error('FAIL',e.name,e.message.slice(0,120).replace(/[0-9a-z_-]{25,}/gi,'...'),
  e.stack?.split('\n').filter(s=>s.includes('selection-integrate.cjs:')).slice(-2));process.exitCode=1;});
