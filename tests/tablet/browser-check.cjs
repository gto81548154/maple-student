// Node 24. npm ci와 npm run build 후 실행한다. tests/tablet/mock.cjs가 가상 DB로 요청을 처리한다.
// SYNC_SOURCE는 권한 있는 담당자가 Cloudflare Workers의 maple-sync에서 받은 JS 원고 경로다.
// SYNC_PATCH는 서버 변경분을 담은 unified diff 경로다. 반영된 원고를 검사할 때는 빈 파일을 지정한다.
// 두 파일은 저장소 밖에서 준비한다. 브라우저 실행 파일은 CHROME 또는 WEBKIT으로 지정한다.
const {chromium}=require('playwright-core'), fs=require('node:fs'), path=require('node:path');
const {PNG}=require("pngjs"), jsQR=require("jsqr");
const {secret,students,teachers,tokens,env,send,issue,exchange,bundle}=require("./mock.cjs");
const [a,b]=students,base='https://school.invalid/';
const canonical=process.env.CANONICAL_VOCA!=="0";
const vocaPath=canonical?"/voca":"/voca.html";
let step=0, stage="init", browser,lastPage;
const seen=[],issues=[],errors=[];
const check=(v,label)=>{if(!v)throw Error(label);console.log(++step,"PASS",label)};
const width=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
const readQR=async p=>{
 const src=await p.locator('img[alt="QR"]').first().getAttribute("src");
 const {data,width,height}=PNG.sync.read(Buffer.from(src.split(",")[1],"base64"));
 return jsQR(new Uint8ClampedArray(data),width,height).data;
};
async function context(w=390,h=840){
 const c=await browser.newContext({viewport:{width:w,height:h},serviceWorkers:"block",locale:"ko-KR"});
 c.setDefaultTimeout(4200);
 c.on("page",p=>p.on("pageerror",e=>errors.push(e.name)));
 await c.addInitScript(()=>{Object.defineProperty(navigator,"clipboard",{value:{writeText:async s=>{window.testCopied=s}}})});
 await c.route("**/*",async route=>{
  try{
   const req=route.request(), u=new URL(req.url()), fn=u.pathname;
   if(u.origin===base.slice(0,-1)){
    // 모의 도메인을 벗어나지 않고 운영 사이트의 확장자 없는 최종 주소를 재현한다.
    if(canonical&&fn==="/voca.html")return await route.fulfill({contentType:"text/html",body:'<script>location.replace("/voca"+location.search)</script>'});
    const file=path.resolve("dist",'.'+(fn==='/'?'/index.html':fn==='/voca'?'/voca.html':fn));
    if(file.startsWith(path.resolve('dist')+path.sep)&&fs.existsSync(file))return await route.fulfill({path:file});
   }
   if(u.origin===(process.env.TEST_SYNC_ORIGIN || "https://sync.invalid")){
    const headers=req.headers();
    const body=req.postDataJSON()||undefined;
    if(fn==="/tablet/issue")issues.push(1);
    if(fn==="/student-bundle")seen.push({id:u.searchParams.get("id"),tablet:!!headers["x-mapl-tablet"],keyInURL:u.searchParams.get('t')?.startsWith("tab_")});
    if(fn==="/voca/progress"||fn.startsWith("/voca/books/"))return await route.fulfill({json:{success:true,books:[]},headers:{"Access-Control-Allow-Origin":"*"}});
    const resp=await send(fn+u.search,body,headers,req.method());
    return await route.fulfill({status:resp.status,body:await resp.text(),headers:Object.fromEntries(resp.headers)});
   }
   return await route.abort();
  }catch{await route.abort().catch(()=>{});}
 });
 return c;
}
async function visit(c,url){
 const p=await c.newPage();lastPage=p;
 await p.goto(url);return p;
}
const named=(p,name)=>p.getByRole('button',{name,exact:true}).first();
const wait=(p,txt)=>p.getByText(txt,{exact:true}).first().waitFor();
const body=p=>p.locator("body").innerText();
async function tabletExam(){
 stage="tablet-exam";
 // 시험 시계와 공용 접속의 만료는 별개다. 실제 시험이나 계정에 접속하지 않는다.
 for(const shared of [false,true]){
  const c=await context(360,800);
  const p=await c.newPage();lastPage=p;
  await p.clock.install();
  await p.route("**/mock/rounds",r=>r.fulfill({json:{success:true,rounds:[
    {id:"trial",year:2026,month:9,grade:1,hasAudio:true}
  ]},headers:{"Access-Control-Allow-Origin":"*"}}));
  const query=shared?"?tablet="+secret()+"#"+(await issue(a)).ticket:"?id="+a.id+"&t="+a.appToken;
  await p.goto(base+query);
  await p.getByRole("tab",{name:"더보기"}).click();
  await p.getByText("모의고사",{exact:true}).first().click();
  await p.getByText("2026년 9월 · 고1",{exact:true}).first().click();
  const banner=p.getByRole("complementary",{name:"공용 태블릿 접속 안내"});
  await p.getByText("듣기 없이 풀기 (50분)",{exact:true}).waitFor();
  if(!shared){
    check(await banner.count()===0,"개인 기기에 QR 제한 안내 없음");
    await c.close();
    continue;
  }
  check((await banner.innerText()).includes("공용 태블릿 · 시험 시간")&&await width(p),"공용 기기 시험 시간 안내");
  await p.getByText("답 입력",{exact:true}).first().click();
  check((await banner.innerText()).includes("제출하지 않은 답은 사라져요"),"답 입력 화면의 종료 안내");
  await p.getByText("← 회차 메뉴",{exact:true}).click();
  await p.getByText("듣기 없이 풀기 (50분)",{exact:true}).click();
  check(!(await banner.innerText()).includes("시험이 끝나기 전에"),"접속 여유가 있는 50분 시험");
  await p.clock.fastForward(490000);
  check(!(await banner.innerText()).includes("후 자동 종료"),"미사용 접속 종료 예고 없음");
  await p.getByText("⏱ 50분 시작",{exact:true}).click();
  await p.clock.fastForward(135000);
  check(!(await banner.innerText()).includes("후 자동 종료"),"시험 시작 터치를 반영");
  await p.clock.fastForward(470000);
  check((await body(p)).includes(a.name),"일반 모의고사 시작 후 10분 넘게 미사용 가능");
  await p.clock.fastForward(63*60000);
  await wait(p,"사용 종료");
  check(errors.length===0,"80분이 지나도 접속 유지");
  await c.close();
 }
}
async function student(){
 stage="phone";
 const phone=await context(360,800),p=await visit(phone,base+'?id='+a.id+'&t='+a.appToken);
 await wait(p,"태블릿에서 열기");
 check((await body(p)).includes(a.name)&&await width(p),"휴대폰 본인 홈·360 폭");
 await named(p,"출석 QR 열기").click();
 check(await readQR(p)==='maple-att:'+a.id+':'+a.appToken,"기존 출석 QR 실제 그림 판독");
 const attendance=p.getByRole("dialog",{name:"출석 전용 QR"});
 check(await attendance.isVisible()&&issues.length===0,"출석 QR을 열기만 해서는 태블릿 QR 발급 안 함");
 await named(attendance,"태블릿에서 열기").click();
 const device=p.getByRole("dialog",{name:"태블릿에서 열기"});
 await device.locator('img[alt="QR"]').waitFor();
 const tabletUrl=new URL(await readQR(device));
 check(issues.length===1&&tabletUrl.origin===new URL(base).origin&&tabletUrl.searchParams.has("tablet")&&
   /^#[a-f0-9]{64}$/.test(tabletUrl.hash)&&!tabletUrl.href.includes(a.appToken),"출석 창에서 일회용 태블릿 주소 발급");
 check(await p.locator('img[alt="QR"]').count()===1&&!await attendance.count(),"QR 두 개 동시 표시 방지");
 await named(device,"닫기 · 미사용 QR 취소").click();
 await attendance.locator('img[alt="QR"]').waitFor();
  check(await named(attendance,"태블릿에서 열기").evaluate(b=>document.activeElement===b),"출석 창에 돌아온 태블릿 단추로 초점 복귀");
 check(!(await exchange(tabletUrl.hash.slice(1))).success&&await readQR(attendance)==='maple-att:'+a.id+':'+a.appToken,
   "태블릿 QR 취소 후 원래 출석 QR만 복귀");
 await named(p,"닫기").click();
 stage="cancel";
 await named(p,"태블릿에서 열기").click();
 const first=await readQR(p);
 await named(p,"닫기 · 미사용 QR 취소").click();
 await p.locator("dialog[aria-labelledby=tablet-title]").waitFor({state:"detached"});
 check(!(await exchange(new URL(first).hash.slice(1))).success,"휴대폰에서 취소 후 사용 불가");
 await named(p,"태블릿에서 열기").click();
 const url=await readQR(p);
 check(url.startsWith(base+"?tablet=")&&/#[a-f0-9]{64}$/.test(url)&&!url.includes(a.appToken)&&!url.includes(a.name)&&await width(p),"태블릿 QR 판독·개인 링크 제외");
 stage="scan";
 const tablet=await context(900,1100);
 const old=await visit(tablet,base+'?id='+b.id+'&t='+b.appToken);
 await wait(old,"태블릿에서 열기");
 await old.evaluate(()=>{localStorage.setItem("maple:ink-pending","keep");localStorage.setItem("maple_points_peek_v1","{}");});
 const t=await tablet.newPage();lastPage=t;
 let asked=false;
 t.once("dialog",async d=>{asked=d.message().includes("학생 계정");await d.accept()});
 await t.goto(url);
 await wait(t,"사용 종료");
 check(asked,"기존 학생 계정이 있는 브라우저에서 공용 전환 확인");
 check((await body(t)).includes(a.name)&&!(await body(t)).includes(b.name)&&!t.url().includes(new URL(url).hash.slice(1))&&!t.url().includes(a.appToken)&&await width(t),"QR 자동 연결·이전 학생 제외·주소 정리");
 await wait(old,"태블릿 연결이 끝났어요");
 check(!(await body(old)).includes(b.name),"다른 탭의 이전 계정 잠금");
 check(seen.some(v=>v.id===a.id&&v.tablet)&&!seen.some(v=>v.keyInURL),"학생 번들 인증 헤더 분리");
 check(!/출석 QR|태블릿에서 열기|내 링크 복사/.test(await body(t)),"공용 기기에서 다른 링크 재전달 차단");
 stage="voca";
 await t.getByRole("tab",{name:"교재"}).click();
 await t.getByRole("button",{name:/단어 교재/}).click();
 await t.frameLocator('iframe[title="단어장"]').locator('body').waitFor();
 const vf=await (await t.locator("iframe[title=단어장]").elementHandle()).contentFrame(); await vf.waitForURL(base.slice(0,-1)+vocaPath+"?tablet=1");
 await vf.waitForLoadState("load"); check(vf&&vf.url()===base.slice(0,-1)+vocaPath+"?tablet=1"&&await vf.evaluate(()=>typeof STU!=="undefined"&&STU?.id==="s1"&&localStorage===parent.localStorage&&!window.indexedDB),"단어장 프레임 이름·열쇠 없이 분리");
 const voice=await vf.evaluate(async()=>{
  if(typeof window.mapleVoice?.speak!=="function")return false;
  const read=await (await import("./voice/pico.mjs")).loadVoice();
  const samples=read("apple");
  return samples.length>4000 && samples.some(x=>Math.abs(x)>.02);
 });
 check(voice,"공용 단어장에서도 예비 음성 파일로 실제 소리 데이터 생성");
 check(await t.evaluate(()=>["/voca-other","/voca.html/other","/voca/"].every(pathname=>{
  try{window.mapleTabletVoca({parent:window,location:{origin:location.origin,pathname,search:"?tablet=1"}});return false}
  catch(e){return e.message==="closed"}
 })),"비슷한 다른 주소에는 단어장 로그인 전달 안 함");
 await t.getByRole("tab",{name:"홈"}).click();
 stage="switch";
 const ticket=(await issue(b)).ticket;
 const u=base+"?tablet="+secret()+"#"+ticket;
 const next=await visit(tablet,u);
 await wait(next,"사용 종료");await wait(t,"태블릿 연결이 끝났어요");
 check((await body(next)).includes(b.name)&&!(await body(next)).includes(a.name),"두 번째 학생 연결과 이전 창 종료");
 await named(next,"사용 종료").click();
 await wait(next,"태블릿 연결이 끝났어요");
 const after=await next.evaluate(()=>JSON.stringify(localStorage));
 check(!after.includes(a.name)&&!after.includes(a.appToken)&&!after.includes("tab_")&&!after.includes(ticket),"종료 후 공용 세션의 학생·개인 키 저장 없음");
 check(await next.evaluate(()=>!Object.keys(localStorage).some(k=>k.startsWith("maple_student_bundle_")||["mapl_student_link_v1","mapl_student_keys_v1","maple_points_peek_v1"].includes(k))&&localStorage.getItem("maple:ink-pending")==="keep"),"이전 자동 로그인과 화면 사본 제거·미전송 항목 보존");
 const blocked=await visit(tablet,base+"?id="+b.id+"&t="+b.appToken);
 await wait(blocked,"태블릿 연결이 끝났어요");
 check(!/모의학생/.test(await body(blocked)),"공용 기기에서 이전 개인 링크 재진입 차단");
 await next.reload();await wait(next,"태블릿 연결이 끝났어요");
 const root=await visit(tablet,base);await wait(root,"태블릿 연결이 끝났어요");
 check(!/모의학생/.test(await body(root)),"새로고침·앱 재시작 복원 차단");
 const used=await visit(tablet,url);await wait(used,"이미 사용했거나 만료된 QR이에요");
 check(!/모의학생/.test(await body(used)),"쓴 QR 재사용 차단");
 await next.goBack().catch(()=>{});
 await next.waitForLoadState().catch(()=>{});
 check(!/모의학생/.test(await body(next)),"뒤로가기 개인정보 표시 없음");
 stage="idle";
 const fresh=await context(800,1000);
 const idle=await fresh.newPage();lastPage=idle;
 await idle.clock.install();
 await idle.goto(base+'?tablet='+secret()+'#'+(await issue(a)).ticket);
 await wait(idle,"사용 종료");
 await idle.clock.fastForward(120*60000);
 await wait(idle,"사용 종료");
 check((await body(idle)).includes(a.name),"120분 미사용 후에도 연결 유지");
 await idle.getByRole("tab",{name:"교재"}).click();
 await idle.reload();await wait(idle,"사용 종료");
 check((await body(idle)).includes(a.name),"교재 화면에서 새로고침 후 연결 유지");
 stage="hidden";
 await idle.evaluate(()=>{Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"));delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))});
 const reopened=await visit(fresh,base);
 await wait(reopened,"사용 종료");
 check((await body(idle)).includes(a.name)&&(await body(reopened)).includes(a.name),"화면 잠금 해제와 다시 열기");
 await named(reopened,"사용 종료").click();await wait(idle,"태블릿 연결이 끝났어요");
 const prior=await visit(phone,url);
 await wait(prior,"이미 사용했거나 만료된 QR이에요");
 check(await p.evaluate(()=>!localStorage.getItem("maple:shared-window")&&!!localStorage.getItem("mapl_student_link_v1")),"무효 QR로 개인 휴대폰 설정 변경 없음");
 const declined=await phone.newPage();lastPage=declined;
 let protectedLogin=false;
 declined.once("dialog",async d=>{protectedLogin=d.message().includes("공용 태블릿");await d.dismiss()});
 await declined.goto(base+'?tablet='+secret()+'#'+(await issue(b)).ticket);
 await wait(declined,"태블릿 연결이 끝났어요");
 check(protectedLogin&&await p.evaluate(()=>!localStorage.getItem("maple:shared-window")&&!!localStorage.getItem("mapl_student_link_v1")),"유효 QR도 공용 전환 취소 시 개인 로그인 유지");
 await phone.close();await tablet.close();await fresh.close();
}
async function teacher(){
 stage="teacher";
 const teacherC=await context(375,840);
 const link=(tid)=>"tid="+tid+"&tk="+tokens[tid].token;
 const teacher=await visit(teacherC,base+"?"+link('u1'));
 await named(teacher,"태블릿에서 열기").click();
 const staffQR=await readQR(teacher);
 check(staffQR.startsWith(base+"?tablet=staff-")&&!staffQR.includes(tokens.u1.token),"교직원 QR 판독·개인 링크 제외");
 const pad=await context(820,1080);
 const staff=await pad.newPage();lastPage=staff;
 await staff.clock.install();
 await staff.goto(staffQR);
 await wait(staff,"사용 종료");
 check((await body(staff)).includes(teachers[0].name)&&!staff.url().includes(new URL(staffQR).hash.slice(1)),"선생님 QR로 본인 홈 열기");
 await staff.getByRole("tab",{name:"설정"}).click();
 check(!/내 링크 복사|태블릿에서 열기/.test(await body(staff)),"교직원 태블릿에서 연결 재발급·개인 링크 복사 불가");
 await staff.clock.fastForward(121*60000);
 await wait(staff,"사용 종료");
 check((await body(staff)).includes(teachers[0].name),"선생님 121분 후 연결 유지");
 await staff.reload();await wait(staff,"사용 종료");
 check(await staff.getByRole("tab",{name:"설정"}).getAttribute("aria-selected")==="true","새로고침 후 선생님 설정 화면 복원");
 const saved=await pad.storageState();
 const values=saved.origins.flatMap(o=>o.localStorage);
 check(values.some(x=>x.name==="maple:tablet-session")&&!JSON.stringify(values).includes(tokens.u1.token)&&!JSON.stringify(values).includes(teachers[0].name),"교직원 전용 연결 키만 저장");
 await staff.close();
 const reopened=await visit(pad,base);await wait(reopened,"사용 종료");
 check((await body(reopened)).includes(teachers[0].name),"창을 닫고 다시 열어도 같은 선생님");
 await reopened.route("**/tablet/staff-resume",r=>r.abort(),{times:1});
 await reopened.reload();await wait(reopened,"연결을 확인할 수 없어요");
 await named(reopened,"다시 열기").click();await wait(reopened,"사용 종료");
 check((await body(reopened)).includes(teachers[0].name),"일시적인 통신 장애 후 다시 열기");
 const other=await visit(pad,base);await wait(other,"사용 종료");
 await named(other,"사용 종료").click();await wait(other,"태블릿 연결이 끝났어요");
 await wait(reopened,"태블릿 연결이 끝났어요");await reopened.goto(base);await wait(reopened,"태블릿 연결이 끝났어요");
 check(!(await body(reopened)).includes(teachers[0].name),"한 창에서 사용 종료 후 다른 창과 기본 주소도 종료");
 await other.goto(staffQR);await wait(other,"이미 사용했거나 만료된 QR이에요");
 check(!await other.evaluate(()=>/staff_|mapl_teacher_link|mapl_master_mk/.test(JSON.stringify(localStorage))),"종료·재사용 거절 및 로그인 미보관");
 await pad.close();
 const mixed=await context(820,1080);
 const linkQR=async()=>base+"?tablet=staff-"+secret()+"#"+(await (await send("/tablet/staff-issue",{tid:"u1",tk:tokens.u1.token})).json()).ticket;
 const one=await visit(mixed,await linkQR());await wait(one,"사용 종료");
 const two=await visit(mixed,base+"?tablet="+secret()+"#"+(await issue(a)).ticket);
 await wait(two,"사용 종료");await wait(one,"태블릿 연결이 끝났어요");
 const three=await visit(mixed,base);await wait(three,"사용 종료");
 check((await body(three)).includes(a.name)&&!(await body(three)).includes(teachers[0].name),"선생님에서 학생으로 교대 후 학생만 복원");
 const four=await visit(mixed,await linkQR());await wait(four,"사용 종료");
 await wait(two,"태블릿 연결이 끝났어요");await wait(three,"태블릿 연결이 끝났어요");
 await four.reload();await wait(four,"사용 종료");
 check((await body(four)).includes(teachers[0].name)&&!(await body(four)).includes(a.name),"학생에서 선생님으로 교대 후 선생님만 복원");
 await named(four,"사용 종료").click();await wait(four,"태블릿 연결이 끝났어요");
 await mixed.close();
 await named(teacher,"닫기 · 미사용 QR 취소").click();
 await teacher.getByRole("tab",{name:"설정"}).click();
 await wait(teacher,"내 링크 복사");
 await named(teacher,"내 링크 복사").click();
 check(await teacher.evaluate(l=>window.testCopied===l,base+"?"+link("u1"))&&await width(teacher),"검증된 선생님 본인 링크만 복사");
 const preview=await visit(teacherC,base+"?staffTab=1#"+link("u2"));
 await preview.getByRole("tab",{name:"설정"}).click();
 await wait(preview,"내 링크 복사");
 check((await body(preview)).includes(teachers[1].name)&&!preview.url().includes(tokens.u2.token)&&await preview.evaluate(()=>JSON.parse(localStorage.getItem('mapl_teacher_link_v1')).tid==='u1'),"계정관리 새 창이 기존 교사 계정 유지");
 const view=await visit(teacherC,base+'?'+link('u2')+'&id='+a.id);
 await view.getByText(a.name,{exact:true}).first().waitFor();
 check(!/내 링크 복사|태블릿에서 열기|출석 QR/.test(await body(view))&&await view.evaluate(()=>JSON.parse(localStorage.getItem('mapl_teacher_link_v1')).tid==='u1'),"교사 학생 열람과 개인 홈 구별");
 const confirmPage=await teacherC.newPage();
 let warned=false;
 confirmPage.on('dialog',async d=>{warned=d.message().includes('공용 태블릿');await d.dismiss()});
 await confirmPage.goto(base+'?tablet='+secret()+'#'+(await issue(a)).ticket);
 await wait(confirmPage,"태블릿 연결이 끝났어요");
 check(warned&&await teacher.evaluate(()=>JSON.parse(localStorage.getItem('mapl_teacher_link_v1')).tid==='u1'),"기존 교사 기기는 공용 전환 취소 가능");
 check(errors.length===0,"브라우저 예외 없음");
 await teacherC.close();
}
(async()=>{
 browser=process.env.WEBKIT ? await require("playwright-core").webkit.launch({executablePath:process.env.WEBKIT,headless:true}) : await chromium.launch({executablePath:process.env.CHROME,headless:true});
 if(!process.env.ONLY||process.env.ONLY==="student")await student();
 if(!process.env.ONLY||process.env.ONLY==="teacher")await teacher();
 if(!process.env.ONLY||process.env.ONLY==="exam")await tabletExam();
})().catch(async e=>{
 console.error("FAIL",step+1,stage,e.name,errors,e.stack?.split("\n").find(x=>x.includes("browser-check.cjs:")));
 if(lastPage&&!lastPage.isClosed()) console.log("visible",await lastPage.evaluate(()=>[...document.querySelectorAll('button,h2,strong')].slice(0,24).map(n=>n.textContent.replace(/[A-Za-z0-9_]{8,}/g,"*").slice(0,25))).catch(()=>[]));
 process.exitCode=1;
}).finally(()=>browser?.close());
