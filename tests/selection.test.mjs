import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The academy's source data is kept outside the app. The release check always sets SELECTION_SOURCE.
const suite=process.env.SELECTION_SOURCE ? test : test.skip;
const ctx=process.env.SELECTION_SOURCE ? await import('./selection-fixture.mjs') : null;
async function groups(m,user='admin'){
  const r=await m.call(user);
  assert.equal(r.status,200);
  assert.equal(r.headers.get('Cache-Control'),'private, no-store');
  return (await r.json()).groups;
}
const change=(id,rev,action,to)=>({id,rev,action,to});
const sample=change('jigak-0401',0,'remove');
suite('깨진 기록만 격리하고 정상 종류와 권한을 유지한다',async()=>{
  const m=ctx.fixture();
  const broken='staff-selection/v1/sukje.json';
  m.records.set(broken,{body:'{',etag:'bad'});
  const partial=await (await m.call('admin')).json();
  assert.deepEqual(partial.groups.map(x=>x.key),['jigak']);
  assert.deepEqual(partial.unavailable,[{key:'sukje',title:'숙제 미완료 단어 선별'}]);
  assert.equal((await m.call('staff-B')).status,503);
  assert.equal((await m.call('admin',{...sample,id:'sukje-0401'})).status,503);
  assert.equal((await m.call('admin',sample)).status,200);
  assert.equal(m.records.get(broken).body,'{');
  assert.deepEqual((await (await m.call('staff-A')).json()).unavailable,[]);
  const expired=await m.call('staff-A',null,'staff-B');
  assert.equal(expired.status,403);
  assert.equal((await expired.json()).loginRequired,true);
  assert.deepEqual(await (await m.call('staff-C')).json(),{});
});
suite('단계 이동은 원래 단계와 제외 상태를 보존하고 다른 종류로는 이동하지 않는다',async()=>{
  const m=ctx.fixture();
  const move=change(sample.id,0,'move',4);
  for(const to of [0,3,6,'sukje',null])
    assert.equal((await m.call('staff-A',{...move,to})).status,400);
  assert.equal((await m.call('staff-B',move)).status,403);
  assert.equal((await m.call('staff-A',move)).status,200);
  m.reset();
  const g=await groups(m);
  assert.deepEqual([count(g,3),count(g,4),item(g).original,item(g).level],[199,201,3,4]);
  await m.call('admin',change(move.id,1,'remove'));
  await m.call('admin',change(move.id,2,'move',1));
  const updated=await groups(m);
  assert.deepEqual([item(updated).status,item(updated).original,item(updated).level,count(updated,1)],['뺌',3,1,200]);
});
suite('예비 단어 316개 뺀 이유 · 넣기 중복 차단 · 목표 초과 허용',async()=>{
  const m=ctx.fixture();
  const spare=(await groups(m)).flatMap(g=>g.rows).filter(w=>w.status==='예비' && w.reason);
  assert.equal(spare.length,316);
  const x=change(spare[0].id,0,'include');
  assert.equal((await m.call('staff-A',x)).status,200);
  assert.equal((await m.call('staff-A',x)).status,409);
  assert.equal((await m.call('staff-A',{...x,rev:1})).status,400);
  const g=await groups(m);
  assert.equal(count(g,1),201);
  assert.equal(item(g,x.id).status,'남김');
  assert.equal(item(g,x.id).initial,'예비');
});
const item=(g,id=sample.id)=>g.flatMap(g=>g.rows).find(w=>w.id===id);
const count=(g,l)=>g[0].rows.filter(w=>w.status==='남김' && w.level===l).length;

suite('10개 단어장 · 2316개 원본과 표시 정보 일치',async()=>{
  const all=await groups(ctx.fixture());
  const words=all.flatMap(g=>g.rows);
  assert.equal(new Set(words.map(w=>w.id)).size,2316);
  const raw=JSON.parse(readFileSync(process.env.SELECTION_SOURCE,'utf8').replace(/^\uFEFF/,''));
  const map=new Map(words.map(w=>[w.id,w]));
  for(const v of raw.단어) {
    const w=map.get(v.id);
    assert.deepEqual([w.word,w.meaning,w.num,w.level,w.original,w.status,w.reason,w.check,w.rev],
      [v.단어,v.뜻,v.번호,v.단계,v.단계,v.상태,v['뺀 이유']||'',!!v.확인,0]);
  }
  assert.equal(words.filter(w=>w.check).length,171);
  for(const g of all) for(let n=1;n<=5;n++) assert.equal(count([g],n),200);
});

suite('담당 구분 · 다른 계정 사칭과 범위 밖 변경 거절',async()=>{
  const m=ctx.fixture();
  assert.deepEqual((await groups(m,'staff-A')).map(g=>g.key),['jigak']);
  assert.deepEqual((await groups(m,'staff-B')).map(g=>g.key),['sukje']);
  for (const r of [await m.call('admin',null,'staff-A'),await m.call('staff-C'),await m.call('pupil'),
    await m.call('staff-B',sample),await m.call('staff-A',{...sample,id:'sukje-0001'}),
    await m.call('admin',{...sample,id:'missing'})]) assert.equal(r.status,403);
  assert.equal(m.records.size,0);
});

suite('빼기와 되돌리기 · 담당자와 원장의 공동 기록 · 중복 등록 방지',async()=>{
  const m=ctx.fixture();
  assert.equal((await m.call('staff-A',{...sample,actor:'admin',editor:'위조',status:'예비',level:4})).status,200);
  m.reset(); m.reset();
  const latest=await groups(m);
  assert.equal(count(latest,3),199);
  assert.equal(item(latest).editor,'담당 가');
  assert.equal(item(latest).level,3);
  assert.equal((await m.call('admin',sample)).status,409);
  assert.equal((await m.call('admin',change(sample.id,1,'restore'))).status,200);
  const fresh=await groups(m,'staff-A');
  assert.equal(count(fresh,3),200);
  assert.equal(item(fresh).editor,'원장');
  assert.ok(Date.parse(item(fresh).time));
  assert.deepEqual([...m.records.keys()],['staff-selection/v1/jigak.json']);
});

suite('첫 저장과 이후 동시 수정의 충돌 감지 · 데이터 오류 때 덮어쓰기 방지',async()=>{
  const m=ctx.fixture();
  const race=async payload=>{
    const calls=await Promise.all(['admin','staff-A'].map(who=>m.call(who,payload)));
    assert.deepEqual(calls.map(r=>r.status).sort(),[200,409]);
  };
  await race(sample);
  await race(change('jigak-0402',0,'remove'));
  assert.equal(count(await groups(m),3),198);
  const obj=[...m.records.values()][0];
  obj.body='bad';
  assert.equal((await m.call('staff-A')).status,503);
  assert.equal((await m.call('staff-A',sample)).status,503);
  assert.equal(obj.body,'bad');
});
