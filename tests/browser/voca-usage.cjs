// npm ci, npx playwright install chromium webkit, node tests/browser/voca-usage.cjs
// 선택 사항으로 검사할 A권과 B권의 파일 경로를 순서대로 붙인다. 외부 요청과 실제 저장은 차단한다.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {chromium,webkit} = require('playwright');
const root = path.resolve(__dirname,'../../public');
const fixed = ['(주의를) 딴 데로 돌리다', '(법률 등을) 폐지하다', '다른 보기 (속어)'];
const fixture = [
  ['첫 뜻 (옛 표현)'], ['(매우 모욕적인 말) 둘째 뜻'], ['셋째 뜻 (옛말, 모욕적인 말)', '다른 뜻 (명칭 주의)'],
].map((ms,i)=>({id:i+1, w:'sample'+i, p:'샘플', lec:1, wr:fixed,
  senses:ms.map((m,j)=>({sid:'s'+(j+1),pos:'n.',m:[m]}))}));
const tasks = fixture.map((word,i)=>({word,wrong:i===1,real:false}));
const paths = process.argv.slice(2);
if(paths.length){
  assert.equal(paths.length,2);
  const cards = paths.flatMap(file=>JSON.parse(fs.readFileSync(file,'utf8')));
  for(const id of [1201036,2601035,30422,14001161,14201059,14501094,31747,14001160,14201063,14201071]){
    const word=cards.find(w=>w.id===id);
    assert(word);
    tasks.push({word,real:true,wrong:false});
  }
}
async function verify(type,exe){
  const browser=await type.launch({headless:true,executablePath:exe||undefined});
  try {
    const page=await browser.newPage({viewport:{width:820,height:1180},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url()), name=u.pathname.slice(1);
      if(u.origin==='https://local.invalid' && ['voca.html','voca-choice-index.js','voice/word.js'].includes(name))
        return route.fulfill({path:path.join(root,name)});
      return route.abort();
    });
    await page.goto('https://local.invalid/voca.html');
    for(const {word,wrong,real} of tasks){
      const before=JSON.stringify(word);
      const truth=await page.evaluate(w=>{
        store.save=()=>{};
        ROOT.auto=false;
        BOOK={id:'vocabible'}; S=newLayerState(); LAYER='bh'; HW=null;
        Q=[w]; qi=0; setBookData(Q);
        W(w.id).wp=[w.wr[2]];
        show('mc'); renderMc();
        return mcList;
      },word);
      const buttons=page.locator('#mcOps .mcop');
      assert.equal(await buttons.count(),truth.length);
      assert.equal(truth.filter(c=>!c.ok).length,3);
      const first=await buttons.evaluateAll(bs=>bs.map(b=>b.firstChild.nodeValue));
      assert(first.every(Boolean));
      assert.equal(new Set(first).size,first.length);
      if(word.id===14501094) assert(first.includes('집시'));
      if([2601035,31747,14001160,14001161,14201059,14201063,14201071].includes(word.id))
        assert(!first.some(t=>t.includes('(')));
      assert(truth.some((o,j)=>o.ok && o.text!==first[j]));
      assert(!first.some(t=>/옛말|옛 표현|모욕적인|비하하는|명칭 주의|지금은 쓰지|낮잡는 말|속어/.test(t)));
      if(!real){
        assert(first.includes(fixed[0]) && first.includes(fixed[1]) && first.includes('다른 보기'));
        assert.equal(await page.locator('#mcOps .mark.prev').count(),1);
      }
      if(wrong) await buttons.nth(truth.findIndex(o=>!o.ok && o.text===fixed[0])).tap();
      else {
        for(const [j,c] of truth.entries()) if(c.ok) await buttons.nth(j).tap();
        if(truth.filter(c=>c.ok).length===2) await page.locator('#mcGo').tap();
      }
      assert.equal(await page.locator('#mcFbHead').innerText(),wrong?'오답':'정답!');
      assert.deepEqual(await buttons.evaluateAll(bs=>bs.map(b=>b.firstChild.nodeValue)),truth.map(o=>o.text));
      if(!real) assert.equal(await page.locator('#mcOps .mark.prev').count(),1);
      const info=await page.locator('#mcFbSenses').innerText();
      for(const s of word.senses) assert(info.includes(s.m[0]));
      assert.equal(await page.evaluate(()=>JSON.stringify(Q[0])),before);
    }
    assert.deepEqual(errors,[]);
    console.log(type.name(),tasks.length,'PASS');
  } finally {await browser.close();}
}
(async()=>{await verify(chromium,process.env.CHROME);await verify(webkit,process.env.WEBKIT)})()
  .catch(e=>{console.error(e);process.exitCode=1;});
