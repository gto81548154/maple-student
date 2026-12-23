// Run with SELECTION_SOURCE and EDGE. No traffic leaves the test browser.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
  const {fixture}=await import('./selection-fixture.mjs');
  const mock=fixture();
  const browser=await chromium.launch({executablePath:process.env.EDGE,headless:true});
  const errors=[],writes=[],events=[];
  const read=f=>fs.readFileSync(path.join(process.env.BUILT?'dist':'public',f));
  const screens=process.env.TEST_ROOT;
  async function start(user,width=1250,student=false,tablet=false,masterHome=false,backend=mock,delay=null){
    const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<900,acceptDownloads:true});
    await page.addInitScript(()=>{delete AbortSignal.timeout;});
    page.setDefaultTimeout(4800);
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{ if(m.text()==='picked')events.push('picked'); });
    const id=student?'pupil':user==='admin'?'__master__':'__teacher__'+user;
    const params=new URLSearchParams({api:'http://local.test',id,t:user+(tablet?'-tablet':'-key'),
      ...(!student?{pick:'1'}:{}),...(!student&&!masterHome?{pk:'1'}:{}),...(user==='admin'?{mk:'1'}:{})});
    if(delay){params.set('pbook','wm_basic');params.set('plec','1,2');}
    const url=tablet?'tablet=1':params.toString();
    const frame='<meta charset="utf-8"><style>body{margin:0}section{max-width:568px;margin:auto;padding:16px}iframe{border:0;width:100%;height:900px}</style><style>'+
      fs.readFileSync('src/screens/teacher/teacher.css','utf8')+'</style>'+
      '<script>window.mapleTabletVoca=win=>{const f=win.fetch.bind(win);win.fetch=(src,init={})=>{let u=new URL(src,location.href);if(u.searchParams.has("t")){const headers=new Headers(init.headers); headers.set("X-Mapl-Tablet",u.searchParams.get("t"));u.searchParams.delete("t");return f(u.href,{...init,headers})}return f(src,init)};return '+JSON.stringify(params.toString())+'}; window.onmessage=e=>{if(e.data?.type==="maplVocaPicked")console.log("picked")}</script>'+
      '<section><div class="th-voca-pick"><iframe src="/voca.html?'+url+'"></iframe></div></section>';
    await page.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url()),p=u.pathname;
      if(masterHome && /staff-(selection|export)/.test(p)) errors.push('master home requested '+p);
      if(u.host!=='local.test') return route.abort();
      if(delay && p==='/voca/books-meta')return route.fulfill({json:{books:[{id:'wm_basic',v:'slow',n:40}],ready:['wm_basic']}});
      if(delay && (p==='/voca/books/wm_basic.json'||p.startsWith('/voca/picks/'))){
        if(p===delay.path){
          delay.started.resolve();
          await delay.release.promise;
        }
        const json=p.startsWith('/voca/picks/')?{}:Array.from({length:40},(_,i)=>({id:i+1,w:'slow'+i,senses:[{m:['뜻']}],lec:1+Math.floor(i/10),p:'',st:'',ef:'',ed:'',wr:['가','나','다']}));
        await route.fulfill({json});
        if(p===delay.path)delay.finished.resolve();
        return;
      }
      if(p==='/') return route.fulfill({contentType:'text/html',body:frame});
      if(['/voca.html','/staff-selection.js','/staff-selection.css','/book-drawer.css','/staff-export.js'].includes(p)){
        const type=p.endsWith('css')?'text/css':p.endsWith('js')?'application/javascript':'text/html';
        return route.fulfill({contentType:type+'; charset=utf-8',body:read(p.slice(1))});
      }
      if(p==='/voca/staff-selection'){
        if(student) errors.push('student fetched staff data');
        if(u.searchParams.has('t')) errors.push('token in URL');
        if(tablet && !req.headers()['x-mapl-tablet']) errors.push('no tablet header');
        const r=await backend.send(new Request(u,{method:req.method(),headers:req.headers(),body:req.postData()}));
        return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()});
      }
      if(req.method()!=='GET') writes.push([p,req.postData()]);
      if(p==='/voca/progress') return route.fulfill({json:{success:true,data:null}});
      return route.fulfill({json:{}});
    });
    await page.goto('http://local.test/');
    const f=page.frameLocator('iframe');
    await f.locator('#bookGrid > *').first().waitFor({state:'attached'});
    return {page,f};
  }
  try{
    const {page,f}=await start('admin');
    const shelf='#staffSelectionShelf .ss-level';
    const row='#staffSelection [data-word]';
    const master=await start('admin',1250,false,false,true);
    assert.ok(await master.f.locator('#bookGrid > *').count());
    assert.equal(await master.f.locator('#staffSelectionShelf').isVisible(),false);
    assert.equal(await master.f.locator(shelf).count(),0);
    assert.equal(await page.frames()[1].evaluate(()=>typeof AbortSignal.timeout),'undefined');
    console.log('PASS master home ordinary books only; native timeout unavailable');
    for (const path of ['/voca/books/wm_basic.json','/voca/picks/wm_basic.json']){
      const delay={path,started:Promise.withResolvers(),release:Promise.withResolvers(),finished:Promise.withResolvers()};
      const slow=await start('admin',390,false,false,false,mock,delay);
      await Promise.race([delay.started.promise,slow.page.waitForTimeout(3500).then(()=>{throw Error('Missing delayed '+path);})]);
      await slow.f.locator(shelf).nth(2).tap();
      await slow.f.locator('.ss-count').waitFor();
      delay.release.resolve();
      await delay.finished.promise;
      await slow.page.waitForTimeout(200);
      assert.equal(await slow.f.locator('#brandSub').textContent(),'시험용 단어 선별');
      assert.equal(await slow.f.locator('.ss-select').inputValue(),'jigak-3');
      assert.ok(await slow.f.locator('.ss-count').isVisible());
      await slow.f.locator('#btnShelf').tap();
      assert.equal(await slow.f.locator('#brandSub').textContent(),'단어장 선택');
      await slow.page.close();
      console.log('PASS late ordinary response ignored and shelf restored',path);
    }
    await f.locator(shelf).first().waitFor();
    assert.equal(await f.locator(shelf).count(),10);
    assert.deepEqual(await f.locator('#staffSelectionShelf .ss-tally').allTextContents(),
      ['241개-41',...Array(4).fill('240개-40'),...Array(5).fill('223개-23')]);
    if(screens) await f.locator('#staffSelectionShelf').screenshot({path:path.join(screens,'shelf.png')});
    const origBooks=await f.locator('#bookGrid').innerText();
    await f.locator(shelf).nth(2).click();
    await f.locator(row).first().waitFor();
    assert.equal(await f.locator(row).count(),240);
    assert.equal(await f.locator('.ss-action').first().innerText(),'빼기');
    if(screens) await f.locator('.ss-action').first().screenshot({path:path.join(screens,'button.png')});
    assert.match(await f.locator(row).first().innerText(),/absorb/);
    console.log('PASS owner 10 / first 240');
    const mobile=await start('staff-B',390,false,true);
    const mf=mobile.f;
    await mf.locator(shelf).first().waitFor();
    assert.equal(await mf.locator(shelf).count(),5);
    assert(!/지각/.test(await mf.locator('#staffSelectionShelf').innerText()));
    await mf.locator(shelf).nth(2).click();
    assert.equal(await mf.locator('.ss-tag').filter({hasText:'뜻 확인'}).count(),45);
    console.log('PASS tablet staff-B 5 / 45 flags');
    const a=await start('staff-A',820);
    await a.f.locator(shelf).first().waitFor();
    assert.equal(await a.f.locator(shelf).count(),5);
    assert(!/미완료/.test(await a.f.locator('#staffSelectionShelf').innerText()));
    if(screens) await a.f.locator('#staffSelectionShelf').screenshot({path:path.join(screens,'jigak.png')});
    const full=await start('staff-A',1250,false,false,false,fixture());
    await full.f.locator(shelf).first().click();
    const box=full.f.locator('#staffSelection');
    assert.equal(await full.f.locator(row).count(),241);
    assert.equal(await box.locator('.ss-tab').count(),2);
    assert.doesNotMatch(await box.innerText(),/예비 단어|AI 비교|AI 제외/);
    assert.deepEqual(await box.locator('[data-word] .ss-number').allTextContents(),Array.from({length:241},(_,i)=>String(i+1)));
    assert.equal(await box.locator('.ss-guide').textContent(),'목표 200개 · 41개 더 빼기');
    if(screens)await box.screenshot({path:path.join(screens,'full.png')});
    await box.getByRole('button',{name:'order 빼기',exact:true}).click();
    await box.getByText('남은 단어 240개',{exact:true}).waitFor();
    assert.equal(await box.locator('.ss-level').first().locator('.ss-gap').textContent(),'-40');
    await box.getByText('뺀 단어 1',{exact:true}).click();
    assert.equal(await box.locator('[data-word]').count(),1);
    await box.getByRole('button',{name:'order 되돌리기',exact:true}).click();
    await box.getByText('남은 단어 241개',{exact:true}).waitFor();
    await full.page.close();
    console.log('PASS teacher full 241, continuous numbers, former reserve removed -41 to -40, restored, owner-only tab absent');
    const other=await start('staff-C'),pupil=await start('pupil',360,true);
    await other.page.waitForTimeout(250);
    for(const x of [other,pupil]) assert.equal(await x.f.locator(shelf).count(),0);
    assert.equal(await other.f.locator('#staffSelectionShelf').isVisible(),false);
    console.log('PASS staff-A 5 / other 0 / pupil 0');
    for(const b of [page,mobile.page]){
      await b.waitForTimeout(140);
      const frame=b.frames()[1];
      const dims=await frame.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
      assert.equal(dims[0],dims[1],JSON.stringify(dims));
      console.log('layout',dims);
    }
    const first=f.locator('[data-word="jigak-pollute"]');
    const count=f.locator('.ss-count');
    const waitCount=async n=>count.filter({hasText:'남은 단어 '+n+'개'}).waitFor();
    const changed=/^원장 · \d{1,2}월 \d{1,2}일 \d{1,2}:\d\d에 바꿈$/;
    assert.equal(await f.locator('.ss-editor').count(),0);
    await first.locator('.ss-action').click();
    await waitCount(239);
    assert.equal(await f.locator('.ss-editor').count(),1);
    assert.match(await first.locator('.ss-editor').innerText(),changed);
    assert.equal(await first.locator('.ss-editor').evaluate(el=>getComputedStyle(el).display),'inline-block');
    await a.f.locator(shelf).nth(2).click();
    assert.equal(await a.f.locator('.ss-editor').count(),0);
    await a.f.locator('[data-word="jigak-pollute"] .ss-action').click();
    await a.f.getByText(/다른 변경/).waitFor();
    await a.f.locator('.ss-ack').click();
    assert.match(await a.f.locator('[data-word="jigak-pollute"] .ss-editor').innerText(),changed);
    await page.reload();
    await f.locator(shelf).nth(2).click();
    await waitCount(239);
    assert.equal(await first.locator('.ss-action').innerText(),'되돌리기');
    await first.locator('.ss-action').click();
    await waitCount(240);
    const save=mock.env.PRINT_FILES.put;
    mock.env.PRINT_FILES.put=async()=>{throw Error('offline');};
    await first.locator('.ss-action').click();
    await f.getByText(/아직 저장되지 않았습니다/).waitFor();
    await waitCount(240);
    mock.env.PRINT_FILES.put=save;
    await f.locator('.ss-ack').click();
    assert.equal(await f.locator('.ss-editor').count(),1);
    console.log('PASS 240 → 239 → reload → 240 / conflict / failed save');
    // 한국 시각으로 날짜가 넘어가는 때와 긴 이름을 좁은 화면에서 본다.
    const named=await start('staff-A',390);
    await named.page.route('**/voca/staff-selection?*',async r=>{
      const res=await mock.call('staff-A');
      const json=await res.json();
      for (const group of json.groups) for (const w of group.rows){
        if(w.id==='jigak-fascinate') Object.assign(w,{rev:3,status:'뺌',editor:'담당 가',time:'2026-12-31T15:05:09.000Z'});
        if(w.id==='jigak-slide') Object.assign(w,{rev:1,editor:'아주 긴 이름을 쓰는 담당 선생님 두 번째 줄 확인',time:'2026-12-23T00:41:00.000Z'});
      }
      return r.fulfill({json});
    });
    await named.page.reload();
    await named.f.locator(shelf).nth(2).tap();
    assert.equal(await named.f.locator('[data-word="jigak-fascinate"] .ss-editor').innerText(),'담당 가 · 1월 1일 0:05에 바꿈');
    assert.match(await named.f.locator('[data-word="jigak-slide"] .ss-editor').innerText(),/12월 23일 9:41에 바꿈$/);
    assert.equal(Math.max(...await named.page.frames()[1].evaluate(()=>
      Array.from(document.querySelectorAll('.ss-list,.ss-row'),e=>e.scrollWidth-e.clientWidth))),0);
    if(screens) await named.f.locator('#staffSelection').screenshot({path:path.join(screens,'editor-390.png')});
    await named.page.close();
    console.log('PASS last editor and Korean time, untouched words blank');
    const offline=await start('staff-A',390);
    const view=offline.f;
    await view.locator(shelf).nth(3).click();
    const word=view.locator('.ss-action').nth(127);
    await word.evaluate(el=>el.scrollIntoView({block:'center'}));
    const state=async()=>view.locator('#staffSelection').evaluate(el=>[
      el.querySelector('.ss-select').value,el.querySelector('.ss-list').scrollTop,
      el.querySelector('.ss-count').textContent,el.querySelectorAll('.ss-action')[127].textContent]);
    const before=await state();
    assert.ok(before[1]>0 && before[0]==='jigak-4');
    const requests=[];
    const pathMatch='**/voca/staff-selection?*';
    let mode='offline',resumeRequest;
    const handler=async r=>{
      const verb=r.request().method();
      requests.push(verb);
      if(mode==='conflict' && verb==='PUT') return r.fulfill({status:409,json:{}});
      if(mode==='stall' && verb==='PUT') await new Promise(resolve=>{resumeRequest=resolve;});
      return r.abort('internetdisconnected');
    };
    await offline.page.route(pathMatch,handler);
    await word.tap();
    await view.getByText(/저장 여부 미확인/).waitFor();
    assert.deepEqual(requests,['PUT','GET']);
    assert.ok(await word.isDisabled());
    assert.deepEqual(await state(),before);
    if(screens) await view.locator('#staffSelection').screenshot({path:path.join(screens,'offline.png')});
    await view.getByRole('button',{name:'새로 읽기',exact:true}).tap();
    await view.locator('#staffSelection[aria-busy=false]').waitFor();
    assert.deepEqual(requests,['PUT','GET','GET']);
    assert.deepEqual(await state(),before);
    async function recover(){
      await offline.page.unroute(pathMatch,handler);
      await view.getByRole('button',{name:'새로 읽기',exact:true}).tap();
      await view.getByText(/아직 저장되지 않았습니다/).waitFor();
      await view.locator('.ss-ack').tap();
      assert.deepEqual(await state(),before);
    }
    await recover();
    await offline.page.route(pathMatch,handler);
    mode='conflict';
    await word.tap();
    await view.getByText(/저장 여부 미확인/).waitFor();
    assert.deepEqual(requests,['PUT','GET','GET','PUT','GET']);
    assert.deepEqual(await state(),before);
    await recover();
    await offline.page.route(pathMatch,handler);
    mode='stall';
    const since=Date.now();
    await word.tap();
    await view.getByText(/저장 여부 미확인/).waitFor({timeout:19500});
    assert.ok(Date.now()-since>=14800);
    resumeRequest();
    assert.deepEqual(await state(),before);
    await recover();
    await view.getByText(/누를 때마다/).waitFor();
    assert.deepEqual(await state(),before);
    await offline.page.route(pathMatch,r=>r.fulfill({status:403,json:{}}));
    await word.tap();
    await view.locator('#staffSelection').waitFor({state:'hidden'});
    assert.equal(await view.locator(row).count(),0);
    assert.equal(await view.locator(shelf).count(),0);
    await view.getByText(/다시 로그인해 주세요/).waitFor();
    console.log('PASS access revoked while editing clears private words and shelf');
    await offline.page.close();
    console.log('PASS offline PUT, manual reload failure, conflict with failed GET, 15s timeout, reconnect: level 4, count, word and scroll preserved');
    const figButton=f.locator('[data-word="jigak-figure"] .ss-action');
    await figButton.click();
    await waitCount(239);
    await first.locator('.ss-action').click();
    await waitCount(238);
    await f.getByText('AI 비교',{exact:true}).click();
    assert.match(await f.locator('.ss-summary').innerText(),/선생님 2개 · AI 40개 제외 · 둘 다 뺌 1개/);
    assert.deepEqual(await f.locator('.ss-group summary').allTextContents(),['선생님만 뺌 1개','AI만 뺌 39개','둘 다 뺌 1개']);
    assert.equal(await f.locator('.ss-action').count(),0);
    assert.equal(await f.locator('.ss-group').first().locator('.ss-word').textContent(),'pollute');
    assert.equal(await f.locator('.ss-group').last().locator('.ss-word').textContent(),'figure');
    if(screens) await f.locator('#staffSelection').screenshot({path:path.join(screens,'compare.png')});
    await f.locator('.ss-tab').first().click();
    await figButton.click();
    await waitCount(239);
    await first.locator('.ss-action').click();
    await waitCount(240);
    console.log('PASS owner read-only comparison: teacher-only, AI-only, both and restore');
    await first.locator('.ss-word').click({button:'right'});
    await f.locator('.ss-menu').getByText('4단계로').focus();
    await page.keyboard.press('Escape');
    assert.equal(await f.locator('.ss-menu').count(),0);
    await first.locator('.ss-word').click({button:'right'});
    if(screens) await f.locator('#staffSelection').screenshot({path:path.join(screens,'move.png')});
    await f.locator('.ss-menu').getByText('4단계로').click();
    await waitCount(239);
    await f.locator('.ss-layout .ss-level').nth(3).click();
    await waitCount(241);
    assert.match(await first.innerText(),/3단계에서 옴/);
    await f.locator('.ss-list').evaluate(el=>el.scrollTop=0);
    const touch=mf.locator('[data-word="sukje-above%20all"] .ss-word');
    const pos=await touch.boundingBox();
    const cdp=await mobile.page.context().newCDPSession(mobile.page);
    const hold=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pos.x+6,y:pos.y+8}]});
    const release=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await hold();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:pos.x+6,y:pos.y+23}]});
    await mobile.page.waitForTimeout(590);
    await release();
    assert.equal(await mf.locator('.ss-menu').count(),0);
    const ml=mf.locator('.ss-list');
    await ml.evaluate(el=>el.scrollTop=el.scrollHeight);
    await mobile.page.waitForTimeout(100);
    const last=await mf.locator('[data-word="sukje-widespread"] .ss-word').boundingBox();
    const oldState=JSON.stringify([...mock.records]);
    const x=last.x+42,y=last.y+10;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await mf.locator('.ss-menu[data-holding]').waitFor();
    if(screens) await mf.locator('#staffSelection').screenshot({path:path.join(screens,'holding.png')});
    await release();
    await mf.locator('.ss-menu:not([data-holding])').waitFor();
    const option=mf.locator('.ss-menu').getByText('4단계로');
    // Reproduce an extra synthesized click with no new pointerdown.
    await option.evaluate(b=>{
      b.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));
      b.click();
    });
    await mobile.page.waitForTimeout(160);
    assert.equal(JSON.stringify([...mock.records]),oldState);
    assert.equal(await mf.locator('.ss-menu').count(),1);
    await mobile.page.keyboard.press('Escape');
    await ml.evaluate(el=>el.scrollTop=0);
    await mobile.page.waitForTimeout(110);
    console.log('PASS bottom-row hold and release, synthetic click blocked, no write');
    await hold();
    await mobile.page.waitForTimeout(600);
    await release();
    await mf.locator('.ss-menu').getByText('4단계로').tap();
    await mf.locator('.ss-count').filter({hasText:'222개'}).waitFor();
    await mf.locator('.ss-select').selectOption('sukje-4');
    assert.equal(await mf.locator('.ss-count').innerText(),'남은 단어 224개');
    assert.match(await mf.locator('[data-word="sukje-above%20all"]').innerText(),/3단계에서 옴/);
    console.log('PASS right-click / hold / scroll cancel / tablet moves / both counters');
    await f.locator('[data-word="jigak-loosen"] .ss-action').click();
    await waitCount(240);
    if(screens) {
      for(const [x,name] of [[{page,f},'owner'],[mobile,'staffB'],[a,'staffA']]){
        const [download]=await Promise.all([x.page.waitForEvent('download'),x.f.locator('.ss-export').click()]);
        assert.ok(download.suggestedFilename().endsWith('.xlsx'));
        await download.saveAs(path.join(screens,name+'.xlsx'));
        await x.f.getByText(/엑셀 파일을 만들었습니다/).waitFor();
        await x.f.locator('#staffSelection').screenshot({path:path.join(screens,name+'.png')});
      }
      console.log('PASS 3 account downloads');
    }
    await mobile.page.setViewportSize({width:320,height:680});
    await mf.locator('.ss-select').selectOption('sukje-3');
    await mf.locator('.ss-tab').last().click();
    const narrow=mobile.page.frames()[1];
    const layout=await narrow.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
      ...Array.from(document.querySelectorAll('.ss-list,.ss-row,.ss-foot,.ss-main'),e=>e.scrollWidth-e.clientWidth)]);
    assert.equal(Math.max(...layout),0);
    await mf.locator('.ss-tab').first().click();
    await mf.locator('.ss-foot .ss-plain').click();
    await mf.locator('.ss-status').filter({hasText:'누를 때마다'}).waitFor();
    await page.setViewportSize({width:980,height:720});
    await f.locator('.ss-export').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    console.log('PASS 320px removed list and refresh / 980px desktop');
    await f.locator('#btnShelf').click();
    assert.equal(await f.locator('#bookGrid').innerText(),origBooks);
    let missing=true;
    await page.route('**/voca/staff-selection?*',async r=>missing?
      r.fulfill({status:404,json:{}}):r.fallback());
    await page.reload();
    await f.getByText(/서버 버전 확인/).waitFor();
    assert.equal(await f.locator(shelf).count(),0);
    assert.equal(await f.locator('#bookGrid').innerText(),origBooks);
    if(screens) await f.locator('#staffSelectionShelf').screenshot({path:path.join(screens,'warning.png')});
    missing=false;
    await f.getByRole('button',{name:'다시 불러오기',exact:true}).click();
    await f.locator(shelf).first().waitFor();
    assert.equal(await f.locator(shelf).count(),10);
    console.log('PASS missing API warning + recovery; 403 hidden, 404 visible');
    // Commit on the actual mock handler, then lose just the response in transit.
    const isolated=fixture();
    const lab=await start('admin',390,false,false,false,isolated);
    const board=lab.f;
    await board.locator(shelf).nth(2).tap();
    const apiLog=[];
    let lose=true;
    await lab.page.route(pathMatch,async route=>{
      const req=route.request();
      apiLog.push(req.method());
      if(req.method()==='PUT' && lose){
        const result=await isolated.send(new Request(req.url(),{method:'PUT',headers:req.headers(),body:req.postData()}));
        assert.equal(result.status,200);
        return route.abort('connectionreset');
      }
      return route.fallback();
    });
    const ack=board.locator('.ss-ack');
    const action=board.locator('[data-word="jigak-absorb"] .ss-action');
    assert.equal(await action.getAttribute('aria-label'),'absorb 빼기');
    await action.tap();
    await board.getByText(/absorb · 이미 저장되었습니다/).waitFor();
    assert.equal(await action.getAttribute('aria-label'),'absorb 되돌리기');
    assert.ok(await action.isDisabled());
    if(screens) await board.locator('#staffSelection').screenshot({path:path.join(screens,'confirmed.png')});
    const tryAgain=async()=>{
      const box=await action.boundingBox();
      await lab.page.touchscreen.tap(box.x+20,box.y+12);
      await lab.page.waitForTimeout(440);
      await lab.page.touchscreen.tap(box.x+20,box.y+12);
      assert.ok(await action.isDisabled());
    };
    await tryAgain();
    assert.deepEqual(apiLog,['PUT','GET']);
    await ack.tap();
    await action.tap();
    await board.getByText(/absorb · 이미 저장되었습니다/).waitFor();
    await tryAgain();
    assert.deepEqual(apiLog,['PUT','GET','PUT','GET']);
    assert.equal(await action.getAttribute('aria-label'),'absorb 빼기');
    await ack.tap();
    console.log('PASS lost remove/restore responses, one read each, repeated taps ignored');
    lose=false;
    const fig=board.locator(row).first().locator('.ss-number');
    const beforeClose=apiLog.length;
    for(const tap of [false,true]){
      await fig.click({button:'right',position:{x:4,y:6}});
      await board.locator('.ss-menu').waitFor();
      if(tap) await action.tap(); else await action.click();
      await board.locator('.ss-menu').waitFor({state:'detached'});
      assert.equal(apiLog.length,beforeClose);
      assert.equal(await action.getAttribute('aria-label'),'absorb 빼기');
    }
    console.log('PASS outside touch and click close menu without a write');
    assert.equal((await isolated.call('staff-A',{id:'jigak-pollute',rev:0,action:'remove'})).status,200);
    await action.tap();
    await board.getByText(/다른 분이 바꾼 1개/).waitFor();
    assert.equal(await board.locator('.ss-count').innerText(),'남은 단어 238개');
    await action.tap();
    await board.getByText(/absorb · 저장됨$/).waitFor();
    assert.ok(!(await board.locator('.ss-status').innerText()).includes('다른 분'));
    console.log('PASS fresh independent edit counted once, unchanged historical edits excluded');
    isolated.records.set('staff-selection/self-v2/sukje.json',{body:'bad',etag:'bad'});
    let downloads=0;
    lab.page.on('download',()=>downloads++);
    await board.locator('.ss-export').tap();
    await board.getByText(/엑셀을 만들지/).waitFor();
    await board.locator('#btnShelf').tap();
    assert.equal(await board.locator(shelf).count(),5);
    await board.getByText(/숙제 미완료 단어 선별 · 기록 확인 필요/).first().waitFor();
    if(screens) await board.locator('#staffSelectionShelf').screenshot({path:path.join(screens,'partial.png')});
    assert.equal(downloads,0);
    isolated.records.delete('staff-selection/self-v2/sukje.json');
    await board.getByRole('button',{name:'다시 불러오기',exact:true}).tap();
    await board.locator(shelf).nth(9).waitFor();
    assert.equal(await board.locator(shelf).count(),10);
    console.log('PASS partial read, no partial Excel, healthy group available, all 10 recovered');
    assert.deepEqual(writes.filter(([p])=>/picks|hw-clear/.test(p)),[]);
    assert.deepEqual(events,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS unchanged shelf / no legacy save or homework notification / no page errors');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
