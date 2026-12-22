// 인증과 태블릿 복원보다 먼저 설치 신호만 받아 둔다.
let state = {event:null, installed:false, busy:false};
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

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    publish({event, installed:false, busy:false});
  });
  window.addEventListener("appinstalled", () => {
    publish({event:null, installed:true, busy:false});
  });
}

// 취소해도 같은 신호를 다시 쓸 수 없다. 브라우저에서 막히면 메뉴 안내로 이어진다.
export async function requestInstall() {
  const {event} = state;
  if (!event || state.busy) return;
  publish({event:null, busy:true, installed:false});
  try {
    await event.prompt();
    await event.userChoice;
  } finally {
    if (state.busy) publish({...state, busy:false});
  }
}
