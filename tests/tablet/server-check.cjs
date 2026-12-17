const {secret,database:db,students,teachers,tokens,env,api,send,issue,exchange,bundle,save}=require("./mock.cjs");
const [a,b]=students;
let step=0;
function check(v,n){if(!v)throw Error(n);console.log(++step,"PASS",n);}
(async()=>{
 const r=await issue(a);
 check(r.ttl===90000&&r.ticket&&!JSON.stringify(r).includes(a.appToken),"QR 기한과 비공개");
 const both=await Promise.all([exchange(r.ticket),exchange(r.ticket)]);
 const live=both.find(v=>v.success);
 check(live?.id===a.id&&both.filter(v=>v.success).length===1&&live.ttl===3600000,"동시 스캔 한 번만 연결");
 const stored=JSON.stringify(db.prepare("SELECT * FROM maple_tablet").all());
 check([a.appToken,live.session,r.ticket].every(v=>!stored.includes(v)),"DB 원문 저장 없음");
 const own=await bundle(a,live.session),obj=await own.json();
 check(own.status===200&&obj.success&&!JSON.stringify(obj).includes(a.appToken),"실제 학생 번들 응답과 영구 키 제외");
 check((await bundle(b,live.session)).status===403,"다른 학생 번들 차단");
 check((await api.vocaVerifyToken(env,a.id,live.session)).id===a.id,"단어장 본인 확인");
 check((await send("/chat/list",{id:a.id,t:live.session})).ok,"본인 대화 읽기");
 check((await send("/chat/list",{id:b.id,t:live.session})).status===403,"다른 학생 대화 차단");
 check(!(await issue({...a,appToken:live.session})).success&&!(await issue({...a,appToken:tokens.u1.token})).success,"태블릿 재발급과 교사 키로 발급 차단");
 check((await send("/teacher/home?tid=u1&tk="+live.session)).status===403,"교사 홈 권한 분리");
 check((await send("/teacher/token-status",null,{Authorization:"Bearer "+env.VIDEO_WATCH_API_KEY})).status===401,"학생 공용 키로 계정 링크 조회 차단");
 check((await send("/teacher/token-status",null,{Authorization:"Bearer "+env.ADMIN_API_KEY})).ok,"관리자 링크 현황 유지");
 env.PRINT_FILES={
  head:async()=>({size:2}),
  get:async()=>({size:2,body:"ok",writeHttpMetadata:h=>h.set("Cache-Control","public, max-age=3600")})
 };
 const ownAudio=await send("/files/rec/s1/sample.mp3?sid=s1",null,{"X-Mapl-Tablet":live.session});
 check(ownAudio.ok&&ownAudio.headers.get("cache-control")==="private, no-store","모의 녹음 파일 캐시 금지");
 const otherAudio=await send("/files/rec/s2/sample.mp3?sid=s2",null,{"X-Mapl-Tablet":live.session});
 check(!otherAudio.ok,"다른 학생 녹음파일 거절");
 const req=new Request("https://sync.invalid/tablet/issue",{method:"OPTIONS"});
 const preflight=await api.worker.fetch(req,env,{});
 check(preflight.ok&&preflight.headers.get("access-control-allow-headers").includes("X-Mapl-Tablet"),"태블릿 헤더 사전 요청");
 const old=await issue(a),fresh=await issue(a);
 check(!(await exchange(old.ticket)).success,"새 QR 발급 시 이전 QR 폐기");
 await send("/tablet/cancel",{ticket:fresh.ticket});
 check(!(await exchange(fresh.ticket)).success&&(await bundle(a,live.session)).ok,"연결 전 취소는 기존 연결과 분리");
 const stale=await issue(b);
 db.exec("UPDATE maple_tablet SET ticket_until=0");
 check(!(await exchange(stale.ticket)).success,"만료된 QR 거절");
 const newer=await exchange((await issue(a)).ticket);
 check((await bundle(a,live.session)).status===403,"같은 학생의 이전 태블릿 세션 무효");
 await send("/tablet/end",{session:newer.session});
 check((await bundle(a,newer.session)).status===403,"종료 뒤 서버도 차단");
 const expired=await exchange((await issue(a)).ticket);
 db.exec("UPDATE maple_tablet SET session_until=0");
 check((await bundle(a,expired.session)).status===403,"태블릿 세션 기한 종료");
 const rotated=await exchange((await issue(a)).ticket);
 save("stu3",[{...a,appToken:secret()},b]);
 check((await bundle(a,rotated.session)).status===403,"개인 링크 변경 감지");
 save("stu3",[{...a,paused:true},{...b,deleted:true}]);
 check(!(await issue(a)).success&&!(await issue(b)).success,"정지·삭제 학생 차단");
 save("stu3",students);
 check(!(await send("/attendance/check",{studentId:a.id,appToken:rotated.session},{Authorization:"Bearer "+env.ADMIN_API_KEY})).ok,"태블릿 임시 키와 출결 키 분리");
 check((await send("/attendance/check",{studentId:a.id,appToken:a.appToken,mode:"in"},{Authorization:"Bearer "+env.ADMIN_API_KEY})).ok,"가상 출결 기존 처리");
 check((await send("/student-bundle?id="+a.id+"&t="+a.appToken)).ok,"휴대폰 원래 접속 유지");
})().catch(e=>{console.error("FAIL",step+1,e.message.slice(0,54));process.exitCode=1;});
