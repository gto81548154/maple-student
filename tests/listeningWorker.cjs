// node tests/listeningWorker.cjs 에 검증할 서버 원고를 표준 입력으로 전달한다.
// 실제 계정·DB를 쓰지 않는다. 같은 SQL을 가상 DB에 실행해 동시 저장도 검사한다.
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const { randomBytes } = require("node:crypto");
function setup(source) {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE kv_store(key TEXT PRIMARY KEY,value TEXT)");
  const save = (key,v) => db.prepare("INSERT OR REPLACE INTO kv_store VALUES (?,?)").run(key, JSON.stringify(v));
  const secret = () => randomBytes(32).toString("hex");
  const students = ["test1","test2","test3"].map((id,i) => ({ id, name: "가상", grade: "고2", appToken: secret(), paused: i === 2 }));
  save("stu3", students);
  const env = { VITE_TURSO_URL: "https://db.invalid", VITE_TURSO_AUTH_TOKEN: secret(), STUDENT_TOKEN_OPTIONAL: "1" };
  const cell = v => v === null ? {type:"null"} : { type:typeof v === "number" ? "integer" : "text", value:String(v) };
  async function fakeFetch(url, opts) {
    if (url !== env.VITE_TURSO_URL + "/v2/pipeline") throw Error("외부 연결 금지");
    return Response.json({results: JSON.parse(opts.body).requests.map(({stmt,type}) => {
      if (type === "close") return {type:"ok"};
      const q = db.prepare(stmt.sql);
      q.setReturnArrays(true);
      const rows = q.all(...(stmt.args || []).map(a => a.type === "integer" ? Number(a.value) : a.value ?? null));
      const count = db.prepare("SELECT changes() AS n").get().n;
      return {type:"ok", response:{type:"execute", result:{ rows:rows.map(row => row.map(cell)), affected_row_count:count }}};
    })});
  }
  const code = source.replace("export default {", "const worker = {");
  const worker = new Function("fetch","console",code + "\nreturn worker;")(fakeFetch, {error(){},warn(){},log(){}});
  const send = (body, path = "/listen/progress") => worker.fetch(new Request("https://sync.invalid" + path, {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
  }), env, {waitUntil: p => p.catch(() => {})});
  return {send, db, students};
}
async function check(source) {
  const {send, db, students:[a,b,c]} = setup(source);
  const empty = { epoch:0, rev:0, cursor:"", records:{} };
  const base = { studentId:a.id, t:a.appToken, examId:"2024-03-g2", progress:empty, action:"sync" };
  async function post(changes, status = 200) {
    const r = await send({...base,...changes});
    assert.equal(r.status, status);
    assert.match(r.headers.get("Cache-Control"), /no-store/);
    const data = await r.json();
    assert.equal(data.success,status === 200);
    return data.progress;
  }
  for (const change of [{t:""},{t:b.appToken},{studentId:b.id},{studentId:c.id,t:c.appToken}]) await post(change,403);
  for (const change of [{examId:"other"},{progress:{...empty,records:{bad:{plays:2}}}},
    {progress:{...empty,records:{"1-1":{plays:3,seen:false,done:false}}}}]) await post(change,400);
  assert.deepEqual(await post({}),empty);
  const first = {plays:1, seen:false, done:false, first:"a".repeat(32)};
  const view = {plays:0, seen:true, done:true};
  const one = {...empty,cursor:"6-1",records:{"6-1":first}};
  const edit = progress => post({action:"update",progress});
  const saved = await edit(one);
  assert.equal(saved.rev,1);
  assert.deepEqual(await edit(one),saved);
  assert.deepEqual(await post({}),saved);
  assert.deepEqual(await post({studentId:b.id,t:b.appToken}),empty);
  assert.deepEqual(await post({examId:"2024-03-g1"}),empty);
  await Promise.all([edit({...one,records:{"6-1":{...first,first:"b".repeat(32)}}}),
    edit({...one,records:{"14-2":view}}),edit({...one,records:{"16~17-6":view}})]);
  const merged = await post({});
  assert.equal(merged.records["6-1"].plays,2);
  assert.deepEqual(merged.records["14-2"],view);
  assert.deepEqual(merged.records["16~17-6"],view);
  const ticket = await (await send({id:a.id,t:a.appToken},"/tablet/issue")).json();
  const session = await (await send({ticket:ticket.ticket},"/tablet/exchange")).json();
  assert.ok(session.session);
  assert.deepEqual(await post({t:session.session}),merged);
  await post({t:session.session,studentId:b.id},403);
  await post({action:"reset",progress:saved},403);
  await post({action:"reset",progress:merged,format:2},403);
  assert.deepEqual(await post({}),merged);
  const keyA="a".repeat(24),keyB="b".repeat(24);
  const add=(key,n,at,cursor)=>post({action:"update",format:2,progress:{
    ...merged,at,cursor,records:{"6-1":{plays:n+2,by:{[key]:n},seen:false,done:false}}}});
  const newer=await add(keyB,3,20,"6-2");
  const both=await add(keyA,5,10,"6-1");
  assert.equal(newer.records["6-1"].plays,5);
  assert.equal(both.records["6-1"].plays,10);
  assert.equal(both.cursor,"6-2");
  assert.deepEqual(await add(keyA,5,10,"6-1"),both);
  const later=await add(keyA,6,30,"14-1");
  assert.equal(later.cursor,"14-1");
  assert.equal(later.records["6-1"].plays,11);
  assert.equal((await post({})).records["6-1"].plays,2);
  assert.deepEqual(await post({format:2}),later);
  await post({format:2,progress:{...one,records:{"6-1":{...first,by:{[keyB]:4}}}}},400);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM kv_store WHERE key LIKE 'listenProgress3_%'").get().n,1);
  console.log("PASS 본인·태블릿·정지 계정, 회차 분리, 이전 2회 보존, 두 기기 11회, 지연 위치, 구버전 호환, 학생 초기화 거절");
}
module.exports = {setup,check};
if (require.main === module) check(require("node:fs").readFileSync(0,"utf8")).catch(e => {
  console.error("FAIL",e.name,e.code,e.stack?.split("\n").find(line => line.includes("listeningWorker.cjs"))?.trim().slice(-95));
  process.exitCode = 1;
});
