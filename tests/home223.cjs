// 빌드한 학생앱과 public/voca.html을 사용한다. 모든 브라우저 요청은 가상으로 처리한다.
// VITE_STUDENT_SYNC_API_URL=https://worker.invalid/student-bundle 로 빌드 후 node tests/home223.cjs
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const origin="https://preview.test",day="2026-12-21",sid="virtual";
const dist=process.env.HOME_BUILD || path.resolve(__dirname,"../dist");
const shots=process.env.HOME_SHOTS;
const fakeWords=Array.from({length:20},(_,i)=>({
  id:i+1,lec:i<10?1:2,w:(i<10?"sample":"other")+String(i+1),p:"",st:"",
  senses:[{m:["가상 뜻 "+(i+1)]}],ef:"",ed:"",wr:["보기 하나","보기 둘","보기 셋"]
}));
function fixture(mode){
  const text="단어-워드마스터 하이스트 DAY 1 앱 단어 통과";
  const first=mode==="paperReading"?"독해 3강 풀기":
    mode==="paperMemory"?"단어-워드마스터 하이스트 DAY 3 외우기":
    mode.startsWith("paper")?"":
    mode==="third"?"시험지 챙겨오기\n정규 교재 챙겨오기\n"+text:
    mode==="manualSchool"?"내신-교과서 5~6과 → 앱 단어 통과":
    mode==="manualOther"||mode==="otherDone"?text+"\n문법 7쪽 풀기":text;
  const check=mode==="third"?{step1_0:"fail:다음 수업에",step1_1:"fail:다음 수업에"}:{};
  if(mode==="paperChecked")check.step2_0=true;
  if(mode.startsWith("manual"))check.step1_0=mode==="manual" ? true : "done";
  if(mode==="otherDone")check.step1_1=true;
  if(mode==="cleared")check.step1_0="__todo_clear__";
  if(mode==="retry")check.step1_0="fail:첫 단원부터 다시 외우기";
  const words=mode==="both"?{[day.slice(0,7)]:{words:Object.fromEntries(
    ["sun","moon","river","star","tree"].map((word,i)=>[word,{word,wordKey:word,status:"active",correctAnswers:["가상 뜻 "+i],firstWrongAt:day}]))}}:{};
  return {student:{id:sid,name:"가상학생",school:"예시고",grade:"고1",schedule:{MON:"5:00"},assignedBooks:{vocab:["va"]}},
    curriculum:{drawer:[{bookId:"va",areaId:"vocab",name:"워드마스터 하이스트"}]},
    todos:{[day]:{[sid]:{steps5:{step1:first,step2:"단어-워드마스터 하이스트 DAY 2 단어 TEST"}}}},
    checklistData:{[day]:{[sid]:check}},records:{},videos:[],makeups:[],vocabWrongWords:words,
    vocaHw:mode==="passed"?{[day]:{b:"wm_hi",l:[1],k:"test"}}:{}};
}
const save=async(p,name)=>{
  if(!shots)return;
  await p.mouse.move(1,1);
  const rect=await p.locator(".mh-flow, .mh-todo").last().boundingBox();
  const width=p.viewportSize().width;
  await p.screenshot({path:path.join(shots,name+".png"),clip:{x:0,y:0,width,height:Math.ceil(rect.y+rect.height+12)}});
};
async function checkPaperOnly(p,mode,payloads){
  const home=p.locator(".mh-home"),tasks=p.locator(".mh-flow li");
  assert.doesNotMatch(await home.innerText(),/미리 연습|종이 단어|DAY 2|아직 안 봄|단어 숙제 통과/);
  assert.match(await p.locator(".mh-links").last().innerText(),/단어 공부/);
  if(mode==="paperReading"||mode==="paperMemory"){
    assert.equal(await tasks.count(),1);
    assert.match(await tasks.innerText(),mode==="paperReading"?/독해 3강 풀기/:/DAY 3 외우기/);
    return;
  }
  assert.equal(await tasks.count(),0);
  assert.equal(await p.locator(".mh-completed").count(),0);
  assert.equal(await p.locator(".mh-title h2").innerText(),"등록된 할 일이 없어요");
  await p.locator(".mh-todo").click();
  const paper=p.locator("#step-body-step2 .td-item");
  assert.match(await paper.innerText(),/DAY 2/);
  assert.match(await paper.innerText(),/종이 시험/);
  assert.equal(await paper.getAttribute("data-state"),mode==="paperChecked"?"checked":"waiting");
  await p.getByRole("tab",{name:"홈"}).click();
  if(mode==="paperChecked")return;
  await p.setViewportSize({width:430,height:890});
  if(shots && mode==="paper")await p.screenshot({path:path.join(shots,"paper-home.png")});
  await p.getByRole("tab",{name:/교재/}).click();
  const book=p.locator(".ms-book").filter({hasText:"하이스트"});
  assert.match(await book.innerText(),/단어 TEST/);
  assert.equal(await p.locator(".ms-books").getByText(/숙제 TEST/).count(),0);
  await book.click();
  const f=p.frameLocator('iframe[title="단어장"]');
  await f.locator("#lecGrid .lecrow").filter({hasText:/DAY 0?2/}).first().click();
  const picker=f.locator("#mMode .sheet");
  assert.match(await picker.innerText(),/카드[\s\S]*블링크[\s\S]*객관식[\s\S]*한글 뜻을 직접 써요/);
  if(shots && mode==="paper")await picker.screenshot({path:path.join(shots,"study-modes.png")});
  const mc=mode==="paper";
  await f.locator(mc?"#pickMc":"#pickTest").click();
  await f.locator(mc?"#mcOps":"#ans").waitFor({state:"visible"});
  assert.match(await f.locator(mc?"#mcWord":"#word").innerText(),/^other/);
  assert.equal(payloads.length,0);
}
async function checkTeacherDone(p,mode,payloads){
  const title=await p.locator(".mh-title h2").innerText();
  await p.locator(".mh-todo").click();
  const done=p.locator("#step-body-step1 .td-item[data-state=checked]");
  assert.equal(await done.count(),1);
  assert.match(await done.innerText(),mode==="manualSchool"?/5~6과/:/하이스트 DAY 1/);
  assert.equal(await p.locator("#step-body-step1 .td-item").count(),mode==="manualOther"?2:1);
  await p.getByRole("tab",{name:"홈"}).click();
  const link=p.locator(".mh-links .mh-row").filter({hasText:"단어 공부"});
  assert.doesNotMatch(await link.innerText(),/아직 안 봄|숙제 통과/);
  if(mode==="manualOther"){
    assert.equal(title,"오늘 할 일 1개");
    assert.equal(await p.locator(".mh-flow li").count(),1);
    assert.match(await p.locator(".mh-flow").innerText(),/문법 7쪽 풀기/);
    return;
  }
  assert.equal(title,"오늘 할 일을 마쳤어요");
  assert.equal(await p.locator(".mh-flow").count(),0);
  if(mode==="manual"){
    await save(p,"manual-completed");
    await link.click();
  }else{
    await p.getByRole("tab",{name:/교재/}).click();
    await p.locator(".ms-books").waitFor();
    assert.equal(await p.locator(".ms-books").getByText(/숙제 TEST/).count(),0);
    if(mode==="manualSchool")return;
    await p.locator(".ms-book").filter({hasText:"단어 TEST"}).click();
  }
  // 시험 시작이 없다는 조건과 함께 일반 단어장 열기 신호가 도착한 것도 확인한다.
  const frame=await (await p.waitForSelector('iframe[title="단어장"]')).contentFrame();
  await frame.waitForURL(url=>url.pathname==="/voca.html");
  await frame.waitForFunction(()=>window.mockVocaOpen?.length,null,{polling:50});
  assert.deepEqual(await frame.evaluate(()=>window.mockVocaOpen),
    [mode==="manual"?"maplVocaOpenLast":"maplVocaOpenTask"]);
  assert.equal(payloads.length,0);
  assert.equal(await p.getByText(/오늘 단어 숙제 통과/).count(),0);
}
async function verify(browser,mode,build,old=false){
  const ctx=await browser.newContext({locale:"ko-KR",timezoneId:"Asia/Seoul",viewport:{width:810,height:920},
    hasTouch:true,serviceWorkers:"block"});
  const errors=[],urls=[],payloads=[];
  ctx.setDefaultTimeout(5500);
  await ctx.addInitScript(()=>sessionStorage.setItem("maple.dusik.dismissed.virtual","1"));
  await ctx.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url()),file=url.pathname;
    const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, POST, OPTIONS",
      "Access-Control-Allow-Headers":req.headers()["access-control-request-headers"]||"*"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    if(url.origin===origin&&(/^\/assets\/[\w.-]+\.(?:js|css)$/.test(file)||
       ["/","/version.json","/voca.html","/book-drawer.css"].includes(file))){
      const target=path.join(build,file==="/"?"index.html":file);
      if(fs.existsSync(target))return route.fulfill({path:target});
    }
    if(!["fetch","xhr"].includes(req.resourceType()))return route.abort();
    urls.push(file);
    const send=json=>route.fulfill({headers,json});
    if(file==="/student-bundle")return send({success:true,...fixture(mode)});
    if(file==="/student/phonics-tasks")return send({success:true,items:[]});
    if(file==="/voca/books-meta")return send({books:[{id:"wm_hi",v:"example",n:20}],ready:["wm_hi"]});
    if(file==="/voca/books/wm_hi.json")return send(fakeWords);
    return send({success:true});
  });
  const p=await ctx.newPage();
  p.on("pageerror",e=>errors.push(e.message.slice(0,90)));
  await p.clock.setFixedTime(new Date("2026-12-21T05:30:00Z"));
  await p.exposeFunction("observeMockTask",v=>{payloads.push(v)});
  await ctx.addInitScript(()=>window.addEventListener("message",e=>{
    const m=e.data;
    if(e.source===parent && ["maplVocaOpenLast","maplVocaOpenTask","maplVocaHwTask"].includes(m?.type))
      (window.mockVocaOpen??=[]).push(m.type);
    if(m?.type==="maplVocaHwTask"&&e.source===parent)window.observeMockTask({book:m.book,date:m.date,lecs:m.lecs});
  }));
  try{
    await p.goto(origin+"/?id=virtual&t=sample");
    await p.locator(".mh-title").waitFor();
    const row=p.locator('[data-kind="vocab"]');
    const role=p.getByRole("button",{name:/숙제하기/});
    const dot=p.getByRole("tab",{name:/교재/}).locator('[aria-label="할 일 있음"]');
    if(mode==="passed"||mode.startsWith("manual")||mode.startsWith("paper")){
      assert.equal(await row.count(),0);
      assert.equal(await role.count(),0);
      assert.equal(await dot.count(),0);
      if(mode.startsWith("paper"))await checkPaperOnly(p,mode,payloads);
      else if(mode==="passed"){
        assert.match(await p.locator(".mh-title").innerText(),/마쳤어요/);
        assert.match(await p.locator(".mh-links").last().innerText(),/오늘 단어 숙제 통과/);
      }else await checkTeacherDone(p,mode,payloads);
      return;
    }
    assert.equal(await dot.count(),1);
    assert.equal(await row.count(),1);
    assert.match(await row.innerText(),/하이스트 DAY 1/);
    if(mode==="cleared"||mode==="otherDone"){
      assert.equal(await role.count(),1);
      await p.locator(".mh-todo").click();
      assert.equal(await p.locator("#step-body-step1 [data-state=checked]").count(),mode==="cleared"?0:1);
      await p.getByRole("tab",{name:"홈"}).click();
      assert.equal(await p.locator(".mh-title h2").innerText(),"오늘 할 일 1개");
      return;
    }
    if(mode==="third"){
      assert.deepEqual(await p.locator(".mh-flow li").evaluateAll(els=>els.map(el=>el.dataset.kind)),["redo","redo","vocab"]);
      await save(p,old?"before":"after");
    }
    if(old){assert.equal(await role.count(),0);return}
    assert.equal(await role.count(),1);
    assert.equal(await row.locator("button").count(),1);
    assert.equal(await row.locator(".mh-primary").innerText(),"숙제하기");
    if(mode==="retry"){assert.match(await row.innerText(),/첫 단원부터 다시 외우기/);assert.equal(await row.locator(".mh-stamp").innerText(),"재시")}
    if(mode==="both"){
      const practice=p.getByRole("button",{name:/오답 단어 .*연습하기/});
      assert.equal(await practice.count(),1);await practice.click();
      await p.getByText("뜻 확인",{exact:true}).first().waitFor();
      assert.equal(payloads.length,0);await p.keyboard.press("Escape");
    }
    for(const width of [320,360,375,390,430,768,1024]){
      await p.setViewportSize({width,height:920});
      const ok=await row.evaluate(el=>{
        const c=el.querySelector(".mh-primary"),t=el.querySelector("b");
        const rect=c.getBoundingClientRect();
        return rect.height>=44&&rect.right<=innerWidth&&rect.left>=t.getBoundingClientRect().right-1&&
          c.scrollWidth===c.clientWidth&&document.documentElement.scrollWidth<=innerWidth+1;
      });
      assert(ok,mode+" width "+width);
      if(width===390)await save(p,"mobile-"+mode);
    }
    await p.setViewportSize({width:390,height:850});
    if(mode==="third")await row.locator(".mh-primary").tap();
    else if(mode==="retry")await row.locator("b").click();
    else {await role.focus();await role.press("Enter")}
    const frame=p.frameLocator('iframe[title="단어장"]');
    await frame.locator("#stampMc").waitFor({state:"visible"});
    assert.equal(await frame.locator("#stampMc").innerText(),"숙제");
    assert.match(await frame.locator("#mcWord").innerText(),/^sample/);
    assert.match(await frame.locator("#mcProgNum").innerText(),/남은 10개/);
    assert.equal(await p.locator('iframe[title="단어장"]').count(),1);
    assert(payloads.length>0);
    for(const m of payloads)assert.deepEqual(m,{book:"wm_hi",date:day,lecs:[1]});
  }catch(e){console.log("FAIL",mode,errors,urls.slice(-12),payloads);throw e}
  finally{
    await ctx.close();
    assert.deepEqual(errors,[]);
    assert(!urls.some(s=>/hw-clear|vocab-test-result|mother\/grade|recheck/.test(s)));
  }
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:["--disable-background-networking"]});
 try{
   if(process.env.HOME_BASELINE){await verify(b,"third",process.env.HOME_BASELINE,true);console.log("PASS 222 baseline")}
   for(const mode of ["paper","paperWrite","paperReading","paperMemory","paperChecked",
     "manual","manualBook","manualOther","manualSchool","otherDone","cleared","third","retry","both","passed"]){
     await verify(b,mode,dist);console.log("PASS 223",mode);
   }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,360));process.exitCode=1});
