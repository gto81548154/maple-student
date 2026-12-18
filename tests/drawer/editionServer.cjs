// 메모리 DB와 가짜 R2만 쓴다. SYNC_SOURCE와 SYNC_PATCH는 기존 drawer 검사와 같다.
const assert=require("node:assert/strict");
const {students:[s],env,send}=require("../tablet/mock.cjs");
let obj=null,version=0;
env.PRINT_FILES={
  async get(){return obj},
  async put(key,text,{onlyIf}){
    if(onlyIf instanceof Headers ? (obj && onlyIf.get("If-None-Match")==="*") :
        onlyIf && obj?.etag!==onlyIf.etagMatches)return null;
    return obj={etag:"fake"+(++version),json:async()=>JSON.parse(text)};
  },
};
(async()=>{
  const qs="?id="+s.id+"&t="+s.appToken;
  const path="/voca/progress"+qs;
  const first=await send(path);
  assert.equal(first.status,200);assert.equal(await first.json(),null);
  assert.equal(first.headers.get("X-Voca-Revision"),"new");
  const put=(rev,n)=>send(path+"&rev="+rev,{books:{wm_sn:{round:n}}},{},"PUT");
  assert.equal((await put("new",2)).status,200);
  assert.equal((await put("new",1)).status,409);
  const next=await send(path);
  assert.equal(next.headers.get("X-Voca-Revision"),"fake1");
  assert.equal((await put("fake1",3)).status,200);
  assert.equal((await put("fake1",1)).status,409);
  assert.equal((await (await send(path)).json()).books.wm_sn.round,3);
  assert.equal((await send("/voca/progress?id="+s.id+"&t=bad")).status,403);
  const date=new Date().toISOString().slice(0,10);
  const res=await send("/voca/hw-clear"+qs,{date,book:"wm_sn26",assignedAs:"wm_sn",lecs:[1,2,3],n:30,w:2});
  assert.equal(res.status,200);
  const read=await send("/voca/hw-status"+qs+"&date="+date);
  assert.match(await read.text(),/"assignedAs"\s*:\s*"wm_sn"/);
  console.log("PASS first save, stale phone, tablet, exact stamp, authorization");
})().catch(err=>{console.error(err.message.slice(0,200));process.exitCode=1});
