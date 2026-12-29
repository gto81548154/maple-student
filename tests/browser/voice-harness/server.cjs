// node tests/browser/voice.browser.cjs — Playwright 설치 환경, 저장소 루트에서 실행
const { devices, chromium, webkit } = require("playwright");
const { randomUUID } = require("node:crypto");
const book = "wm_sn26";
const words = ["apple", "banana", "pencil", "orange"].map((w,i) => ({
  id:i+1, w, lec:1, senses:[{sid:"s"+i, m:[["사과","바나나","연필","오렌지"][i]]}]
}));

// 실제 pdf.js로 여는 가상 본문. 400×400 쪽의 왼쪽 위에 apple을 놓는다.
function pdf(dictionary=false) {
  const stream = dictionary
    ? "BT /F1 28 Tf 60 306 Td (difficile) Tj 0 -80 Td (spline) Tj ET\n"
    : "BT /F1 28 Tf 60 306 Td (apple) Tj ET\n";
  const objects = [
    "/Type/Catalog /Pages 2 0 R", "/Type/Pages /Kids[3 0 R] /Count 1",
    "/Type/Page /Parent 2 0 R /MediaBox[0 0 400 400] /Resources<</Font<</F1 4 0 R>>>> /Contents 5 0 R",
    "/Type/Font /Subtype/Type1 /BaseFont/Helvetica", "/Length "+stream.length+">>\nstream\n"+stream+"endstream"
  ];
  let body="%PDF-1.4\n", index="xref\n0 6\n0000000000 65535 f \n";
  objects.forEach((o,i)=>{
    index+=String(body.length).padStart(10,"0")+" 00000 n \n";
    body+=(i+1)+" 0 obj\n<<"+o+(i===4?"":">>")+"\nendobj\n";
  });
  return Buffer.from(body+index+"trailer\n<</Size 6 /Root 1 0 R>>\nstartxref\n"+body.length+"\n%%EOF\n");
}

async function server() {
  process.env.VITE_STUDENT_SYNC_API_URL = "http://127.0.0.1:5197/student-bundle";
  const {createServer} = await import("vite");
  const s = await createServer({server:{host:"127.0.0.1",port:5197,strictPort:true,hmr:false},logLevel:"error"});
  await s.listen();
  return s;
}
async function open(profile, options={}) {
  const browserType = /iP/.test(profile) ? webkit : chromium;
  const browser = await browserType.launch({
    ...(browserType === chromium && process.env.CHROME ? {channel:"chrome"} : {}),
    ...(options.audio && browserType === chromium ? {ignoreDefaultArgs:["--mute-audio"]}: {})
  });
  const page = await browser.newPage({ ...devices[profile], serviceWorkers:"block" });
  page.setDefaultTimeout(7000);
  const passes=[], errors=[], outside=[];
  const host = "http://127.0.0.1:5197";
  page.on("pageerror",e=>{errors.push(e.name);console.error(e.name, e.message.split("http")[0].slice(0,110));});
  await page.route("**/*", async r => {
    const {origin,pathname:path} = new URL(r.request().url());
    if (origin!==host) { outside.push("blocked"); return r.abort(); }
    if (path==="/voca.html" && options.original) return r.fulfill({contentType:"text/html",body:options.original});
    const json = data => r.fulfill({json:data});
    if (path==="/voca/books-meta") return json({books:[{id:book,n:4,v:"1"}],ready:[book]});
    if (path==="/voca/books/"+book+".json") return json(words);
    if (path==="/voca/hw-clear") {passes.push(r.request().postDataJSON());return json({success:true});}
    if (path.startsWith("/voca/")) return json({});
    if (path.startsWith("/api/notebooks/")) {
      if (path.endsWith("/pdf")) return r.fulfill({body:pdf(options.dictionary),contentType:"application/pdf"});
      return json({student:"demo",material:"sample",events:[],version:"1",revision:0,
        words:[{surface:"pencil",base:"pencil",meaning:"연필",title:"낱말",page:1}]});
    }
    return r.continue();
  });
  await page.addInitScript(forceFallback => {
    // 영어 음성이 설치된 PC에서도 같은 내장 음성 경로를 시험한다. 실출력 측정은 기기 설정 그대로 둔다.
    if (forceFallback) Object.defineProperty(window,"speechSynthesis",{configurable:true,value:undefined});
    localStorage.setItem("maplevoca_shuffle","0");
    // Windows용 Playwright WebKit은 오디오 장치 API가 없다. 합성은 실제로 하고 출력만 검사한다.
    if (!window.AudioContext && !window.webkitAudioContext) {
      window.AudioBufferSourceNode=class extends EventTarget {
        connect() {} disconnect() {} start() {} stop() {}
      };
      window.AudioContext=class {
        state="running";
        resume() { this.state="running"; return Promise.resolve(); }
        suspend() { this.state="suspended"; return Promise.resolve(); }
        createBuffer(_,n) {const pcm=new Float32Array(n);return {getChannelData:()=>pcm};}
        createBufferSource() {return new AudioBufferSourceNode();}
      };
      window.mockOutput=true;
    }
    const proto=window.AudioBufferSourceNode?.prototype;
    window.played=[];
    if (!proto || proto.probeInstalled) return;
    proto.probeInstalled=true;
    const start=proto.start;
    proto.start=function(...args){
      const pcm = this.buffer.getChannelData(0);
      const data={length:pcm.length,peak:pcm.reduce((p,x)=>Math.max(p, Math.abs(x)),0),finished:false};
      this.addEventListener("ended",()=>{data.finished=true;});
      const result=start.apply(this,args);
      window.played.push(data);
      return result;
    };
  }, !options.audio);
  await page.goto(host+"/tests/browser/voice-harness/"+(options.homework?"?t="+randomUUID():""));
  const tap=async (selector,scope=page)=>scope.locator(selector).first().tap();
  const frame=async ()=>{
    const handle=await page.waitForSelector("iframe");
    return handle.contentFrame();
  };
  async function card() {
    await tap("#voca");
    const f=await frame();
    await tap(".book:not(.soon)",f);
    await tap(".lecrow",f);
    await tap("#pickCard",f);
    await f.waitForSelector("#flWord");
    return f;
  }
  async function readPdf() {
    await tap("#pdf");
    await page.waitForSelector('.nb-paper[aria-busy="false"]');
    // 처음부터 단어 뜻이 켜져 있다. 한 번 더 누르면 화면 이동으로 바뀐다.
    await page.waitForSelector('.nb-tools button[aria-label="단어 뜻"][aria-pressed=true]');
    const box=await page.locator(".nb-ink").boundingBox();
    await page.touchscreen.tap(box.x+box.width*.23,box.y+box.height*.21);
    await page.waitForSelector(".nb-word-panel");
  }
  return {page, browser, passes, errors, outside, tap, frame, card, readPdf};
}
module.exports={server,open};
