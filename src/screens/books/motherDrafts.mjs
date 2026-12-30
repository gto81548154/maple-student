import {markAnswer,restoreDraft,validGrade} from "./motherSubmission.mjs";

// 쓰던 답 한 장 = 회차 + 범위(1 듣기 포함, 18 독해만) + 숙제 번호(연습은 null).
// base는 서버와 마지막으로 맞춘 답, rev는 그때 서버가 준 번호, n은 쓰기 시작할 때까지 낸 횟수다.
const KEEP=30*86400000;
const digits=d=>d.answers.join("");
const marked=s=>/[1-5]/.test(s);
export const count=d=>d?d.answers.filter(Boolean).length:0;
const whole=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
const uuid=v=>typeof v==="string"&&v.length>0&&v.length<=64;
const row=(s,len)=>typeof s==="string"&&s.length===len&&/^[0-5]+$/.test(s);

export const isDirty=d=>!!d&&digits(d)!==(d.base||"0".repeat(d.answers.length));

// 기기에 적어 둔 것. 모양이 깨졌거나 30일이 지난 것은 없는 것으로 본다.
export function revive(value,len,now=Date.now()){
  const d=restoreDraft(value,len);
  if(d.answers!==value?.answers)return null;
  const base=row(value.base,len)&&marked(value.base)?value.base:"";
  if(!count(d)&&!base)return null;
  const t=whole(value.t,1)?value.t:now;
  if(now-t>KEEP)return null;
  return {...d,rev:whole(value.rev)?value.rev:0,base,n:whole(value.n)?value.n:null,t};
}

// 두 기기에서 따로 고친 답을 합친다. 이 기기에서 고친 번호만 이 기기 것을 쓰고 나머지는 서버 것을 쓴다.
export function merge(local,server){
  const len=local.answers.length,base=local.base||"0".repeat(len);
  const answers=Array.from(server.answers,(c,i)=>
    local.answers[i]!==Number(base[i])?local.answers[i]:Number(c));
  return {answers,seed:server.seed,rev:server.rev,base:server.answers,n:local.n,t:local.t};
}

// 다른 기기에서 이미 냈거나, 냈다는 답장을 못 받은 답안이다. 다시 살리지 않는다.
export const wasSent=(local,tries,last)=>tries>0&&(local.n===null?digits(local)===last:tries>local.n);

// 서버를 새로 읽었을 때 이 칸에 무엇을 둘지 정한다. tries = 이 칸에 낸 횟수, last = 마지막에 낸 답.
export function reconcile(local,server,tries,last,now=Date.now()){
  const sent=local&&wasSent(local,tries,last),mine=sent?null:local;
  // seed는 답안지 한 장마다 다르다. 낸 답안지와 같은 seed면 제출 뒤에 늦게 저장된 찌꺼기다.
  if(server&&((sent&&server.seed===local.seed)||(!server.answers.includes("0")&&server.answers===last)))server=null;
  if(!server){
    if(!mine)return null;
    // 서버에 있던 것이 없어졌으면 다른 기기에서 「답 모두 지우기」를 누른 것이다. 그 뒤 여기서 고친 번호만 남긴다.
    const left=mine.rev?merge(mine,{answers:"0".repeat(mine.answers.length),seed:mine.seed,rev:0}):mine;
    return count(left)?{...left,rev:0,base:"",n:tries}:null;
  }
  if(!mine||!isDirty(mine))return {answers:Array.from(server.answers,Number),seed:server.seed,rev:server.rev,
    base:server.answers,n:tries,t:mine?mine.t:now};
  if(mine.seed===server.seed&&mine.rev===server.rev&&mine.base===server.answers)return {...mine,n:tries};
  return {...merge(mine,server),n:tries};
}

function readDraft(v,len){
  return v&&row(v.answers,len)&&marked(v.answers)&&whole(v.rev,1)&&typeof v.seed==="string"&&/^[a-z0-9-]{20,64}$/i.test(v.seed)?
    {answers:v.answers,seed:v.seed,rev:v.rev}:null;
}
// 서버 답을 그대로 믿지 않는다. 깨진 줄은 그 줄만 뺀다.
export function readState(data,{rounds,count:total}){
  if(data?.success!==true||!Array.isArray(data.drafts)||!Array.isArray(data.attempts))return null;
  const place=v=>{
    const first=v?.first,home=v?.homeworkId??null;
    if(!whole(v?.round,1)||v.round>rounds||!(first===1||(first===18&&total===45))||!(home===null||uuid(home)))return null;
    return {round:v.round,first,homeworkId:home};
  };
  const drafts=[],attempts=[];
  for(const v of data.drafts){
    const slot=place(v),d=slot&&readDraft(v,total-slot.first+1);
    if(d)drafts.push({slot,...d});
  }
  for(const v of data.attempts){
    const slot=place(v),len=slot&&total-slot.first+1;
    if(!slot||!row(v.answers,len)||!Number.isFinite(Date.parse(v.at))||!validGrade(v,slot.first,len))continue;
    attempts.push({...slot,homeworkDay:/^\d{4}-\d\d-\d\d$/.test(v.homeworkDay)?v.homeworkDay:null,at:v.at,score:v.score,total:v.total,wrong:v.wrong,answers:Array.from(v.answers,Number)});
  }
  return {drafts,attempts};
}

const same=(a,b)=>a.round===b.round&&a.first===b.first&&(a.homeworkId??null)===(b.homeworkId??null);

export const TRIES=2;   // 한 회차 응시 횟수(원장 결정 12-24). 숙제는 그 숙제 안에서 센다.

// 화면과 따로 도는 저장소. memory = 앱이 켜져 있는 동안의 사본, storage = 개인 폰의 저장 자리(공용 태블릿은 null).
// post(주소, 보낼 것, 창을 닫는 중인지) → {status, data}. 없으면 서버에 묻지도 보내지도 않는다.
export function draftStore({studentId,book,memory,storage=null,old=null,post=null,now=Date.now}){
  const {code,rounds,count:total}=book.omr,bookId=String(book.bookId);
  const prefix=["mother-omr",String(studentId),book.bookId,code];
  const head=JSON.stringify(prefix).slice(0,-1)+",";
  const len=slot=>total-slot.first+1;
  const keyOf=slot=>JSON.stringify([...prefix,slot.round,slot.first,...(slot.homeworkId?[slot.homeworkId]:[])]);
  const slotOf=key=>{
    try{
      const [round,first,homeworkId=null]=JSON.parse(key).slice(prefix.length);
      return whole(round,1)&&round<=rounds&&(first===1||(first===18&&total===45))?{round,first,homeworkId}:null;
    }catch{return null;}
  };
  const box={phase:post?"wait":"off",checking:false,attempts:[],failed:false,why:"",kept:!!storage,version:0};
  const listeners=new Set(),running=new Map(),notes=new Map(),stamps=new Map();
  let loading=null,loadedAt=0,seq=0,finished=0;
  const changed=()=>{box.version++;listeners.forEach(fn=>fn());};

  function stored(key,slot){
    try{return storage&&revive(JSON.parse(storage.getItem(key)),len(slot),now());}catch{return null;}
  }
  function get(slot){
    const key=keyOf(slot),live=memory.get(key);
    if(!storage)return live||null;
    // 같은 폰의 다른 창에서 더 쓴 것이 있으면 그것을 쓴다.
    const saved=stored(key,slot);
    if(saved&&(!live||saved.t>live.t)){memory.set(key,saved);return saved;}
    return live||null;
  }
  function put(slot,d){
    const key=keyOf(slot);
    if(!d||(!count(d)&&!d.base)){
      memory.delete(key);
      try{storage?.removeItem(key);}catch{}
    }else{
      memory.set(key,d);
      try{if(storage){storage.setItem(key,JSON.stringify(d));box.kept=true;}}catch{box.kept=false;}
    }
  }
  // 240차수까지는 창을 닫으면 사라지는 자리에 적었다. 남아 있으면 옮긴다.
  try{
    if(storage&&old)for(const key of Object.keys(old))if(key.startsWith(head)){
      const slot=slotOf(key),d=slot&&revive(JSON.parse(old.getItem(key)),len(slot),now());
      if(d&&!get(slot))put(slot,d);
      if(!d||stored(key,slot))old.removeItem(key);
    }
  }catch{}
  function known(){
    const keys=new Set([...memory.keys()].filter(k=>k.startsWith(head)));
    try{if(storage)for(const k of Object.keys(storage))if(k.startsWith(head))keys.add(k);}catch{}
    return [...keys].map(slotOf).filter(Boolean);
  }
  const tries=slot=>box.attempts.filter(a=>same(a,slot));
  const fresh=slot=>({...restoreDraft(null,len(slot)),rev:0,base:"",n:box.phase==="ready"?tries(slot).length:null});

  const common=()=>({bookId,code});
  const wire=slot=>({...common(),round:slot.round,first:slot.first,homeworkId:slot.homeworkId??null});
  async function ask(path,body,leaving){
    const {status,data}=await post(path,body,leaving);
    // 서버에 새 기능이 아직 없거나 본인 확인이 안 되면 이번에는 더 묻지 않는다.
    if([403,404,405].includes(status)){box.phase="off";box.failed=status===403;}
    box.why=(status===403||status===409)&&typeof data?.error==="string"?data.error:"";
    return {status,data};
  }
  let again=false;
  async function push(slot,leaving){
    const key=keyOf(slot);
    for(let turn=0;turn<3;turn++){
      const d=get(slot);
      if(!isDirty(d)||box.phase==="off")return;
      const text=digits(d),blank=!marked(text);
      const {status,data}=await ask("/mother/draft",{...wire(slot),
        ...(blank?{op:"clear"}:{op:"save",answers:text,seed:d.seed,rev:d.rev})},leaving);
      stamps.set(key,++seq);
      const next=get(slot);
      if(!next||box.phase==="off")return;
      if(status===200&&data?.success===true&&(blank||whole(data.rev,1))){
        // 보내는 사이에 더 누른 것은 다음 저장 때 간다.
        put(slot,{...next,rev:blank?0:data.rev,base:blank?"":text});
        box.failed=false;
        return;
      }
      if(status!==409||!data||!("draft" in data))throw new Error("draft");
      // 다른 기기에서 먼저 고쳤다. 합쳐서 다시 보낸다.
      const server=readDraft(data.draft,len(slot));
      if(server){put(slot,merge(next,server));notes.set(key,"merged");changed();}
      // 다른 기기에서 지웠거나 냈다. 어느 쪽인지 서버 목록을 다시 읽어 정한다.
      else if(d.rev){again=true;return;}
      else break;
    }
    throw new Error("draft");
  }
  function save(slot,leaving=false){
    const key=keyOf(slot),before=running.get(key);
    if(!post||box.phase==="off"||(!before&&!isDirty(get(slot))))return before||Promise.resolve();
    const task=Promise.resolve(before?before.then(()=>push(slot,leaving)):push(slot,leaving))
      .catch(()=>{box.failed=true;})
      .finally(()=>{
        if(running.get(key)===task)running.delete(key);
        changed();
        if(again&&!running.size){again=false;return load(true);}
      });
    running.set(key,task);
    return task;
  }
  // 낸 답안의 찌꺼기를 서버에서 지운다. 다음 저장은 이것이 끝난 뒤에 보낸다(늦게 도착해 새 답을 지우지 않게).
  function drop(slot){
    const key=keyOf(slot);
    const task=Promise.resolve(running.get(key)).then(()=>ask("/mother/draft",{...wire(slot),op:"clear"})).catch(()=>{})
      .finally(()=>{if(running.get(key)===task)running.delete(key);});
    running.set(key,task);
  }
  const flush=leaving=>Promise.all(known().map(slot=>save(slot,leaving)));

  function load(force){
    if(!post||box.phase==="off")return Promise.resolve();
    if(loading)return loading;
    if(!force&&now()-loadedAt<30000)return Promise.resolve();
    const at=seq,done=finished;
    box.checking=true;changed();
    loading=(async()=>{
      try{
        const {status,data}=await ask("/mother/state",common());
        if(box.phase==="off")return;
        const state=status===200&&readState(data,book.omr);
        if(!state)throw new Error("state");
        // 읽는 사이에 답안을 냈으면 옛 목록이다. 버리고 한 번 더 읽는다.
        if(done!==finished)return;
        box.attempts=state.attempts;box.phase="ready";box.failed=false;loadedAt=now();
        const slots=known();
        for(const {slot} of state.drafts)if(!slots.some(s=>same(s,slot)))slots.push(slot);
        for(const slot of slots){
          const key=keyOf(slot);
          // 읽는 사이에 저장했거나 지금 저장하는 칸은 그 답장이 더 새것이다.
          if(running.has(key)||(stamps.get(key)||0)>at)continue;
          const local=get(slot),list=tries(slot),last=list.at(-1)?.answers.join("");
          const remote=state.drafts.find(d=>same(d.slot,slot))||null,next=reconcile(local,remote,list.length,last,now());
          if(remote&&!next)drop(slot);
          if(!next&&count(local))notes.set(key,wasSent(local,list.length,last)?"sent":"cleared");
          else if(count(next)&&digits(next)!==(local?digits(local):""))notes.set(key,"loaded");
          put(slot,next);
        }
      }catch{
        if(box.phase!=="off"){box.failed=true;if(box.phase!=="ready")box.phase="error";}
      }finally{loading=null;box.checking=false;changed();}
    })();
    return loading.then(()=>done!==finished?load(true):box.phase==="ready"?flush():undefined);
  }

  return {
    box,get,save,flush,load,tries,
    list:()=>known().map(slot=>({slot,count:count(get(slot))})).filter(x=>x.count),
    subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn);},
    version:()=>box.version,
    // 불러온 일을 한 번만 알려 준다.
    note:slot=>{const key=keyOf(slot),v=notes.get(key);notes.delete(key);return v;},
    mark(slot,i,value){
      const d=get(slot)||fresh(slot);
      put(slot,{...markAnswer(d,i,value),t:now()});
      changed();
    },
    clear(slot){
      const d=get(slot);
      if(!d)return Promise.resolve();
      put(slot,{...d,answers:d.answers.map(()=>0),t:now()});
      changed();
      return save(slot);
    },
    // 제출 직전에 보내던 것이 있으면 먼저 끝낸다. 늦게 도착한 저장이 낸 답안을 되살리지 않게 한다.
    settle:(slot,limit=4000)=>Promise.race([running.get(keyOf(slot))||Promise.resolve(),new Promise(r=>setTimeout(r,limit))]),
    // 듣기 포함으로 쓰던 답에서 18번부터를 독해만 답안지로 옮긴다. 새 답안지라 seed도 새로 만든다.
    toReading(slot){
      const d=get(slot),to={...slot,first:18};
      put(to,{...fresh(to),answers:d.answers.slice(17),t:now()});
      put(slot,{...d,answers:d.answers.map(()=>0),t:now()});
      changed();save(slot);save(to);
    },
    finish(slot,result,homeworkDay=null){
      const d=get(slot);
      if(!d)return;
      finished++;
      // 폰 시계가 늦어도 방금 낸 것이 맨 뒤에 오게 한다.
      const at=Math.max(now(),...box.attempts.map(a=>Date.parse(a.at)+1));
      box.attempts=[...box.attempts,{...slot,homeworkId:slot.homeworkId??null,homeworkDay,at:new Date(at).toISOString(),
        score:result.score,total:result.total,wrong:result.wrong,answers:d.answers}];
      put(slot,null);
      changed();   // 서버의 쓰던 답은 제출할 때 서버가 지운다.
    },
  };
}
