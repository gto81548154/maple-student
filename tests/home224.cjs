// ④⑤ 가상 학생 회귀 검사. 모든 브라우저 요청은 여기서 처리하며 외부 서버에 전달하지 않는다.
// VITE_STUDENT_SYNC_API_URL=https://worker.invalid/student-bundle npm run build 후 node tests/home224.cjs
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
const path=require("node:path"),fs=require("node:fs");
const origin="https://preview.test",day="2026-12-21",sid="virtual";
const dist=process.env.HOME_BUILD || path.resolve(__dirname,"../dist");
const shots=process.env.HOME_SHOTS;
const earlier="2026-12-16",later="2026-12-23";
function fixture(mode){
  const steps5={
    step1:"단어-워마-수능 DAY 6 앱 단어 통과\n9월 모의고사 본문노트 2개 준비\n마더텅 독해 12회 지문 풀기\n문법 워크북 7쪽 풀기",
    step2:"워마 수능 DAY 5",step3:"마더텅 독해 12회 해설",step4:"문법 워크북 7쪽 복습 시험",step5:"9월 모의고사 해설지"
  };
  const past={virtual:{steps5:{step1:"지난 숙제 11회"}}};
  const s={
    student:{id:sid,name:"김하늘",school:"가온고",grade:"고2",schedule:{MON:"4:30",WED:"16:30"},assignedBooks:{vocab:["va"],reading:["demo"]}},
    curriculum:{drawer:[{bookId:"demo",areaId:"reading",name:"마더텅 빨간책 2027 고2 12회",omr:{count:45,code:"r1",rounds:12}},
      {bookId:"va",name:"워드마스터 수능 22개정",areaId:"vocab"}]},
    todos:{[day]:{virtual:{steps5}},[earlier]:past,"2026-12-14":{virtual:{steps5:{step1:"문법 복습"}}},[later]:{virtual:{steps5:{step1:"내일 공개할 항목"}}}},
    checklistData:{[day]:{virtual:{step1_3:true}},[earlier]:{virtual:{step1_0:"done"}}},
    records:{virtual:{"2026-12-18":{studentVisible:true,text:"겨울 수업"},"2026-12-14":{studentVisible:true,text:"일정 확인"},"2026-12-12":{text:"비공개"}}},
    surveys:[{id:"survey",title:"수업 시간",choices:["오후"]}],videos:[],makeups:[{studentId:sid,date:"2026-12-30",time:"5:30"}],
    vocabWrongWords:{},vocaHw:{}
  };
  if(mode==="morning")s.student.schedule.MON="10:30";
  if(mode==="off"){s.att={[day]:{virtual:{type:"absent"}}};s.student.pausedBooks=["reading::demo"];}
  if(mode==="break"){s.customHolidays={[day]:"휴원"};s.makeups=[{studentId:sid,date:day,time:"3:05"}];}
  if(mode==="none"){s.student.schedule={};s.makeups=[];s.todos={};s.records={};s.surveys=[];}
  if(mode==="retry"){s.checklistData[day].virtual.step1_1="fail:두 번째 다시 풀기";steps5.step3="1차-문법 수업\n2차-독해 수업";}
  return {success:true,...s};
}
async function run(browser,mode){
 const ctx=await browser.newContext({timezoneId:"Asia/Seoul",locale:"ko-KR",viewport:{width:390,height:900},deviceScaleFactor:2,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
 const errors=[],calls=[];
 await ctx.addInitScript(()=>localStorage.setItem("home_cal_fold","1"));
 await ctx.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url()),file=u.pathname;
   const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":req.headers()["access-control-request-headers"]||"*"};
   if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
   if(u.origin===origin&&(file==="/"||file==="/book-drawer.css"||file==="/version.json"||/^\/assets\/[\w.-]+\.(js|css|webp)$/.test(file))){
     const target=path.join(dist,file==="/"?"index.html":file);
     if(fs.existsSync(target))return route.fulfill({path:target});
     errors.push("missing "+file);
   }
   if(!["xhr","fetch"].includes(req.resourceType()))return route.abort();
   calls.push(file);
   return route.fulfill({headers,json:file==="/student-bundle"?fixture(mode):{success:true,items:[]}});
 });
 const p=await ctx.newPage();p.setDefaultTimeout(4000);
 p.on("pageerror",e=>errors.push(e.message.slice(0,140)));
 const at=s=>p.locator(s),click=s=>at(s).click(),txt=s=>at(s).innerText();
 const wait=()=>p.evaluate(()=>new Promise(resolve=>{let i=0;function next(){if(++i>=5)resolve();else requestAnimationFrame(next)}next()}));
 const pic=async name=>{if(shots){await wait();await p.screenshot({path:path.join(shots,name+".png")})}};
 const sizes=[320,344,360,375,390,412,430,510,725,726,768,820,1024];
 async function widths(selector){
   for(const width of sizes){
     await p.setViewportSize({width,height:900});
     const bad=await at(selector).evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().left<-.5||n.getBoundingClientRect().right>innerWidth+.5).map(n=>n.className));
     assert.deepEqual(bad,[],width+" "+bad.join("/"));
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   }
   await p.setViewportSize({width:390,height:900});
 }
 try{
   await p.clock.setFixedTime(new Date(mode==="night"?"2026-12-21T13:01:00Z":"2026-12-21T05:30:00Z"));
   await p.goto(origin+"/?id=virtual&t=sample");
   await at(".mh-todo").waitFor();
   const close=p.getByRole("button",{name:"오늘 하루 안 보기",exact:true});
   if(await close.count())await close.click();
   await wait();
   assert.equal(await at("[data-testid=home-cal-fold],.mh-completed").count(),0);
   assert.equal(await at("[data-student-calendar-date]").count(),35);
   assert.doesNotMatch(await txt(".mh-home"),/등록된 강의가 없어요|확인 전|검사 전|검사 완료|숙제 전체|비공개/);
   if(mode==="normal"){
     assert.equal(await at(".mh-flow li").count(),3);
     assert.equal(await txt(".mh-todo"),"오늘의 투두리스트 보기");
     assert.deepEqual(await at(".mh-quick button").allInnerTexts(),["마더텅 오답","단어 찾기","태블릿에서 열기"]);
     assert.equal((await at(".mh-quick button").first().boundingBox()).height,78);
     assert.equal(await txt(".mh-arrival strong"),"오늘 오후 4:30까지 등원");
     assert.equal(await at("#mh-following").isVisible(),false);
     await widths(".mh-quick button,.mh-todo,.mh-date,.mh-arrival,.dusik-copy,.dusik-links button,.mh-schedule");
     await pic("01-home");
     await click(".mh-todo");
     assert.equal(await txt("#td-title"),"오늘의 투두리스트");
     assert.equal(await at(".td-step").count(),5);
     assert.equal(await at(".mh-tabs svg").count(),5);
     assert.equal(await at(".mh-header").count(),1);
     assert.equal(await at("#step-body-step1 [data-state=waiting]").count(),3);
     assert.equal(await txt("#step-body-step1 [data-state=checked] .td-text"),"문법 워크북 7쪽 풀기");
     assert.match(await txt("#step-body-step2"),/종이 시험/);
     assert.doesNotMatch(await txt(".td-page"),/12\/23|내일 공개할 항목/);
     assert.equal(await at(".td-item input").count(),0);
     await widths(".td-head,.td-dates button,.td-item,.td-line,.td-text,.td-label");
     await pic("02-todo");
     await at(".td-dates button").nth(1).click();
     assert.match(await txt(".td-list"),/지난 숙제 11회/);
     assert.doesNotMatch(await txt(".td-list"),/문법 워크북/);
     await click(".td-head button");
     assert.match(await txt(".mh-todo"),/오늘의/);
     await p.getByRole("tab",{name:"숙제"}).click();
     await at(".td-dates button").nth(2).click();
     await p.goBack();await at(".mh-home").waitFor();
     assert.match(await txt(".mh-todo"),/오늘의/);
     await click(".mh-calendar-jump");await click(".mh-arrival button");
     assert.match(await txt("#mh-following"),/12월 23일 .*오후 4:30/);
     await pic("03-calendar");
     await click(".mh-arrival button");assert.equal(await at("#mh-following").isVisible(),false);
     await click('.mh-cal [aria-label="다음달"]');await at('[data-student-calendar-date="2027-01-15"]').waitFor();
     await click('.mh-cal [aria-label="전달"]');await click('[data-student-calendar-date="2026-12-30"]');
     assert.match(await txt("[data-student-calendar-detail]"),/5:30/);
     await click("[data-student-calendar-back]");
     await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
     await at(".dusik-welcome").screenshot({path:shots?path.join(shots,"04-dusik.png"):undefined});
     assert.match(await txt(".dusik-copy"),/하늘아, 공지가 2개 있어/);
     assert.equal(await txt(".dusik-links em"),"1");
     assert((await at(".mh-top").boundingBox()).y+44<(await at(".mh-tabs").boundingBox()).y);
     await click(".mh-top");await wait();assert.equal(await p.evaluate(()=>scrollY),0);
   }else if(mode==="morning"){
     assert.match(await txt(".mh-arrival strong"),/오전 10:30까지 등원/);
   }else if(mode==="off"){
     assert.match(await txt(".mh-arrival"),/다음 수업 12월 23일/);
     assert.equal(await at(".mh-review,.mh-arrival button").count(),0);
     assert.equal(await at(".mh-quick button").count(),2);
   }else if(mode==="break"){
     assert.match(await txt(".mh-arrival"),/오후 3:05까지 등원.*보충/);
   }else if(mode==="none"){
     assert.equal(await at(".mh-arrival button").count(),0);
     await click(".mh-todo");assert.match(await txt(".td-page"),/등록된 과제가 아직 없어요/);
   }else if(mode==="retry"){
     assert.match(await txt("[data-kind=redo]"),/두 번째 다시 풀기/);
     await click(".mh-todo");assert.match(await txt(".td-item[data-state=retry]"),/두 번째 다시 풀기/);
     assert.equal(await at("[data-lesson-group]").count(),2);
     await click("#step-head-step1");assert.match(await txt("#step-head-step1"),/재시 1개/);
     await click("#step-head-step1");assert.equal(await at("#step-body-step1 .td-item").count(),4);
   }else if(mode==="night"){
     assert.match(await txt(".mh-todo"),/12월 23일/);
     await click(".mh-todo");assert.match(await txt("#td-title"),/다음/);assert.match(await txt(".td-list"),/내일 공개할 항목/);
   }
   assert.deepEqual(errors,[]);assert(!calls.some(file=>/mother\/grade|vocab-test-result|hw-clear/.test(file)));
   console.log("PASS 224",mode);
 }catch(e){console.error(mode,e.message.slice(0,550),errors);await pic("issue224");throw e}
 finally{await ctx.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:["--disable-background-networking"]});
 try{for(const mode of ["normal","off","break","none","retry","night","morning"])await run(b,mode)}
 finally{await b.close()}
})().catch(()=>{process.exitCode=1});
