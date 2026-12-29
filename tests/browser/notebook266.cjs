// node tests/browser/notebook266.cjs — 가상 PDF와 메모리 저장소. 실제 계정이나 서버에 접근하지 않는다.
const assert=require("node:assert/strict");
const {server,open}=require("./voice-harness/server.cjs");

async function check(profile){
  const {page:p,browser,tap,errors}=await open(profile);
  const events=[];
  try{
    await p.route(/\/api\/notebooks\/[^/]+\/ink\?/,r=>{
      const req=r.request(),after=Number(new URL(req.url()).searchParams.get("after")||0);
      if(req.method()==="POST")events.push(...req.postDataJSON().events);
      return r.fulfill({json:{student:"demo",material:"sample",version:"1",after,
        events:events.slice(after),revision:events.length}});
    });
    await tap("#pdf");
    await p.waitForSelector('.nb-paper[aria-busy=false]');
    const press=name=>p.getByRole("button",{name,exact:true}).tap();
    const saved=()=>p.waitForSelector(".nb-status[data-saved=true]");
    assert.equal(await p.getByRole("button",{name:"화면 이동",exact:true}).count(),0);
    const hint=async()=>{
      const text=await p.locator(".nb-gesture:visible,.nb-mode:visible").innerText();
      assert.ok(text.includes("두 손가락으로 이동·확대"),text);
    };
    await press("펜");
    const widthList=[320,360,390,412,600,621,751,768,820,951,1024,1081,1152,1366];
    for(const width of widthList){
      await p.setViewportSize({width,height:800});
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      assert.equal(await p.evaluate(()=>innerWidth),width);
      await hint();
      const layout=await p.evaluate(()=>[".nb-head",".nb-tools",".nb-foot"].map(sel=>{
        const el=document.querySelector(sel),rect=el.getBoundingClientRect();
        const controls=[...el.querySelectorAll("button")].map(b=>b.getBoundingClientRect()).filter(r=>r.width);
        const overlap=controls.some((r,i)=>controls.some((t,j)=>j>i&&t.left<r.right-1&&t.right>r.left+1&&t.top<r.bottom-1&&t.bottom>r.top+1));
        return [sel,el.scrollWidth-el.clientWidth,controls.filter(r=>r.left<rect.left-1||r.right>rect.right+1||r.width<43.9||r.height<43.9).length,overlap];
      }));
      for(const [sel,overflow,small,overlap] of layout)assert.ok(overflow<=1&&!small&&!overlap,JSON.stringify([profile,width,sel,overflow,small,overlap]));
    }
    await p.setViewportSize({width:1152,height:820});
    await press("제목 접기");
    assert.equal(await p.locator(".nb-head").isVisible(),false);
    await hint();
    await press("제목 표시");
    await press("단어 뜻");await press("단어 뜻");
    assert.match(await p.locator(".nb-mode").innerText(),/화면 이동/);
    const canvas=p.locator(".nb-ink");
    const paper=await canvas.boundingBox();
    await p.touchscreen.tap(paper.x+.23*paper.width,paper.y+.21*paper.height);
    assert.equal(await p.locator(".nb-word-panel").count(),0);
    assert.equal(events.length,0);
    await press("펜");await press("빨강 바로 쓰기");
    await press("형광펜");await press("펜");
    assert.equal(await p.locator('[aria-label="빨강 바로 쓰기"]').getAttribute("aria-pressed"),"true");
    await press("펜 설정");await press("☆ 즐겨찾기 추가");await press("완료");
    await press("도구 더보기");await press("빠른 펜 1 볼펜");
    await canvas.evaluate(c=>{
      const capture=c.setPointerCapture.bind(c);
      c.setPointerCapture=id=>{if(c.hasPointerCapture(id))capture(id)};
    });
    const send=(kind,x,y,type="pen",size=1)=>canvas.evaluate((c,[kind,x,y,type,size])=>{
      const r=c.getBoundingClientRect();
      c.dispatchEvent(new PointerEvent("pointer"+(kind==="hover"?"move":kind),
        {bubbles:true,clientX:r.left+x,clientY:r.top+y,width:size,height:size,button:0,
          buttons:kind==="move"||kind==="down"?1:0,pointerId:type==="touch"?2:1,pointerType:type}));
    },[kind,x,y,type,size]);
    const ring=p.locator(".nb-eraser-ring");
    const checkRing=async(x,y,fraction)=>{
      const [r,c]=await Promise.all([ring.boundingBox(),canvas.boundingBox()]);
      assert.ok(r&&Math.abs(r.width-c.width*fraction)<.15&&Math.abs(r.width-r.height)<.15,JSON.stringify({r,c}));
      assert.ok(Math.abs(r.x+r.width/2-c.x-x)<1.1&&Math.abs(r.y+r.height/2-c.y-y)<1.1);
    };
    const pixel=x=>canvas.evaluate((c,x)=>{
      const density=c.width/c.getBoundingClientRect().width;
      return c.getContext("2d").getImageData(x*density,180*density,1,1).data[3];
    },x);
    await send("down",100,180);await send("move",220,180);await send("up",350,180);
    await saved();
    assert.ok(await pixel(150)>0);
    await press("지우개 종류");await press("부분 지우기");
    await hint();
    await send("hover",205,145);await checkRing(205,145,.023);
    assert.equal(events.length,1);
    await send("down",205,145);await send("move",205,190);await checkRing(205,190,.023);
    await send("up",205,215);await saved();
    assert.equal(await ring.isVisible(),false);
    assert.equal(await pixel(205),0);
    assert.ok(await pixel(150)>0);
    await press("되돌리기");await saved();assert.ok(await pixel(205)>0);
    await press("지우개 종류");await press("획 지우기");
    await hint();
    await send("down",150,180,"touch",80);assert.equal(await ring.isVisible(),false);
    await send("down",150,180,"touch",12);assert.equal(await ring.isVisible(),false);
    await send("up",150,180,"touch",12);
    await send("down",150,180);await checkRing(150,180,.024);
    await send("cancel",150,180);
    assert.equal(await ring.isVisible(),false);
    await send("down",150,180);await send("up",150,180);await saved();
    assert.equal(await pixel(300),0);
    await press("되돌리기");await saved();assert.ok(await pixel(300)>0);
    assert.deepEqual(events.map(e=>e.kind),["pen","mask","undo","remove","undo"]);
    await press("확대");
    await send("hover",320,180,"mouse");await checkRing(320,180,.024);
    await send("out",320,180,"mouse");assert.equal(await ring.isVisible(),false);
    const fingerIcon=p.locator(".nb-finger svg path").last();
    const off=await fingerIcon.getAttribute("d");
    await press("손가락 필기");
    assert.notEqual(await fingerIcon.getAttribute("d"),off);
    await send("down",320,180,"touch",12);await checkRing(320,180,.024);
    await send("cancel",320,180,"touch",12);assert.equal(await ring.isVisible(),false);
    await send("hover",320,180);await press("단어 뜻");assert.equal(await ring.count(),0);
    assert.equal(await p.locator(".nb-finger").getAttribute("aria-pressed"),"false");
    assert.deepEqual(errors,[]);
    console.log("통과",profile,"화면 폭",widthList.length,"종, 펜·형광펜 전환, 이동, 지우기 두 종류와 원, 취소·복구");
  }finally{await browser.close();}
}
(async()=>{
  const s=await server();
  try{for(const profile of ["Galaxy Tab S9","iPad Pro 11"])await check(profile);}
  finally{await s.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
