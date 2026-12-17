// 기기 음성의 지연·오류만 흉내 낸다. 예비 발음은 실제로 합성한다.
const {server,open}=require("./voice-harness/server.cjs");
const assert=require("node:assert/strict");
(async()=>{
  const s=await server();
  let ctx;
  try {
    ctx=await open("Pixel 7");
    const {page:p,tap,card}=ctx;
    const f=await card();
    const play=()=>tap("#flWord",f);
    const count=()=>f.evaluate(()=>played.length);
    await f.evaluate(()=>{
      window.scenario="late";
      window.calls=[];
      window.events=[];
      window.SpeechSynthesisUtterance=class { constructor(text){this.text=text;} };
      Object.defineProperty(window,"speechSynthesis",{value:{
        paused:true,
        resume(){events.push("resume");this.paused=false;},
        getVoices(){
          if (scenario==="late") return [];
          if (scenario==="throwList") throw Error("test");
          return [{lang:"en-US",localService:false},{lang:"ko-KR",localService:true},
                  {lang:"en-GB",localService:true},{lang:"en_US",localService:true}];
        },
        cancel(){events.push("cancel");},
        speak(u){
          calls.push(u);
          events.push(u.text);
          if (scenario==="throw") throw Error("test");
          if (scenario==="deny") u.onerror({error:"not-allowed"});
          if (scenario==="ok") u.onstart();
        }
      }});
    });
    // 첫 실행 도중 음성 파일 도착 전에 다음 카드로 넘긴다.
    let release;
    const pending=new Promise(resolve=>{release=resolve;});
    await p.route("**/voice/en-US_ta.bin",async r=>{await pending;await r.continue();});
    await play();
    await tap("#flNext",f);
    await play();
    release();
    await f.waitForFunction(()=>played.length===1);
    assert.equal(await f.evaluate(()=>played[0].length),16384); // banana만
    await f.evaluate(()=>window.scenario="ok");
    await play();
    assert.deepEqual(await f.evaluate(()=>[calls[0].lang,calls[0].voice.localService,events[0]]),["en-US",true,"resume"]);
    // 누르면 같은 동작 안에서 바로 발음. 오래된 콜백은 나중에 도착해도 무시한다.
    await f.evaluate(()=>{
      const old=calls[0].onerror;
      for(let i=0;i<4;i++) document.querySelector("#flWord").click();
      old({error:"interrupted"});
    });
    assert.deepEqual(await f.evaluate(()=>[calls.length,events.filter(x=>x==="cancel").length,played.length]),[5,4,1]);
    await tap("#flPrev",f);
    assert.equal(await f.evaluate(()=>events.at(-1)),"cancel");
    for (const scenario of ["throwList","deny","throw","noStart"]) {
      await f.evaluate(v=>window.scenario=v,scenario);
      const n=await count();
      await play();
      await f.waitForFunction(n=>played.length===n+1,n);
    }
    // 시작 신호가 없는 동안 화면을 닫으면 뒤늦게 예비 발음이 나오지 않는다.
    const n=await count();
    await play(); await tap("#flQuit",f);
    await p.waitForTimeout(1600);
    assert.equal(await count(),n);
    await tap(".lecrow",f);await tap("#pickCard",f);
    await f.evaluate(()=>{
      window.scenario="deny";
      window.resumeAudio=AudioContext.prototype.resume;
      AudioContext.prototype.resume=()=>Promise.reject(Error("blocked"));
    });
    await play();
    await f.waitForFunction(()=>document.querySelector("#toast").textContent.includes("다시 누르고"));
    await f.evaluate(()=>AudioContext.prototype.resume=window.resumeAudio);
    await play();
    await f.waitForFunction(n=>played.length===n+1,n);
    await f.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    await play();
    await f.waitForFunction(n=>played.length===n+2,n);
    assert.deepEqual(ctx.errors,[]);
    console.log("PASS delayed, cancel, rapid, local voice, resume, list error, denied, throw, silent, navigate, blocked, retry, return");
  } finally {await ctx?.browser.close();await s.close();}
})();
