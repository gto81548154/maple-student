const assert = require("node:assert/strict");
const {server,open} = require("./voice-harness/server.cjs");
async function exercise(profile, homework=false) {
  const {page:p,browser,passes,errors,tap,frame,card,readPdf}=await open(profile,{homework});
  const count = f=>f.evaluate(()=>played.length);
  async function listen(f, act, n=1) {
    const before=await count(f);
    await act();
    await f.waitForFunction(target=>played.length>=target,before+n);
    const latest=await f.evaluate(()=>played.at(-1));
    assert(latest.peak>.02 && latest.length>4000);
    assert.equal(await count(f),before+n);
    return latest.length;
  }
  try {
    // 기기 목록이 비어 있어도 소리 데이터를 만들고, 화면을 나가면 끊는다.
    await p.locator("input").fill("app");
    await p.locator("input").focus();
    // 사전의 app이 먼저 떠도 단어장에 있는 apple의 발음을 비교한다.
    const appleRow=p.locator('[data-testid="word-search-row"]').filter({hasText:/^apple\b/i});
    const apple=await listen(p,()=>appleRow.tap());
    assert.equal(await listen(p,()=>tap('[data-testid="word-search-detail"] button')),apple);
    await tap('button[aria-label$="단어장 열기"]');
    const opened=await frame();
    await opened.waitForSelector(".lecrow.on");
    await tap("#home");
    const f=await card();
    const hit=await f.locator("#flWord").evaluate(w=>{
      const b=w.getBoundingClientRect();
      return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest(".word")===w;
    });
    assert(hit);
    assert.equal(await listen(f,()=>tap("#flWord",f)),apple);
    assert.equal(await f.evaluate(()=>flOpen),false);
    await tap("#flHint",f);
    assert.equal(await f.evaluate(()=>flOpen),true);
    await listen(f,()=>tap("#flWord .spk",f));
    assert.equal(await f.evaluate(()=>flOpen),true);
    await tap("#flNext",f);
    assert.notEqual(await listen(f,()=>tap("#flWord",f)),apple);
    await tap("#flPrev",f);
    assert.equal(await listen(f,()=>tap("#flWord",f)),apple);
    await tap("#flQuit",f);
    const enter=async kind=>{await tap(".lecrow",f);await tap("#pick"+kind,f);};
    await enter("Test");
    await listen(f,()=>tap("#word",f));
    const off=await count(f);
    await tap("#btnPass",f);
    await f.waitForSelector("#btnNext");
    assert.equal(await count(f),off);
    await tap("#btnNext",f);
    await tap("#btnQuit",f);
    await tap("#btnSet",f);
    await tap("#tgAuto",f);
    await tap("#mSet .closebtn",f);
    await enter("Mc");
    await listen(f,()=>tap("#mcWord",f));
    await listen(f,()=>tap(".mcop",f));
    await p.waitForTimeout(440);
    await listen(f,()=>tap("#mcWord",f));
    assert.equal(await f.evaluate(()=>qi),0);
    await tap("#mcTap",f);
    assert.equal(await f.evaluate(()=>qi),1);
    await tap("#mcQuit",f);
    await listen(f,()=>enter("Blink"));
    await tap("#bkPause",f);
    await listen(f,()=>tap("#bkWord",f));
    await listen(f,()=>tap("#bkPause",f));
    // 재생 중에는 종료가 숨겨지므로 다시 일시정지한다.
    await tap("#bkPause",f);
    await tap("#bkQuit",f);
    await listen(p,readPdf);
    await p.getByText("apple",{exact:true}).waitFor();
    assert.equal(await listen(p,()=>tap(".nb-word-panel strong")),apple);
    await tap('.nb-word-panel button[aria-label="낱말 뜻 닫기"]');
    if (await p.locator(".nb-more").isVisible()) await tap(".nb-more");
    await p.getByRole("button",{name:"내 단어",exact:true}).tap();
    await listen(p,()=>tap(".nb-list li button"));
    await tap(".nb-list button");
    await tap(".nb-head button");
    if (homework) {
      await tap("#hw");
      const hw=await frame();
      await hw.waitForSelector("#mcWord");
      for (let i=0;i<4;i++) {
        await listen(hw,()=>tap("#mcWord",hw));
        assert.equal(await hw.evaluate(()=>qi),i);
        assert.equal(passes.length,0);
        const answer=await hw.evaluate(()=>mcList.findIndex(c=>c.ok));
        await hw.locator(".mcop").nth(answer).tap();
        await p.waitForTimeout(450);
        await tap("#mcTap",hw);
      }
      await hw.waitForSelector("#mHwDone.show");
      assert.equal(passes.length,1);
      const {book,lecs,n,w}=passes[0];
      assert.deepEqual({book,lecs,n,w},{book:"wm_sn26",lecs:[1],n:4,w:0});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS",profile,await p.evaluate(()=>window.mockOutput?"simulated output":"Web Audio"),"home, book, card, back, test, auto, quiz, blink, pdf, list",homework?"hw pass x1":"");
  } catch(e) {
    console.error(profile, e.stack.split("\n").filter(l=>!l.includes("http")).slice(0,12).join("\n"));
    process.exitCode=1;
  } finally {await browser.close();}
}

(async()=>{
  const s=await server();
  try {
    const profiles=process.argv.slice(2);
    for (const name of profiles.length?profiles:["Pixel 7","iPhone 13","Galaxy Tab S9","iPad Pro 11"]) await exercise(name,name==="Pixel 7");
  } finally {await s.close();}
})();
