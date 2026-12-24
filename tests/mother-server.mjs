// 마플싱커 2단계(12-24 판 c659cfa5)의 주고받는 모양을 흉내 낸 가짜 서버. 실제 학생 기록은 없다.
// rev는 서버 시각으로 만든 큰 수다. 다르기만 해도 409이고, 지웠거나 낸 칸이면 draft가 null이다.
export function fakeMother({count=45,rounds=12,clock=()=>Date.now()}={}){
  const drafts=new Map(),attempts=[],calls=[];
  const iso=()=>new Date(clock()).toISOString();
  const keyOf=b=>[b.studentId,b.bookId,b.code,b.round,b.first,b.homeworkId??"p"].join("_");
  const own=b=>[b.studentId,b.bookId,b.code].join("_")+"_";
  const server={drafts,attempts,calls,mode:"ok",
    handle(path,body){
      calls.push({path,body});
      if(server.mode==="offline")throw new Error("offline");
      if(server.mode==="old")return {status:404,data:{success:false}};
      if(server.mode==="denied")return {status:403,data:{success:false,error:"본인 계정으로 다시 접속해 주세요."}};
      if(server.mode==="down")return {status:503,data:{success:false}};
      if(path==="/mother/state")return {status:200,data:{success:true,
        drafts:[...drafts].filter(([k,d])=>k.startsWith(own(body))&&!attempts.some(a=>a.key===k&&a.at>d.at))
          .map(([,{round,first,homeworkId,answers,seed,rev,at}])=>({round,first,homeworkId,answers,seed,rev,at})),
        attempts:attempts.filter(a=>a.key.startsWith(own(body))).map(({key,id,...a})=>a)}};
      if(path==="/mother/draft"){
        const key=keyOf(body),cur=drafts.get(key),len=count-body.first+1;
        if(!(body.round>=1&&body.round<=rounds))return {status:400,data:{success:false}};
        if(body.op==="clear"){drafts.delete(key);return {status:200,data:{success:true}};}
        if(body.op!=="save"||!/^[0-5]+$/.test(body.answers)||body.answers.length!==len||!/^[a-z0-9-]{20,64}$/i.test(body.seed)||
          !Number.isInteger(body.rev))return {status:400,data:{success:false}};
        if(cur&&cur.answers===body.answers&&cur.seed===body.seed)return {status:200,data:{success:true,rev:cur.rev,at:cur.at}};
        const live=cur&&!attempts.some(a=>a.key===key&&a.at>=cur.at)?cur:null;
        if((live?.rev||0)!==body.rev)return {status:409,data:{success:false,error:"다른 기기에서 쓴 답이 있어요.",draft:live}};
        if(/^0+$/.test(body.answers)){drafts.delete(key);return {status:200,data:{success:true,rev:0,at:null}};}
        const next={round:body.round,first:body.first,homeworkId:body.homeworkId,answers:body.answers,seed:body.seed,rev:Math.max(clock(),(live?.rev||0)+1),at:iso()};
        drafts.set(key,next);
        return {status:200,data:{success:true,rev:next.rev,at:next.at}};
      }
      if(path==="/mother/grade"){
        const first=body.readingOnly?18:1,key=keyOf({...body,first});
        const old=attempts.find(a=>a.id===body.id);
        // 가짜 정답은 모두 3번이다.
        const wrong=body.answers.flatMap((v,i)=>v===3?[]:[i+first]);
        const total=count===45?(first===18?63:100):count===8?21:29,extra=total-2*body.answers.length;
        const score=total-2*wrong.length-Math.min(wrong.length,extra);
        const blanks=body.form===2;
        if(!body.answers.every(v=>v>=(blanks?0:1)))return {status:400,data:{success:false,error:"모든 문항에 답을 표시해 주세요."}};
        if(!body.answers.some(Boolean))return {status:400,data:{success:false,error:"답을 하나 이상 골라 주세요."}};
        const tries=()=>attempts.filter(a=>a.key===key);
        if(!old&&blanks&&tries().length>=2)return {status:409,data:{success:false,error:"이 회차는 두 번까지 응시할 수 있어요."}};
        const row=old||{key,id:body.id,round:body.round,first,homeworkId:body.homeworkId??null,homeworkDay:body.homeworkDay??null,
          at:iso(),score,total,wrong,answers:body.answers.join("")};
        if(!old)attempts.push(row);
        if(blanks)drafts.delete(key);
        return {status:200,data:{success:true,result:{score:row.score,total,wrong:row.wrong,homeworkId:row.homeworkId,
          ...(blanks&&{attempt:tries().indexOf(row)+1})}}};
      }
      return {status:404,data:{success:false}};
    }};
  return server;
}
