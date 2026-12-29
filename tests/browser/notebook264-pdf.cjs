// 기존 발음 시험대에서 실제 PDF.js와 가상 apple 한 쪽을 사용한다. 모든 저장은 메모리에서만 한다.
const {server,open}=require("./voice-harness/server.cjs");
const assert=require("node:assert/strict");

async function check(profile){
  const {browser,page:p,tap,errors}=await open(profile);
  try {
    const actions=[],events=[];
    // 기기가 보낸 기록을 그대로 확인해 줘야 재전송 여부까지 검사할 수 있다.
    await p.route(/\/api\/notebooks\/[^/]+\/ink\?/,async r=>{
      const req=r.request(),after=Number(new URL(req.url()).searchParams.get("after")||0);
      if(req.method()==="POST") events.push(...req.postDataJSON().events);
      return r.fulfill({json:{success:true,student:"demo",material:"sample",version:"1",
        after,revision:events.length,events:events.slice(after)}});
    });
    await p.route("http://127.0.0.1:5197/student-words",async r=>{
      const data=r.request().postDataJSON();
      assert.equal(data.studentId,"demo");
      actions.push(data.action);
      return r.fulfill({json:{success:true,folders:{names:[],items:{}}}});
    });
    await tap("#pdf");
    await p.waitForSelector('.nb-paper[aria-busy="false"]');
    assert.equal(await p.getByRole("button",{name:"단어 뜻",exact:true}).getAttribute("aria-pressed"),"true");
    const box=await p.locator(".nb-ink").boundingBox();
    await p.touchscreen.tap(box.x+box.width*.23,box.y+box.height*.21);
    await p.waitForFunction(()=>document.querySelector(".nb-word-panel")?.innerText.includes("사과"));
    await p.waitForFunction(()=>window.played.length>0);
    const audio=await p.evaluate(()=>window.played[0]);
    assert(audio.peak>.02&&audio.length>4000);
    await tap(".nb-save-word");
    await p.getByRole("button",{name:"완료",exact:true}).tap();
    await p.getByText("목록에 반영했어요",{exact:true}).waitFor();
    await p.waitForSelector(".nb-status[data-saved=true]");
    assert.deepEqual(actions,["folders","fileWord"]);
    const words=events.filter(e=>e.kind==="word");
    assert.equal(words.length,1);
    assert.equal(words[0].surface,"apple");
    assert.equal(words[0].page,1);
    assert.deepEqual(errors,[]);
    console.log("통과",profile,"PDF 낱말·사과 뜻·발음 데이터·목록과 기록 저장 1회");
  } finally {await browser.close();}
}

(async()=>{
  const srv=await server();
  try {for(const name of ["Galaxy Tab S9","iPad Pro 11"])await check(name);}
  finally {await srv.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
