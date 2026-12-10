export function pollDelay(kind,idleMs) {
  if(kind==="menu" || idleMs>600000)return 60000;
  if(kind==="roster")return 30000;
  return idleMs<=120000 ? 5000 : 15000;
}

// 같은 방 안의 목록과 열린 대화는 마지막 터치·입력·송수신 시각을 공유한다.
let lastActivity=0;
const listeners=new Set();
export function markChatActivity() {
  lastActivity=Date.now();
  for(const changed of listeners)changed();
}

export function startChatPoll(kind,load) {
  let stopped=false,busy=false,requested=false,timer,lastCheck=0;
  const adaptive=kind!=="menu";
  function schedule() {
    clearTimeout(timer);
    if(stopped || busy || document.hidden)return;
    const now=Date.now();
    const due=lastCheck+pollDelay(kind,now-lastActivity);
    if(now>=due){timer=setTimeout(run,0);return;}
    // 도중에 2분·10분 경계를 지났으면 새 간격으로 다시 계산한다.
    timer=setTimeout(schedule,due-now);
  }
  async function run() {
    clearTimeout(timer);
    if(stopped || document.hidden)return;
    if(busy){requested=true;return;}
    busy=true;
    try {await load();}
    finally {
      busy=false;lastCheck=Date.now();
      if(requested){requested=false;if(!stopped && !document.hidden){void run();return;}}
      schedule();
    }
  }
  function visible(){
    clearTimeout(timer);requested=false;
    if(!document.hidden)void run();
  }
  if(adaptive) {
    if(!listeners.size){
      lastActivity=Date.now();
      for(const event of ["pointerdown","keydown","input"])document.addEventListener(event,markChatActivity,true);
    }
    listeners.add(schedule);
  }
  document.addEventListener("visibilitychange",visible);
  visible();
  return {refresh:run,stop(){
    if(stopped)return;
    stopped=true;clearTimeout(timer);document.removeEventListener("visibilitychange",visible);
    if(adaptive && listeners.delete(schedule) && !listeners.size){
      for(const event of ["pointerdown","keydown","input"])document.removeEventListener(event,markChatActivity,true);
    }
  }};
}
