// Node 24. 운영 요청 금지. 기존 서버는 메모리에만 읽고, 모든 DB 요청은 SQLite에 보낸다.
// SYNC_SOURCE는 권한 있는 담당자가 Cloudflare Workers의 maple-sync에서 읽은 서버 JS 원고 경로다.
// SYNC_PATCH는 그 원고에 적용할 서버 검토용 unified diff 경로다. 이미 반영된 원고라면 빈 파일을 쓴다.
// 두 파일은 저장소 밖에 두며 인증 키나 실제 학생 자료는 필요 없다.
const fs=require("node:fs"), crypto=require("node:crypto");
const {DatabaseSync}=require("node:sqlite");
const secret=()=>crypto.randomBytes(24).toString("hex");
const database=new DatabaseSync(":memory:");
database.exec("CREATE TABLE kv_store(key TEXT PRIMARY KEY,value TEXT)");
const save=(k,v)=>database.prepare("INSERT OR REPLACE INTO kv_store VALUES(?,?)").run(k,JSON.stringify(v));
const students=["s1","s2"].map((id,i)=>({id,name:"모의학생"+(i+1),grade:"고1",appToken:secret()}));
const teachers=["u1","u2"].map((id,i)=>({id,name:"모의교사"+(i+1),approved:true,userRole:"강사"}));
const tokens=Object.fromEntries(teachers.map(t=>[t.id,{token:secret()}]));
save("stu3",students);save("users3",teachers);save("teacher_tokens3",tokens);
const env={VITE_TURSO_URL:"https://db.invalid",VITE_TURSO_AUTH_TOKEN:secret(),ADMIN_API_KEY:secret(), VIDEO_WATCH_API_KEY:secret(),STUDENT_TOKEN_OPTIONAL:"1",STUDENT_BUNDLE_REQUIRE_TOKEN:"1"};
const cell=v=>v===null?{type:"null"}:{type:typeof v==="number"?"integer":"text",value:String(v)};
async function fakeFetch(url,opts){
  if(url!=="https://db.invalid/v2/pipeline") throw Error("외부 연결 차단");
  return Response.json({results:JSON.parse(opts.body).requests.map(({stmt,type})=>{
    if(type==="close")return {type:"ok"};
    try{
      const q=database.prepare(stmt.sql);q.setReturnArrays(true);
      const rows=q.all(...(stmt.args||[]).map(a=>a.type==="integer"?Number(a.value):a.value));
      return {type:"ok",response:{type:"execute",result:{rows:rows.map(row=>row.map(cell)),affected_row_count:1}}};
    }catch(e){return {type:"error",error:{message:e.code}};}
  })});
}
function loadWorker(){
  const src=fs.readFileSync(process.env.SYNC_SOURCE,"utf8").split(/\r?\n/);
  const patch=fs.readFileSync(process.env.SYNC_PATCH,"utf8").split(/\r?\n/);
  let i=0,out=[];
  for(const line of patch.slice(2)){
    if(!line)continue;
    if(line.startsWith("@@")){
      const n=+line.match(/^@@ -(\d+)/)[1]-1;
      out.push(...src.slice(i,n));i=n;continue;
    }
    if(line[0]!=="+"&&src[i++]!==line.slice(1))throw Error("서버 원고와 변경분 불일치");
    if(line[0]!=="-")out.push(line.slice(1));
  }
  const code=out.concat(src.slice(i)).join("\n").replace("export default {","const worker = {");
  return new Function("fetch","console",code+"\nreturn {worker,vocaVerifyToken,assertStudentSelfAccess,studentKeyMatches};")(fakeFetch,{error(){},warn(){},log(){}});
}
const api=loadWorker();
async function send(path,body,headers={},method){
  const req=new Request("https://sync.invalid"+path,{method:method||(body?"POST":"GET"),headers:{"Content-Type":"application/json",...headers},body:body?JSON.stringify(body):undefined});
  return api.worker.fetch(req,env,{waitUntil:p=>p.catch(()=>{})});
}
const issue=s=>send("/tablet/issue",{id:s.id,t:s.appToken}).then(r=>r.json());
const exchange=ticket=>send("/tablet/exchange",{ticket}).then(r=>r.json());
const bundle=(s,session)=>send("/student-bundle?id="+s.id,null,{"X-Mapl-Tablet":session});
module.exports={secret,database,students,teachers,tokens,env,api,send,issue,exchange,bundle,save};
