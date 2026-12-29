// node tests/browser/voca-written271.cjs [A권.json B권.json [ns_g2_no.json [ns_m1_da.json]]] — 외부 요청과 저장을 막은 태블릿 모의 화면.
const {chromium,webkit}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'../../public');
const card=(w,...ms)=>({id:1,w,lec:1,st:-1,p:'',senses:ms.map((m,i)=>({sid:'k'+(i+1),m:[m]}))});
const cases=[
  [card('bond','접착제; (pl.) 속박'),'속박','k1'],
  [card('voluntary','강제 당하지 않은 → 자발적인'),'자발적인','k1'],
  [card('keep','(약속 등을)지키다. 고수하다'),'지키다','k1'],
  [card('help','청각·언어 장애인'),'청각',null],
  [card('case','(규칙, 법률 등을) 없애다, 폐지하다'),'법률',null],
  [card('size','큰, 거대한','자란'),'거대한','used','k1'],
  [card('sample','진전하다, 발전하다','발전'),'진전하다','k1','k2'],
  [card('empty second','거의 다 왔어','.'),'거의 다 왔어','k1','k1'],
  [card('one left','처음','두번째'),'두번째','k2','k1'],
];
const args=process.argv.slice(2);
if(args.length){
  assert([2,3,4].includes(args.length));
  const dict=new Map(args.slice(0,2).flatMap(f=>JSON.parse(fs.readFileSync(f,'utf8'))).map(w=>[w.id,w]));
  for(const [id,...tail] of [
    [2701039,'미친','k1'],[2701039,'제정신이 아닌 미친','k1'],[601012,'축복','k1'],
    [2301024,'옳은','k1'],[2301024,'정확한','k2'],[2301024,'정확한','used','k2'],
    [3801036,'눈에는 눈',null],[10901016,'첫째로는 이고',null],[11001035,'이것은 그렇다 치고',null],
    [14501094,'집시','k2'],[14201039,'간질','k1'],[14901129,'자극적인','k1'],
    [9201053,'단백질','k1'],[9201053,'5대 영양소',null],[12101006,'잘했어!','k1'],[12101006,'애썼어','k1'],
    [14401090,'산산조각이 나다','k2','k1'],[14401090,'산산조각 나다','used','k2'],
    // 274: k2에는 별도로 고를 낱말이 없다. 사용 이력과 관계없이 낱말과 설명을 k1로만 받는다.
    [4001019,'수벌','k1','k1'],[4001019,'게으름뱅이','k1','k1'],[4001019,'수벌처럼 빈둥거리는 사람','k1','k1'],
    [4001019,'무인비행기','k1','k2'],[4001019,'수벌','k1'],
    [11101016,'출세하다','k1'],[11101016,'출세하다','k1','k1'],[11101016,'진보','k1','k2'],
    [14001260,'부주의한','k1'],[14001260,'부주의한','k1','k1'],[14001260,'부주의','k1','k2'],
    [101012,'폐지','k1'],[101012,'폐지','used','k1'],[101012,'제거','k3','k1'],
    [14201030,'멍한 상태','k2','k1'],[14201030,'멍한 상태','used','k2'],
    [413,'유순한','s1'],[413,'다루기 쉬운','s1'],[2301003,'동요','k1'],[2301003,'흥망','k1'],
    [9001057,'응하는','k1'],[9001057,'따라서','k1'],[14401026,'군중','k1'],[14401026,'사교적인 모임','k1'],
    [14401026,'집회','k1'],[14401090,'be rent asunder',null],
    [15601043,'약 1,609 m','k1'],[15601043,'1.6km','k1'],[15601043,'16km',null],[15601043,'609m',null],
    [14701005,'전문직','k1'],[14701005,'변호사',null],[3801036,'당한 대로 갚다','k1'],
    [15601039,'30.48cm','k1'],[15601039,'3048cm',null],[15601039,'304.8cm',null],
    [15601040,'0914m',null],[15601040,'0.914m','k1'],[15601044,'약047리터',null],[15601044,'약0.47리터','k1'],
    [15601045,'약0.95리터','k1'],[15601045,'약095리터',null]
  ]){
    assert(dict.has(id));cases.push([dict.get(id),...tail]);
  }
  if(args[2]){
    const w=JSON.parse(fs.readFileSync(args[2],'utf8')).find(w=>w.id===4002);
    assert.equal(w.w,'not A; instead, B');
    cases.push([w,'A가 아니라 B',1],[w,'B',null]);
  }
  if(args[3]){
    const w=JSON.parse(fs.readFileSync(args[3],'utf8')).find(w=>w.id===6046);
    assert.equal(w.w,"We're almost there.");
    cases.push([w,'거의 다 왔어',1,1],[w,'.',null,1]);
  }
}
async function run(type,executablePath){
  const browser=await type.launch({headless:true,executablePath:executablePath||undefined});
  try{
    const page=await browser.newPage({viewport:{width:820,height:1180},hasTouch:true,isMobile:true,serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url()),file=u.pathname.slice(1);
      if(u.origin==='https://local.invalid'&&['voca.html','voca-choice-index.js','voice/word.js'].includes(file))
        return route.fulfill({path:path.join(dir,file)});
      return route.abort();
    });
    await page.goto('https://local.invalid/voca.html');
    for(const [word,input,expect,used] of cases){
      await page.evaluate(([w,prev])=>{
        store.save=()=>{}; ROOT.auto=false; HW=null; S=newLayerState(); S.round=prev?3:([4001019,11101016,14001260].includes(w.id)?1:2);
        LAYER='bh'; BOOK={id:w.id===6046?'ns_m1_da':w.id===4002?'ns_g2_no':w.id>9000000?'vocabible_b':'vocabible'}; Q=[w]; qi=0;setBookData(Q);
        if(prev) W(w.id).u[prev]=1;
        show('study');renderCard();
      },[word,used]);
      const merged=[4001019,11101016,14001260].includes(word.id);
      const single=merged||word.w==='empty second'||word.id===6046;
      if(single)assert.equal(await page.locator('#senseInfo').innerText(),'뜻 1/1');
      await page.locator('#ans').fill(input);
      await page.locator('#btnGo').tap();
      const title=await page.locator('#fbHead').innerText();
      if(word.w==='empty second'||word.id===6046)assert.equal(await page.locator('#fbSenses .sense').count(),1);
      if(merged){
        // 짝꿍·파생어를 모은 .sense.extra는 뜻 칸과 별도다.
        assert.equal(await page.locator('#fbSenses .sense .m').count(),1);
        assert.equal(await page.locator('#fbSenses .sense.hit .m').innerText(),word.senses[0].m.join(', '));
      }
      assert.equal(title,!expect?'오답':expect==='used'?'1회독에서 이미 쓴 뜻이에요':'정답!',word.w+' '+input);
      const record=await page.evaluate(()=>W(Q[0].id).u);
      const expected=used?{[used]:1}:{};
      if(expect && expect!=='used')expected[expect]=used?3:(merged?1:2);
      assert.deepEqual(record,expected);
      assert.equal(await page.evaluate(()=>JSON.stringify(Q[0])),JSON.stringify(word));
    }
    assert.deepEqual(errors,[]);
    console.log(type.name(),cases.length,'PASS');
  } finally { await browser.close(); }
}
(async()=>{await run(chromium,process.env.CHROME);await run(webkit,process.env.WEBKIT)})()
 .catch(e=>{console.error(e);process.exitCode=1;});
