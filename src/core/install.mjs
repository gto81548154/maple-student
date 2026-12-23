// 인증·학생 정보와 분리한다. 브라우저에 남기는 값은 추가 여부 한 칸뿐이다.
const key = "maple:home-added:v1";
function readChoice() {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

let choice = readChoice();
let state = {event:null, installed:!!choice, busy:false};
const listeners = new Set();
const publish = next => {
  state = next;
  listeners.forEach(fn => fn());
};
export const subscribeInstall = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const getInstall = () => state;

export function setHomeAdded(added, manual = false) {
  choice = added ? (manual ? "manual" : "1") : null;
  try {
    if (added) window.localStorage.setItem(key, choice);
    else window.localStorage.removeItem(key);
  } catch { /* 저장을 차단한 브라우저에서도 현재 창은 동작한다. */ }
  publish({event:added ? null : state.event, installed:added, busy:false});
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    // 삭제 뒤 새로 설치할 수 있게 되면 이전 기록보다 최신 설치 신호가 우선이다.
    // 직접 만든 바로가기는 설치 가능 신호와 공존한다. 사용자가 다시 표시할 때까지 기다린다.
    if (choice === "1") setHomeAdded(false);
    publish({event, installed:!!choice, busy:false});
  });
  window.addEventListener("appinstalled", () => setHomeAdded(true));
  window.addEventListener("storage", e => {
    if (e.key !== key && e.key !== null) return;
    choice = readChoice();
    if (!!choice !== state.installed) publish({event:choice ? null : state.event, installed:!!choice, busy:false});
  });
}

// 설치 요청은 한 번만 쓴다. 취소한 경우와 실패한 경우를 구분한다.
export async function requestInstall() {
  const {event} = state;
  if (!event || state.busy || state.installed) return;
  const pending = {event:null, busy:true, installed:false};
  publish(pending);
  try {
    const result = await event.prompt();
    const answer = result?.outcome ? result : await event.userChoice;
    if (state !== pending) return;
    if (answer?.outcome === "accepted") setHomeAdded(true);
    else if (answer?.outcome !== "dismissed") throw new Error("설치 창을 열 수 없어요.");
  } finally {
    // 처리 도중 다른 창이 설치했거나 새 설치 신호를 받은 경우 덮어쓰지 않는다.
    if (state === pending) publish({...pending, busy:false});
  }
}
