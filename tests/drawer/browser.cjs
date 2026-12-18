// 원격 요청은 전부 차단한다. VITE_STUDENT_SYNC_API_URL=https://sync.invalid/student-bundle 로 빌드한 dist 사용.
const {chromium,webkit}=require("playwright-core");
const fs=require("node:fs"), path=require("node:path");
const {send,students:[a,b],tokens,issue,secret,blue,gold}=require("./fixture.cjs");
const origin="https://school.invalid";
const words=["apple","banana","pencil","orange"].map((w,i)=>({id:i+1,w,lec:1,senses:[{sid:"s"+i,m:["뜻"+i]}]}));
const ready=["wm_sn","wm_sn26","wm_basic","wm_hi","ve_ess","ve_adv","dv_core","vocabible","toeic_hk"];
let browser,step="init",count=0;
function check(v,label){step=label;if(!v)throw Error(label);count++}
async function exercise(mode,width,canonical,teacher=mode==="teacher") {
  let revised = false;
  const student=mode==="other"?b:a,tablet=mode==="tablet";
  const ctx=await browser.newContext({viewport:{width,height:940},locale:"ko-KR",serviceWorkers:"block",hasTouch:true});
  ctx.setDefaultTimeout(6000);
  const errors=[],leaks=[],posts=[];
  await ctx.addInitScript(()=>{
    window.starts=[];
    window.YT={ Player:class {
      constructor(el,o){window.starts.push(o.playerVars.start||0); this.o=o; this.t=41; el.textContent="mock";}
      getCurrentTime(){return this.t}
      getDuration(){return 300}
      getPlayerState(){return 2}
      destroy(){}
    }};
  });
  await ctx.route("**/*",async r=>{
    const req=r.request(),u=new URL(req.url()),fn=u.pathname;
    try {
      if(u.origin===origin){
        if(canonical&&fn==="/voca.html")return await r.fulfill({contentType:"text/html",body:'<script>location.replace("/voca"+location.search)</script>'});
        const file=path.resolve("dist","."+(fn==="/" ? "/index.html" : fn==="/voca" ? "/voca.html" : fn));
        if(file.startsWith(path.resolve("dist")+path.sep)&&fs.existsSync(file)) return await r.fulfill({path:file});
      }
      if(u.origin==="https://sync.invalid"){
        const headers=req.headers(),body=req.postDataJSON()||undefined;
        const json=x=>r.fulfill({json:x,headers:{"Access-Control-Allow-Origin":"*"}});
        if(fn.startsWith("/voca/")){
          if(req.method()==="POST")posts.push(fn);
          if(fn==="/voca/books-meta")return await json({books:ready.map(id=>({id,n:4,v:"1"})),ready});
          if(fn==="/voca/ns-index" && teacher)return await json({exams:[
            {year:2099,exam:"1학기 중간",book:"nsx_112233",sets:[{no:1,kind:"부교재",title:"1강",n:4}]}
          ]});
          if(fn==="/voca/books/ns_units.json")return await json({books:{
            ns_book:{name:"중2 동아 윤정미",schools:["가상중2"],units:[
              {lesson:3,lec:1,of:1,count:4},{lesson:4,lec:2,of:1,count:25}
            ]}
          }});
          if(fn.startsWith("/voca/books/"))return await json(words);
          return await json({});
        }
        const resp=await send(fn+u.search,body,headers,req.method());
        if (revised && fn==="/student-bundle" && req.method()==="GET") {
          const data=await resp.json();
          data.data.student.assignedBooks.vocab=["v26","v2","v3","v4"];
          data.data.curriculum.drawer=data.data.curriculum.drawer.filter(row=>row.bookId!=="v1");
          return await json(data);
        }
        return await r.fulfill({status:resp.status,body:await resp.text(),headers:Object.fromEntries(resp.headers)});
      }
      if(req.resourceType()==="image" && ["image.yes24.com","file.etoos.com","www.toptutor.co.kr"].includes(u.hostname)){
        if(req.headers().referer||u.search||u.hash)leaks.push([!!req.frame().parentFrame(),u.hostname,req.headers().referer===origin+"/",!!u.search,!!u.hash]);
        if(!fn.includes("124808567"))return await r.fulfill({contentType:"image/png",body:Buffer.from(gold.split(",")[1],"base64")});
      }
      return await r.abort();
    }catch{await r.abort().catch(()=>{});}
  });
  const p=await ctx.newPage();
  p.on("pageerror",e=>errors.push(e.name));
  const entry=tablet ? "tablet="+secret()+"#"+(await issue(student)).ticket :
    teacher ? "tid=u2&tk="+tokens.u2.token+"&id="+student.id :
    "id="+student.id+"&t="+student.appToken;
  step=mode+" home";
  await p.goto(origin+"/?"+entry);
  const tab=name=>p.getByRole("tab",{name,exact:true}).tap();
  const checkGrid=async(scope,num)=>{
    const cards=scope.locator(".drawer-card");
    await cards.first().waitFor();
    const result=await cards.evaluateAll(els=>({
      widths:els.every(e=>e.getBoundingClientRect().height>=44&&e.scrollWidth<=e.clientWidth+1),
      fits:document.documentElement.scrollWidth<=innerWidth+1,
      cols:new Set(els.map(e=>e.offsetLeft)).size,
      n:els.length
    }));
    check(result.widths&&result.fits,"fit");
    check(result.n===num,"size "+result.n+" vs "+num);
    check(result.cols===(num===1||width<550?1:2),"columns "+result.cols);
  };
  if(mode==="phone"||tablet){
    await tab("강의");step="videos";
    await checkGrid(p,6);
    const card=name=>p.locator(".drawer-card").filter({hasText:name});
    check(await card("미배정").count()===0,"no other lecture");
    check((await card("리딩그라피 3권").innerText()).includes("1단계"),"stage");
    check(await card("리딩그라피 3권").locator("img").getAttribute("src")===blue,"custom");
    await card("리딩그라피 4권").locator("img").waitFor({state:"detached"});
    check((await card("리딩그라피 4권").locator(".drawer-cover").textContent())==="강의","broken default");
    check((await card("SE").locator("img").getAttribute("src")).includes("84b563"),"SE");
    check((await card("독해 보충").locator(".drawer-cover").innerText())==="강의","no photo");
    if(process.env.CAPTURE&&!process.env.WEBKIT)
      await p.locator(".drawer-grid").screenshot({path:path.join(process.env.CAPTURE,mode+"-lecture.png")});
    await p.evaluate(()=>localStorage.setItem("mapl_video_pos_v1",JSON.stringify({reading_r3_1:{sec:37}})));
    await card("리딩그라피 3권").tap();
    step="list";
    await p.getByText("리딩그라피 3권 1강",{exact:true}).waitFor();
    check(await p.locator('[id^="video-card-"]').count()===2,"two lessons");
    await p.getByText("리딩그라피 3권 1강",{exact:true}).tap();
    await p.waitForFunction(()=>starts.length>0);
    check(await p.evaluate(()=>starts.length===1 && starts[0]===37),"resume");
    await p.getByText("‹ 강의 서랍",{exact:true}).tap();
    await p.getByText("전체 강의 7개",{exact:true}).tap();
    check(await p.locator('[id^="video-card-"]').count()===7,"all videos");
  }
  step=mode+" voca";
  await tab("교재");
  await p.getByRole("button",{name:/단어장 전체/}).tap();
  const f=p.frameLocator('iframe[title="단어장"]');
  await f.locator(".drawer-card").first().waitFor();
  await checkGrid(f,mode==="other"?3:6);
  const chosen=mode==="other"?"wm_sn":"wm_sn26";
  const book=id=>f.locator('[data-book="'+id+'"]');
  if(mode==="other"){
    check((await book("ns").innerText()).includes("4단어"),"school scope");
    check(await book("ns").locator("img").getAttribute("src")===gold,"school cover");
  }
  check(await book(mode==="other"?"wm_sn26":"wm_sn").count()===0,"other edition");
  check(await book("vocabible").count()===0&&await book("dv_core").count()===0,"hidden");
  if(mode!=="other"){
    check(await f.locator(".lockedbook").count()===1,"lock");
    await book("ve_adv").locator("img").waitFor();
    await f.locator('[data-book="ve_adv"] img[src^="https://image.yes24.com/"]').waitFor();
    check((await book("ve_adv").innerText()).includes("2단계"),"default after invalid image");
  }
  const art=book(chosen).locator("img");
  await art.waitFor();
  check(await art.getAttribute("src")===(mode==="other"?gold:blue),"voca cover");
  const frame=p.frames().find(fr=>/^\/voca(?:\.html)?$/.test(new URL(fr.url()).pathname));
  const url=new URL(frame.url());
  check(url.pathname===(canonical?"/voca":"/voca.html")&&!url.search.includes("base64"),"path");
  if(tablet)check(url.search==="?tablet=1","tablet memory");
  if(teacher)check(url.searchParams.get("ro")==="1","teacher read only");
  if(teacher && mode==="other"){
    await book("ns").tap();
    await f.locator("#nsExam").selectOption("2099|1학기 중간");
    await f.locator('#nsChips button[data-v="부교재"]').waitFor();
    check(await p.evaluate(()=>!Object.keys(localStorage).some(k=>k.startsWith("maplevoca_nsview_"))),"teacher changed school view");
    await f.locator("#btnChangeBook").tap();
  }
  const lastBook=()=>p.evaluate(sid=>localStorage.getItem("maplevoca_lastbook_s"+sid),student.id);
  const before=await lastBook();
  if(process.env.CAPTURE&&!process.env.WEBKIT&&(tablet||mode==="phone"))
    await f.locator(".drawer-grid").screenshot({path:path.join(process.env.CAPTURE,mode+"-word.png")});
  await book(chosen).tap();
  step="voca home";
  await f.locator("#btnChangeBook").waitFor();
  if(teacher)check(await lastBook()===before,"teacher changed last book");
  else check(await lastBook()===chosen,"personal last book");
  check((await f.locator("#bkTitle").innerText()).includes(mode==="other"?"22개정":"26개정"),"open correct book");
  await f.locator("#btnChangeBook").tap();
  await book(chosen).waitFor();
  await tab("홈");
  await tab("교재");
  await p.getByRole("button",{name:/단어장 전체/}).tap();
  await f.locator(".drawer-card").first().waitFor();
  check(await f.locator("#scrShelf").isVisible(),"tab returns to drawer");
  if(tablet){
    step="tablet refresh";
    await book("ve_ess").waitFor();
    await book(chosen).tap();
    await f.locator(".lecrow").first().tap();
    await f.locator("#pickMc").tap();
    await f.locator("#scrMc.show #mcWord").waitFor();
    const question=await f.locator("#mcWord").innerText();
    revised=true;
    const fresh=p.waitForResponse(r=>new URL(r.url()).pathname==="/student-bundle"&&r.request().method()==="GET");
    await p.getByRole("button",{name:"새로고침",exact:true}).tap();
    await fresh;
    await p.getByRole("status").filter({hasText:"공부를 마치면"}).waitFor({timeout:3000});
    check(await f.locator("#scrMc.show").isVisible() && await f.locator("#mcWord").innerText()===question,"keep quiz during assignment change");
    await f.locator("#mcQuit").tap();
    await f.locator("#scrShelf.show").waitFor();
    await book("ve_ess").waitFor({state:"detached",timeout:2300});
    await book(chosen).waitFor();
    check(await book("ve_ess").count()===0,"remove obsolete tablet book");
    revised=false;
    step="new QR in same browser";
    const next=await ctx.newPage();
    await next.goto(origin+"/?tablet="+secret()+"#"+(await issue(b)).ticket);
    await next.getByRole("tab",{name:"교재",exact:true}).tap();
    await next.getByRole("button",{name:/단어장 전체/}).tap();
    const other=next.frameLocator('iframe[title="단어장"]');
    await other.locator('[data-book="wm_sn"]').waitFor();
    check(await other.locator('[data-book="wm_sn26"]').count()===0,"second QR own shelf");
    check(await next.evaluate(()=>!Object.keys(localStorage).some(k=>k.startsWith("maplevoca_lastbook"))),"no first reader history");
    await p.locator('iframe[title="단어장"]').waitFor({state:"detached"});
  }
  if(teacher)check(posts.length===0,"teacher posts");
  check(!errors.length&&!leaks.length,"errors "+errors.join(",")+" referrers "+JSON.stringify(leaks));
  await ctx.close();
  console.log("PASS",mode,width,canonical?"/voca":"/voca.html",count);
}
(async()=>{
  browser=process.env.WEBKIT?await webkit.launch({executablePath:process.env.WEBKIT}):await chromium.launch({executablePath:process.env.CHROME});
  try {
    await exercise("phone",390,true);
    await exercise("tablet",820,!!process.env.WEBKIT);
    await exercise("other",320,false);
    await exercise("teacher",430,true);
    await exercise("other",375,true,true);
  }finally{await browser.close()}
})().catch(e=>{console.error("FAIL",step,e.name,e.stack.split("\n").find(l=>l.includes("browser.cjs:")));process.exitCode=1});
