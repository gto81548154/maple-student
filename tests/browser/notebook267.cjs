// 265차수의 8쪽짜리 PDF와 판정 기준을 그대로 써서 화면 정지를 재현한다.
const {server}=require("./voice-harness/server.cjs");
const {check}=require("./notebook265.cjs");
(async()=>{
  const s=await server();
  try{
    for(const profile of ["Galaxy Tab S9","iPad Pro 11"]){
      for(const block of [170,250])await check(profile,block);
      await check(profile,0,true);
    }
  }finally{await s.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
