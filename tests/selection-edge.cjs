
const path=require('node:path'),fs=require('node:fs'),{chromium}=require('playwright');
(async()=>{
 const {fixture}=await import(require('node:url').pathToFileURL(path.resolve('tests/selection-fixture.mjs')).href);
 const mock=fixture();
 const browser=await chromium.launch({executablePath:process.env.EDGE,headless:true});
 try {
   for(const scale of [1,3]){
    const p=await browser.newPage({viewport:{width:1152,height:950},deviceScaleFactor:scale});
    p.setDefaultTimeout(6000);
    await p.route('**/*',async r=>{
      const u=new URL(r.request().url()),f=u.pathname.slice(1);
      if(u.host!=='edge.invalid')return r.abort();
      if(['staff-selection.css','staff-selection.js','voca.html','book-drawer.css'].includes(f))
        return r.fulfill({body:fs.readFileSync('dist/'+f),contentType:(f.endsWith('html')?'text/html':f.endsWith('.js')?'application/javascript':'text/css')+';charset=utf-8'});
      if(f==='voca/staff-selection')return r.fulfill({json:await (await mock.call('admin')).json()});
      return r.fulfill({json:{}});
    });
    await p.goto('https://edge.invalid/voca.html?id=__master__&pick=1&mk=1&pk=1&t=admin-key&api=https://edge.invalid');
    await p.locator('#staffSelectionShelf .ss-level').nth(2).click();
    const el=p.locator('.ss-action').first();
    await el.waitFor();
    await p.evaluate(()=>document.fonts.ready);
    const session=await p.context().newCDPSession(p);
    await session.send('DOM.enable');await session.send('CSS.enable');
    const {root}=await session.send('DOM.getDocument');
    const {nodeId}=await session.send('DOM.querySelector',{nodeId:root.nodeId,selector:'.ss-action'});
    const {fonts}=await session.send('CSS.getPlatformFontsForNode',{nodeId});
    const style=await el.evaluate(x=>[x.innerText,getComputedStyle(x).fontSize,x.scrollWidth<=x.clientWidth,x.scrollHeight<=x.clientHeight]);
    console.log('Edge',browser.version(),'scale',scale,JSON.stringify(fonts),JSON.stringify(style));
    if(style[0]!=='빼기'||!style[2]||!style[3]||fonts.reduce((n,f)=>n+f.glyphCount,0)!==2)throw Error('font');
    await el.screenshot({path:path.join(process.env.TEST_ROOT,'edge'+scale+'.png')});
    await p.close();
   }
 }finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
