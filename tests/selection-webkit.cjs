// WebKit on Windows with simulated Apple user agents. No Apple hardware or external network.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {webkit}=require('playwright');
(async()=>{
  const {fixture}=await import('./selection-fixture.mjs');
  const mock=fixture(), out=process.env.TEST_ROOT;
  const browser=await webkit.launch({headless:true});
  try {
    for(const ipad of [false,true]){
      const name=ipad?'iPad':'iPhone';
      const page=await browser.newPage({
        viewport:{width:ipad?820:390,height:900},hasTouch:true,isMobile:true,acceptDownloads:true,
        userAgent:'Mozilla/5.0 ('+(ipad?'Macintosh; Intel Mac OS X 10_15':'iPhone; CPU iPhone OS 17_6 like Mac OS X')+') AppleWebKit/605.1.15 Version/17.6 Mobile/15E148 Safari/604.1'
      });
      page.setDefaultTimeout(5000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
      await page.addInitScript(isPad=>{
        delete AbortSignal.timeout;
        Object.defineProperty(navigator,'platform',{value:isPad?'MacIntel':'iPhone'});
        Object.defineProperty(navigator,'maxTouchPoints',{value:5});
        // An iPad with file sharing, and an iPhone without that permission.
        Object.defineProperty(navigator,'canShare',{value:({files})=>isPad&&files.length===1});
        Object.defineProperty(navigator,'share',{value:async({files})=>{
          window.lastShare={name:files[0].name,bytes:files[0].size,active:navigator.userActivation?.isActive};
          throw new DOMException('cancel','AbortError');
        }});
      },ipad);
      await page.route('**/*',async route=>{
        const r=route.request(),u=new URL(r.url());
        if(u.origin!=='https://check.invalid')return route.abort();
        if(u.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:
          '<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{width:100%;height:890px;border:none}</style><iframe src="/voca.html?id=__teacher__staff-B&pk=1&pick=1&t=staff-B-key&api=https://check.invalid"></iframe>'});
        if(['/voca.html','/staff-selection.js','/staff-export.js','/staff-selection.css','/book-drawer.css'].includes(u.pathname)){
          const type=u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':'text/html';
          return route.fulfill({contentType:type+'; charset=utf-8',body:fs.readFileSync('dist'+u.pathname)});
        }
        if(u.pathname==='/voca/staff-selection'){
          const result=await mock.send(new Request(u,{headers:r.headers()}));
          return route.fulfill({status:result.status,json:await result.json()});
        }
        return route.fulfill({json:u.pathname==='/voca/progress'?{success:true,data:null}:{}});
      });
      await page.goto('https://check.invalid/');
      const f=page.frameLocator('iframe');
      await f.locator('#staffSelectionShelf .ss-level').nth(2).tap();
      assert.equal(await f.locator('.ss-action').first().innerText(),'빼기');
      await f.locator('.ss-export').tap();
      const save=f.locator('.ss-save a');
      await save.waitFor();
      if (out) await f.locator('#staffSelection').screenshot({path:path.join(out,name+'.png')});
      const share=f.locator('.ss-save button');
      if(ipad){
        await share.tap();
        const meta=await save.evaluate(()=>window.lastShare);
        assert.ok(meta.bytes>500000 && meta.name.endsWith('.xlsx') && meta.active!==false);
      }else assert.equal(await share.count(),0);
      const [file]=await Promise.all([page.waitForEvent('download'),save.tap()]);
      assert.match(file.suggestedFilename(),/^숙제 미완료 단어 선별 .*\.xlsx$/);
      if(out)await file.saveAs(path.join(out,name+'.xlsx'));
      await f.locator('.ss-tabs button').last().tap();
      assert.equal(await save.count(),0);
      assert.deepEqual(errors,[]);
      console.log('PASS Windows WebKit',name,ipad?'simulated file share and cancel, download':'direct link without sharing','and cleanup');
      await page.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
