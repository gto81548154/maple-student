// node tests/browser/notebook269.cjs — 267차수 도구와 268차수 사전의 연결을 가상 PDF에서 확인한다.
const assert=require("node:assert/strict");
const {server,open}=require("./voice-harness/server.cjs");

async function check(profile){
  const {page:p,browser,errors,tap}=await open(profile,{dictionary:true});
  try{
    await tap("#pdf");
    await p.waitForSelector('.nb-paper[aria-busy=false]');
    const mode=p.getByRole("button",{name:"단어 뜻",exact:true});
    const panel=p.locator(".nb-word-panel");
    const hit=async y=>{
      const box=await p.locator(".nb-ink").boundingBox();
      await p.touchscreen.tap(box.x+.23*box.width,box.y+y*box.height);
    };
    assert.equal(await mode.getAttribute("aria-pressed"),"true");
    await hit(.21);
    await panel.getByText("마플 사전",{exact:true}).waitFor();
    assert.match(await panel.innerText(),/difficile · .*다루기 어려운, 까다로운, 이해하기 어려운/);
    await mode.tap();
    assert.equal(await mode.getAttribute("aria-pressed"),"false");
    assert.equal(await panel.count(),0);
    await hit(.41);
    assert.equal(await panel.count(),0);
    await mode.tap();
    await hit(.41);
    await panel.getByText("마플 사전",{exact:true}).waitFor();
    assert.match(await panel.innerText(),/spline · .*돌기 또는 맞은편 부품에서 그 돌기와 맞물리는 홈/);
    assert.deepEqual(errors,[]);
    console.log("통과",profile,"본문에서 difficile 뜻 확인 → 화면 이동 중 뜻 숨김 → spline 새 뜻 확인");
  }finally{await browser.close();}
}
(async()=>{
  const s=await server();
  try{for(const profile of ["Galaxy Tab S9","iPad Pro 11"])await check(profile);}
  finally{await s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
