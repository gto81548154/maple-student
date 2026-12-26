// Run in student/ with CHROME set to a Chromium executable. Only synthetic data and mocked requests.
const {chromium}=require("playwright-core"),{build}=require("esbuild"),assert=require("node:assert/strict");
const today="2026-12-22",fri="2026-12-25",mon="2026-12-28";
const students=["등원지정","이동학생","일반학생","보강학생"].map((name,i)=>({name,id:String(i+1),school:"한솔중",grade:"2",schedule:{MON:"5:00",TUE:"4:00",THU:"5:00",FRI:"5:00"}}));
const roster={success:true,students,holidays:{[mon]:{name:"학원방학"},"2026-12-24":"학원방학"},
  holidayVisits:{[fri]:{1:true},[mon]:{2:true}},makeups:[{studentId:2,isHidden:true,date:mon},{studentId:4,date:mon,time:"3:00"}]};
const home={success:true,today,teacher:{id:"demo",role:"강사",name:"김마플",workDays:{화:"5:00",수:"4:00",목:"6:00",금:"4:00"}},
 checkin:true,checkinV:3,checkins:{},stafftodo:{sessions:{[today]:{sections:{always:[{id:"11",text:"수업 자료 확인"}],today:[{id:"33",text:"숙제 검사"},{id:"23",text:"단어 시험 준비",done:true}]}}}},
 hw:{mode:"pick",bookId:"demo",title:"단어장",unit:"Day",range:[1,2,3,4],picked:{1:10},pickGoal:10}};
let browser;
(async()=>{
 const out=await build({stdin:{contents:'import { createRoot } from "react-dom/client";import { TeacherHome } from "./src/screens/teacher/TeacherHome.jsx";createRoot(document.querySelector("#root")).render(<TeacherHome auth={{tid:"demo",tk:"demo"}}/>);',loader:"jsx",resolveDir:process.cwd()},
  define:{"import.meta.env":JSON.stringify({VITE_STUDENT_SYNC_API_URL:"https://sync.invalid/student",VITE_VOCA_APP_URL:"https://words.invalid/"}),"process.env.NODE_ENV":'"production"'},
  write:false,bundle:true,outdir:"mock",jsx:"automatic",format:"iife",logLevel:"silent",
  plugins:[{name:"url",setup(b){b.onResolve({filter:/\?url$/},()=>({path:"url",namespace:"url"}));b.onLoad({filter:/.*/,namespace:"url"},()=>({contents:"export default ''"}))}}]});
 browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
 for(const [width,owner] of [[375,false],[320,false],[768,true],[390,true]]){
  const c=await browser.newContext({viewport:{width,height:844},locale:"ko-KR",timezoneId:"Asia/Seoul"});
  let fail=false;const errors=[],writes=[];c.setDefaultTimeout(4300);
  await c.route("**/*",r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.host==="app.invalid")return r.fulfill({contentType:"text/html",body:'<!doctype html><html><head><style>*{box-sizing:border-box;margin:0;padding:0}</style></head><body><div id="root"></div></body></html>'});
   if(u.host==="words.invalid")return r.fulfill({contentType:"text/html",body:"voca"});
   if(u.host!=="sync.invalid")return r.abort();
   let json={success:true};
   if(u.pathname==="/teacher/home") json={...home,checkin:!owner,isOwner:owner,toeic:width!==320,areas:[{areaId:"a",areaLabel:"문법",books:[{bookId:"b",name:"마플 문법",videos:[]}]}]};
   if(u.pathname==="/tablet/staff-issue")json={success:true,ticket:"a".repeat(64),ttl:90000};
   if(u.pathname==="/voca/books-meta")json={ready:["wm_basic"]};
   if(u.pathname==="/voca/books/wm_basic.json")json=[{w:"maple",lec:2,senses:[{m:["단풍나무"]}]}];
   if(u.pathname==="/teacher/students"&&fail)return r.fulfill({status:503,json:{success:false},headers:{"access-control-allow-origin":"*"}});
   if(u.pathname==="/teacher/students")json=roster;
   if(req.method()==="POST"&&u.pathname==="/teacher/stafftodo-check")writes.push(req.postDataJSON());
   return r.fulfill({json,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS"}});
  });
  const p=await c.newPage();
  p.on("pageerror",e=>{errors.push(e.message.slice(0,128));console.error("EXCEPTION",e.message.slice(0,128))});
  await p.goto("https://app.invalid/?tid=demo&tk=demo");
  await p.addStyleTag({content:out.outputFiles.find(f=>f.path.endsWith(".css")).text});
  await p.addScriptTag({content:out.outputFiles.find(f=>f.path.endsWith(".js")).text});
  const btn=name=>p.getByRole("button",{name,exact:typeof name==="string"}),tab=name=>p.getByRole("tab",{name,exact:true});
  const check=async()=>{
    assert.equal(await p.locator('[role="tab"] svg path[d]').count(),5);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
  };
  await btn("학생 찾기").waitFor();await check();
  assert.deepEqual(await p.getByRole("tab").allTextContents(),["홈","투두보기","교재","단어장","설정"]);
  assert.deepEqual(await p.locator(".mh-quick button").allTextContents(),["단어 선별","단어 검색","태블릿에서 열기"]);
  await p.getByText("단어 선별 40개").waitFor();
  await p.getByText(/10개 선별 · 30개 남음/).waitFor();
  assert.equal(await p.locator(".th-schedule [aria-pressed]").count(),35);
  assert.equal(await p.locator('[data-testid="checkin-box"]').count(),owner?0:1);
  if(process.env.HOME_PREVIEW)await p.screenshot({path:"../preview-"+width+".png",fullPage:true});
  await btn(/단어 선별 40개/).click();
  assert.match(await p.locator('iframe[title="단어 선별"]').getAttribute("src"),/plec=1%2C2%2C3%2C4/);
  await tab("홈").click();
  await btn("태블릿에서 열기").click();
  await p.getByText(/한 번만 사용/).waitFor();await btn(/미사용 QR 취소/).click();
  await btn("단어 검색").click(); const input=p.getByLabel("단어 검색",{exact:true});
  await input.fill("단풍"); await p.getByTestId("word-search-row").first().waitFor();
  await input.fill("maple");await p.getByTestId("word-search-row").first().click();
  await btn(/단어장 열기/).first().click();await p.locator('iframe[title="내 단어장"]').waitFor();
  await tab("홈").click();
  await btn(/수업 자료 확인/).click();await p.getByText("2개",{exact:true}).waitFor();
  assert.deepEqual(writes.at(-1),{dateKey:today,section:"always",itemId:"11",done:true});
  await tab("투두보기").click(); await p.getByText("2개",{exact:true}).waitFor();
  await btn(/수업 자료 확인/).click();await p.getByText("3개",{exact:true}).waitFor();
  await p.getByLabel("학생 이름 검색").waitFor();
  await tab("교재").click();await btn(/마플 문법/).click(); await btn("← 교재 목록").click();
  if(width!==320){
    await btn("토익").click();await btn("회차").waitFor();await btn("파트5 5문제").click();
    await btn("‹ 교재 목록").click();await btn("토익").waitFor();
  }else assert.equal(await btn("토익").count(),0);
  await tab("설정").click();await btn("내 링크 복사").waitFor();await check();
  await tab("홈").click();
  await btn("다음 달").click();await p.getByText("2027년 1월").waitFor();await btn("이전 달").click();
  await btn(/오늘 수업 요약/).click();await btn("← 홈").click();
  await btn("단어 선별").click();await p.locator('iframe[title="단어 선별"]').waitFor();await tab("홈").click();
  await btn("학생 찾기").click();await p.getByLabel("학생 이름 검색").fill("일반학생");
  await btn(/일반학생/).first().waitFor();assert.equal(await btn(/이동학생/).count(),0);
  await tab("홈").click();
  for(const [day,holiday,name] of [[24,"학원방학",""],[25,"크리스마스","등원지정"],[28,"학원방학","보강학생"]]){
    await btn(new RegExp("12월 "+day+"일.*"+holiday)).click();
    await p.getByText("휴원 · "+holiday,{exact:true}).waitFor();
    await check();await btn(/이날 수업 학생 보기/).click();await check();
    assert((await p.locator("body").innerText()).includes(holiday));
    assert.equal(await btn(/일반학생|이동학생/).count(),0);
    if(name)await btn(new RegExp(name)).waitFor();else await p.getByText("이 날 수업하는 학생이 없습니다.").waitFor();
    await tab("홈").click();
  }
  fail=true;await btn("새로고침").click();await p.getByText(/학원 서버가 잠시 바쁩니다.*이전 일정/).waitFor();
  fail=false;await btn("새로고침").click();await p.getByText(/학원 서버가 잠시 바쁩니다/).waitFor({state:"hidden"});
  await btn("출근 기록").click();await btn(/이날 수업 학생 보기/).waitFor();
  await check();console.log("PASS",width,owner?"owner":"staff","5 tabs, QR, 40 words, search, todo, TOEIC, books, settings, brief, 24/25/28, check-in, overflow");
  await c.close();
 }
})().catch(e=>{console.error(e.message.slice(0,410),e.stack?.split("\n").find(x=>x.includes("teacher-home.cjs:")));process.exitCode=1}).finally(()=>browser?.close());
