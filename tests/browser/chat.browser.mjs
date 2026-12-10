import {createServer} from "vite";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
import assert from "node:assert/strict";
process.chdir(fileURLToPath(new URL("../../",import.meta.url)));
process.env.VITE_STUDENT_SYNC_API_URL="http://127.0.0.1:43181/student-bundle";
const server=await createServer({optimizeDeps:{entries:["index.html"]},server:{host:"127.0.0.1",port:43181,strictPort:true},logLevel:"error"});
await server.listen();
const browser=await chromium.launch({channel:process.env.CHAT_BROWSER_CHANNEL || undefined,headless:true});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block"});
  page.setDefaultTimeout(6000);
  page.on("pageerror",e=>console.error(e.message));
  const msg={id:"t-1",text:"수업 때 만나요",from:"t",by:"김 선생님",at:"2026-12-11T01:00:00.000Z"};
  let lists=0; let msgs=[msg], readS="",fail=true, attempts=[];
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=="127.0.0.1")return route.abort();
    if(url.pathname==="/student-bundle")return route.fulfill({json:{success:true,student:{id:"demo",name:"연습학생",school:"연습중",grade:"1"},todos:{},checklistData:{},records:{},videos:[],vocabWrongWords:{}}});
    if(url.pathname.startsWith("/chat/")){
      const body=route.request().postDataJSON();
      if(body.id!=="demo" || body.t!=="demo-link")return route.fulfill({status:403,json:{}});
      if(url.pathname.endsWith("/list"))lists++;
      if(url.pathname.endsWith("/list"))return route.fulfill({json:{msgs:msgs.filter(m=>!body.since || m.at>body.since),readS,readT:"",unread:readS?0:1}});
      if(url.pathname.endsWith("/read")){readS=body.through;return route.fulfill({json:{unread:0}});}
      attempts.push(body.clientId);
      if(fail){fail=false;return route.fulfill({status:503,json:{}});}
      const sent={id:"s-1",at:"2026-12-11T01:01:00.000Z",text:body.text,from:"s",by:""};msgs.push(sent);
      return route.fulfill({json:{msg:sent}});
    }
    return route.continue();
  });
  await page.goto("http://127.0.0.1:43181/?id=demo&t=demo-link");
  await page.getByRole("button",{name:"학원과 대화, 안 읽은 글 1개"}).click();
  await page.getByText(msg.text,{exact:true}).waitFor();
  await page.getByRole("textbox",{name:"메시지 쓰기"}).fill("네, 알겠습니다.");
  await page.getByRole("button",{name:"보내기",exact:true}).click();
  await page.getByRole("button",{name:"다시 보내기"}).click();
  await page.getByText("네, 알겠습니다.",{exact:true}).waitFor();
  assert.equal(attempts.length,2); assert.equal(attempts[0],attempts[1]);
  await page.getByRole("button",{name:"뒤로",exact:true}).click();
  await page.getByRole("button",{name:"학원과 대화, 안 읽은 글 0개"}).waitFor();
  await page.getByRole("tab",{name:/더보기/}).last().click();
  await page.getByRole("button",{name:"학원과 대화, 안 읽은 글 0개"}).click();
  await page.getByText(msg.text,{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.clock.install();
  await page.evaluate(()=>{
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const hiddenLists=lists;
  await page.clock.runFor(20000);
  assert.equal(lists,hiddenLists);
  console.log("학생앱 홈·더보기·받기·읽음·전송 실패 뒤 재시도 통과");
} finally {await browser.close();await server.close();}
