const fs=require('fs'),assert=require('node:assert/strict'),{chromium}=require("playwright-core"),{PNG}=require("pngjs"),decode=require("jsqr");
// Run only via selection-integrate.cjs with its local database and R2 fixture.
const {send,save,tokens,secret,teachers,students}=require("./tablet/mock.cjs");
const origin="https://app.invalid";

const today="2026-12-22";
const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*, Authorization","access-control-allow-methods":"GET,POST,PUT,OPTIONS"};
tokens.admin={token:secret()};save("teacher_tokens3",tokens);save("users3",teachers.map(t=>({...t,name:"김마플",workDays:{화:"5:00",수:"6:00"}})));
const files=async p=>{
 return fs.readFileSync((process.env.TEST_ASSETS||'dist')+'/'+(p==='/'?'index.html':p));
};
let browser,phase="";
async function run(tid){
 const owner=tid==="admin",errors=[],routes=[],posts=[];let homework={mode:"pick",bookId:"wm_basic",title:"워드마스터 고등 Basic",unit:"DAY",range:[1,2,3,4],picked:{1:10},pickGoal:10};
 const setup=async(width,height,tablet)=>{
  const c=await browser.newContext({viewport:{width,height},locale:"ko-KR",timezoneId:"Asia/Seoul",serviceWorkers:"block",isMobile:true,hasTouch:true});
  c.setDefaultTimeout(6200);
  await c.route("**/*",async r=>{
   const req=r.request(),u=new URL(req.url()),p=u.pathname;
   try{
    if(u.origin===origin) {
      if(p==="/voca.html"||p==="/voca")return r.fulfill({contentType:"text/html; charset=utf-8",body:await files("/voca.html")});
      if(/^\/(?:en-ko-231|maple-dict-\d+)\.json$/.test(p))return r.fulfill({contentType:"application/json",body:await files(p)});
      if(["/staff-selection.js","/staff-selection.css","/staff-export.js","/book-drawer.css"].includes(p))
        return r.fulfill({contentType:p.endsWith(".js")?"application/javascript":"text/css",body:await files(p)});
      if(!/^\/(?:assets\/[\w.-]+\.(?:css|js)|version\.json)?$/.test(p))return r.abort();
      return r.fulfill({contentType:p==="/"?"text/html; charset=utf-8":p.endsWith(".css")?"text/css":p.endsWith(".js")?"application/javascript":"application/json",body:await files(p)});
    }
    if(u.hostname!==(process.env.TEST_SYNC_HOST||"sync.invalid"))return r.abort();
    if(req.method()==="OPTIONS"&&p==="/voca/staff-selection"){
      const res=await send(p+u.search,null,req.headers(),"OPTIONS");
      return r.fulfill({headers:Object.fromEntries(res.headers),status:res.status,body:""});
    }
    if(req.method()==="OPTIONS")return r.fulfill({headers,body:""});
    routes.push(p);
    let json={success:true},status=200;
    const token=req.headers()['x-mapl-tablet'],body=req.postDataJSON();
    if(tablet&&(u.searchParams.get("tk")||u.searchParams.get("t")))throw Error("credential in address "+[...u.searchParams.keys()].join(",")+" "+(u.searchParams.get("tk")?"tk":"")+ (u.searchParams.get("t")?"t":""));
    if(req.method()==="POST")posts.push(p);
    if(p==="/voca/staff-selection"){
      if(tablet)assert(token?.startsWith("staff_"));
      const res=await send(p+u.search,body,token?{"X-Mapl-Tablet":token}:{Authorization:req.headers().authorization},req.method());
      assert(["*",origin].includes(res.headers.get("access-control-allow-origin")));
      return r.fulfill({headers:Object.fromEntries(res.headers),json:await res.json(),status:res.status});
    }
    if(p.startsWith("/tablet/")||p==="/teacher/home"||p==="/teacher/students"||p==="/student-bundle"){
      const res=await send(p+u.search,body,token?{"X-Mapl-Tablet":token}:{},req.method());
      status=res.status; json=await res.json();
      if(p==="/teacher/home"&&status===200){
        assert.equal(json.isOwner,owner);
        json={...json,today,stafftodo:{sessions:{}},hw:homework,areas:[],checkins:{}};
      }
      if(p==="/teacher/students"&&status===200) json={...json,students:students.map(s=>({id:s.id,name:s.name,schedule:{TUE:"5:00"}})),holidays:{"2026-12-24":"학원방학","2026-12-28":"학원방학"}};
    }else if(p==="/voca/progress"&&tablet){assert(token?.startsWith("staff_"));}
    else if(p==="/voca/books-meta")json={books:[{id:"wm_basic",v:"mock",n:40}],ready:["wm_basic"]};
    else if(p==="/voca/books/wm_basic.json")json=Array.from({length:40},(_,i)=>({id:i+1,w:"maple"+i,senses:[{m:["단풍나무"]}],lec:1+Math.floor(i/10),p:"",st:"",ef:"",ed:"",wr:["가","나","다"]}));
    else if(p.startsWith("/voca/picks/"))json={1:Array.from({length:10},(_,i)=>i+1)};
    else if(p==="/voca/picks"&&req.method()==="PUT"){
      assert.equal(body.lec,2);assert.equal(body.ids.length,10);assert(token?.startsWith("staff_"));
      homework.picked[2]=10;
    }
    return r.fulfill({headers,json,status});
   }catch(e){errors.push(p+" "+e.name+ (e.message.startsWith("credential")?e.message:""));return r.abort()}
  });
  const page=await c.newPage(); page.on("pageerror",e=>errors.push(e.name+":"+e.message.slice(0,65)));
  return page;
 };
 const phone=await setup(400,1250,false),pad=await setup(820,1080,true);
 phase="휴대폰";
 await phone.goto(origin+"/?tid="+tid+"&tk="+tokens[tid].token);
 await phone.getByText("단어 선별 40개",{exact:true}).waitFor();
 await phone.evaluate(()=>document.fonts.ready);

 const click=(p,name)=>p.getByRole("button",{name,exact:true}).first().click();
 const tab=(p,name)=>p.getByRole("tab",{name,exact:true}).click();
 phase="화면 QR 해독";
 await click(phone,"태블릿에서 열기");
 const png=PNG.sync.read(await phone.locator("dialog img").screenshot());
 const code=decode(new Uint8ClampedArray(png.data),png.width,png.height);
 assert(code && code.data.startsWith(origin+"/?tablet=staff-")&&!code.data.includes(tokens[tid].token));
 phase="QR 교환 및 홈";
 await pad.goto(code.data);await pad.getByText("단어 선별 40개",{exact:true}).waitFor();
 assert(!pad.url().includes("#"+code.data.split('#')[1]));
 await click(phone,"닫기 · 미사용 QR 취소");
 phase="일반 로그인에서 새 선별 열기";
 await click(phone,"단어 선별");
 const phoneFrame=phone.frameLocator("iframe");
 await phoneFrame.locator("#pkList .pkrow").first().waitFor();
 await phoneFrame.locator("#btnShelf").click();
 await phoneFrame.locator("#staffSelectionShelf .ss-level").first().waitFor();
 assert.equal(await phoneFrame.locator("#staffSelectionShelf .ss-level").count(),owner?10:5);
 await tab(phone,"홈");
 console.log("PASS direct teacher login with bearer header",owner?"원장":"담당");
 await tab(pad,"설정");
 assert.equal(await pad.getByText("내 링크 복사").count(),0);
 phase="설정 복원과 재시작";
 await pad.reload();await pad.getByRole("tab",{name:"설정",selected:true}).waitFor();
 await pad.goto(origin+"/");await pad.getByText("단어 선별 40개",{exact:true}).waitFor();
 assert(posts.includes("/tablet/staff-resume") && !posts.includes("/tablet/staff-end"));
 await click(pad,"단어 선별");
 phase="선별 프레임";
 const f=pad.frameLocator("iframe");
 await f.locator("#pkList .pkrow").first().waitFor();
 assert.match(await f.locator("#pkLecTitle").innerText(),/2/);
 for(let i=0;i<10;i++) await f.locator("#pkList .pkrow").nth(i).click();
 await f.locator("#pkSave").click();
 await f.locator("#pkLecTitle").filter({hasText:"3"}).waitFor();
 assert.equal(await pad.locator("iframe").getAttribute("src"),"/voca.html?tablet=1");
 phase="기존 단원 → 새 선별 → 일반 교재";
 await f.locator("#btnShelf").click();
 const levels=f.locator("#staffSelectionShelf .ss-level");
 await levels.first().waitFor();
 assert.equal(await levels.count(),owner?10:5);
 await levels.nth(2).click();
 const action=f.locator('[data-word="jigak-pollute"] .ss-action');
 await action.click();
 await f.getByText("남은 단어 239개",{exact:true}).waitFor();
 await action.click();
 await f.getByText("남은 단어 240개",{exact:true}).waitFor();
 assert.equal(routes.filter(p=>p==="/voca/picks").length,1);
 assert(!posts.includes("/voca/hw-clear"));
 await f.locator("#btnShelf").click();
 await f.getByText("워드마스터 고등 Basic",{exact:true}).first().waitFor();
 console.log("PASS tablet joint selection and return, original homework intact",owner?"원장":"담당");
 await click(pad,"내 단어장");await f.getByText("워드마스터 고등 Basic",{exact:true}).first().waitFor();
 await tab(pad,"홈");await pad.getByText("20개 선별 · 20개 남음").waitFor();
 phase="학생 보기";
 await click(pad,"학생 찾기");await pad.getByRole("button",{name:/모의학생1/}).first().click();
 await pad.frameLocator("dialog iframe").getByText("보기 전용",{exact:true}).first().waitFor();
 await pad.frameLocator("dialog iframe").getByRole("button",{name:"선생님 홈"}).click();
 await pad.locator("dialog iframe").waitFor({state:"detached"});
 await tab(pad,"홈");
 phase="종료";
 await click(pad,"사용 종료");
 await pad.getByText("태블릿 연결이 끝났어요").waitFor();
 assert(posts.includes("/tablet/staff-end"));
 assert(!await pad.evaluate(()=>/staff_|mapl_teacher_link|mapl_master_mk|maple:tablet-session/.test(JSON.stringify(localStorage))));
 await pad.goto(origin+"/");await pad.getByText("태블릿 연결이 끝났어요").waitFor();
 await pad.goto(code.data);await pad.getByText("이미 사용했거나 만료된 QR이에요").waitFor();
 phase="숙제 재계산";
 homework={...homework,range:[50],picked:{50:7},pickDone:true,done:{at:"15:00"}};
 await click(phone,"새로고침"); await phone.getByText("단어 선별 7개").waitFor(); await phone.getByText("오늘 할 일을 마쳤어요").waitFor();
 homework=null;await click(phone,"새로고침");await phone.getByText("오늘은 등록된 할 일이 없습니다.").waitFor();
 assert.deepEqual(errors,[]);assert(routes.includes("/voca/progress"));
 console.log("PASS",process.env.TEST_SYNC_HOST?"공개 배포 파일":"로컬 빌드",owner?"원장":"선생님","실제 QR 해독→가상 서버→태블릿 연결→새로고침과 기본 주소 복원, 실제 단어장 두 번째 단원 10개 저장·세 번째 단원 이동·남은 20개 표시, 학생 열람·복귀, 종료·재사용 거절, 40/7/없음");
 await phone.context().close(); await pad.context().close();
}
module.exports=(async()=>{browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});await run("u1");await run("admin");})().catch(e=>{console.error("FAIL",phase,e.name,e.message.replace(/[a-f0-9]{24,}/g,"...").slice(0,330));process.exitCode=1}).finally(()=>browser?.close());
