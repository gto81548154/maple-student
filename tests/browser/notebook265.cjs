// 저장소 루트에서 node tests/browser/notebook265.cjs. 로컬 PDF.js와 가상 계정만 사용한다.
const {server,open}=require("./voice-harness/server.cjs");
const assert=require("node:assert/strict");

// 같은 크기의 여덟 쪽. 화면에 실제 PDF가 표시되는지 확인할 수 있도록 쪽 번호도 넣는다.
function sample() {
  const objects=["<</Type/Catalog /Pages 2 0 R>>","",
    "<</Type/Font /Subtype/Type1 /BaseFont/Helvetica>>"];
  const kids=[];
  for(let n=1;n<=8;n++){
    const stream="BT /F1 28 Tf 60 466 Td (apple) Tj ET\n"+
      Array.from({length:16},(_,i)=>"BT /F1 10 Tf 60 "+(433-i*22)+" Td (Reading a book.  Page "+n+"  Line "+(i+1)+") Tj ET\n").join("");
    kids.push((objects.length+1)+" 0 R");
    objects.push("<</Type/Page /Parent 2 0 R /MediaBox[0 0 400 560] /Resources<</Font<</F1 3 0 R>>>> /Contents "+(objects.length+2)+" 0 R>>",
      "<</Length "+stream.length+">>\nstream\n"+stream+"endstream");
  }
  objects[1]="<</Type/Pages /Kids["+kids.join(" ")+"] /Count 8>>";
  let body="%PDF-1.4\n",xref="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
  objects.forEach((obj,i)=>{
    xref+=String(body.length).padStart(10,"0")+" 00000 n \n";
    body+=(i+1)+" 0 obj\n"+obj+"\nendobj\n";
  });
  return Buffer.from(body+xref+"trailer\n<</Size "+(objects.length+1)+" /Root 1 0 R>>\nstartxref\n"+body.length+"\n%%EOF\n");
}

async function check(profile,block=0,failFirst=false){
  const {browser,page:p,tap,errors}=await open(profile);
  try{
    const events=[{id:"line",page:6,kind:"pen",points:[{x:.25,y:.5},{x:.75,y:.5}]}];
    await p.route(/\/api\/notebooks\/[^/]+\/(pdf|meta|ink)\b/,r=>{
      const req=r.request(),url=new URL(req.url());
      if(url.pathname.endsWith("/pdf"))return r.fulfill({body:sample(),contentType:"application/pdf"});
      if(req.method()==="POST")events.push(...req.postDataJSON().events);
      const after=Number(url.searchParams.get("after")||0);
      return r.fulfill({json:{student:"demo",material:"sample",version:"1",after,
        events:events.slice(after),revision:events.length,words:[]}});
    });
    await p.evaluate(failFirst=>{
      const original=HTMLCanvasElement.prototype.getContext,seen=new WeakSet();
      window.paints=[];
      HTMLCanvasElement.prototype.getContext=function(...args){
        const label=this.getAttribute("aria-label");
        if(label?.endsWith("쪽 본문")&&!seen.has(this)){
          seen.add(this);
          window.paints.push({page:parseInt(label),w:this.width,h:this.height,at:performance.now()});
          if(failFirst && parseInt(label)===1 && this.width>800)throw new Error("가상 캔버스 할당 실패");
        }
        return original.apply(this,args);
      };
    },failFirst);
    await tap("#pdf");
    if(failFirst){
      await p.waitForFunction(()=>window.paints.some(r=>r.page===1&&r.w>800));
      await p.waitForTimeout(650);
      const preview=await p.locator('[aria-label="1쪽 본문"]').evaluate(c=>c.width);
      assert.ok(preview>0 && preview<=800);
      assert.deepEqual(await p.evaluate(()=>window.paints.filter(r=>r.w>800).map(r=>r.page)),[1]);
      assert.deepEqual(errors,[]);
      console.log("통과",profile,"큰 그림 실패 시 현재 미리보기 유지, 다음 쪽 큰 그림 보류");
      return;
    }
    await p.waitForFunction(()=>document.querySelector('[aria-label="1쪽 본문"]')?.width>1000);
    const empty=await p.locator('[aria-label="1쪽 필기"]').evaluate(c=>[c.width,c.height,c.clientWidth]);
    assert.ok(empty[0]===1&&empty[1]===1&&empty[2]>300,"빈 필기층도 터치 영역은 종이 크기");
    if(block){
      await p.waitForFunction(()=>document.querySelector('[aria-label="2쪽 본문"]')?.width>1000);
      assert.equal(await p.evaluate(()=>window.paints.some(r=>r.page===3&&r.w>800)),false);
    }
    const run=await p.evaluate(async block=>{
      const sc=document.querySelector(".nb-scroll"),dest=document.querySelector('[data-page="6"]');
      const dy=dest.getBoundingClientRect().top-sc.getBoundingClientRect().top-10;
      const start=performance.now(),top=sc.scrollTop;
      for(let i=1;i<=60;i++){
        await new Promise(requestAnimationFrame);
        sc.scrollTop=top+dy*i/60;
        // 클로드 재현 시험과 같은 15프레임 간격의 정지. 스크롤 알림보다 타이머가 앞서는 경우도 확인한다.
        if(block&&i%15===0){
          const until=performance.now()+block;
          while(performance.now()<until){}
        }
      }
      await new Promise(requestAnimationFrame);
      return {start,end:performance.now()};
    },block);
    await p.waitForFunction(()=>document.querySelector('[aria-label="6쪽 본문"]')?.width>1000);
    const paints=await p.evaluate(()=>window.paints);
    const moving=paints.filter(r=>r.at>=run.start && r.at<=run.end);
    const large=moving.filter(r=>r.w>800||r.h>1100);
    console.log(profile,block+"ms","이동 중 배경",moving.length,"큰 그림",large.length,
      "6쪽 너비",paints.filter(r=>r.page===6).map(r=>r.w));
    assert.ok(moving.some(r=>r.page===6));
    assert.deepEqual(large,[]);
    assert.equal(paints.filter(r=>r.page===6&&r.w>1000).length,1);
    if(block){
      await p.waitForFunction(()=>document.querySelector('[aria-label="7쪽 본문"]')?.width>1000);
      assert.equal(await p.evaluate(()=>window.paints.some(r=>r.page===8&&r.w>800)),false);
    }
    const ink=await p.locator('[aria-label="6쪽 필기"]').evaluate(c=>
      c.getContext("2d").getImageData(c.width/2,c.height/2,1,1).data[3]);
    assert.ok(ink>0,"배경을 바꿔도 기존 필기가 남아야 함");
    const box=await p.locator('[aria-label="6쪽 필기"]').boundingBox();
    await p.touchscreen.tap(box.x+box.width*.23,box.y+box.height*.15);
    await p.waitForFunction(()=>document.querySelector(".nb-word-panel")?.innerText.includes("사과"));
    const select=p.locator('select[aria-label="쪽 선택"]');
    await select.selectOption("1");
    await select.selectOption("8");
    await p.waitForFunction(()=>document.querySelector('[aria-label="8쪽 본문"]')?.width>1000);
    assert.equal(await p.locator('[aria-label="1쪽 본문"]').count(),0);
    await tap(".nb-layout");
    await select.selectOption("3");
    await p.waitForFunction(()=>document.querySelector('[aria-label="3쪽 본문"]')?.width>1000);
    assert.equal(await p.locator(".nb-paper").count(),1);
    assert.deepEqual(errors,[]);
    console.log("통과",profile,"필기·낱말 유지, 연속 쪽 이동과 가로 전환");
  }finally{await browser.close();}
}

module.exports={check};
if(require.main===module)(async()=>{
  const s=await server();
  try {for(const profile of ["Galaxy Tab S9","iPad Pro 11"]) await check(profile);}
  finally{await s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
