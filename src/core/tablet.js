import { WORKER_ORIGIN } from "./config.jsx";

// 평소의 링크 복원·번들 백업 코드가 실행되기 전에 한 창의 수명을 정한다.
const MARK = "maple:shared-window";
const entry = new URL(location.href);
const shared = entry.searchParams.has("tablet");
// 계정관리에서 연 창은 이 탭에서만 읽고 폰에 저장한 선생님을 바꾸지 않는다.
export let staffWindow = null;
export const staffPath = params => location.pathname + "?staffTab=1#" + params.toString();
const IDLE = 10 * 60 * 1000;
const RENEW_WITHIN = 30 * 60 * 1000;
let renewing = false, retryAfter = 0;
let active = null, generation = "", stopped = false, expires = 0, idle = 0, timer;
// 공용 브라우저로 연결된 뒤에는 기기에 남았던 자동 로그인과 읽기용 사본만 비운다.
// 전송 대기 중인 답안·필기, 다른 앱의 저장값, 서버의 개인 링크는 지우지 않는다.
function forgetCachedLogins(storage) {
  const saved = new Set(["mapl_student_link_v1","mapl_student_keys_v1","mapl_teacher_link_v1",
    "mapl_master_mk","maple_points_peek_v1"]);
  for (const key of Object.keys(storage)) {
    if (saved.has(key) || key.startsWith("maple_student_bundle_")) storage.removeItem(key);
  }
}
let storage;
try { storage = window.localStorage; } catch {}
const readMark = () => { try { return storage?.getItem(MARK) || ""; } catch { return ""; } };
export const isTablet = () => shared;
// 읽기 전용. 시계가 다시 그려져도 사용 기록과 만료 시각은 연장하지 않는다.
export function tabletTimeLeft() {
  if (!shared || !active || stopped) return null;
  const now = Date.now();
  return { sessionMs: Math.max(0, expires - now), idleMs: Math.max(0, idle - now) };
}
export const studentParams = () => shared
  ? new URLSearchParams(active ? {id:active.id, t:active.session} : {})
  : new URLSearchParams(location.search);

export async function tabletPost(action, body) {
  if (!WORKER_ORIGIN) throw new Error("offline");
  const ctrl = new AbortController();
  const limit = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(WORKER_ORIGIN + "/tablet/" + action, {
      method:"POST", headers:{"Content-Type":"application/json"}, credentials:"omit",
      referrerPolicy:"no-referrer", redirect:"error", cache:"no-store", signal:ctrl.signal,
      keepalive:action === "end" || action === "cancel", body:JSON.stringify(body)
    });
    if (!r.ok) throw new Error(r.status === 403 ? "expired" : "offline");
    const data = await r.json();
    if (!data.success) throw new Error("offline");
    return data;
  } finally { clearTimeout(limit); }
}

function memoryStorage() {
  // Object.keys(localStorage)로 미전송 항목을 찾는 수업실도 같은 창 안에서 동작한다.
  const store = Object.create(null);
  Object.defineProperties(store, {
    length:{get:() => Object.keys(store).length},
    key:{value:i => Object.keys(store)[i] ?? null},
    getItem:{value:k => Object.prototype.propertyIsEnumerable.call(store,k) ? store[k] : null},
    setItem:{value:(k,v) => { store[k] = String(v); }},
    removeItem:{value:k => { delete store[k]; }},
    clear:{value:() => Object.keys(store).forEach(k => delete store[k])}
  });
  return store;
}
const local = memoryStorage(), tab = memoryStorage();
function isolate(win) {
  Object.defineProperties(win, {
    localStorage:{value:local}, sessionStorage:{value:tab}, indexedDB:{value:undefined}, caches:{value:undefined}
  });
  // 기존 수업 화면의 GET 요청에 있는 임시 키를 서버 전용 헤더로 옮긴다.
  const send = win.fetch.bind(win);
  win.fetch = async (resource, init = {}) => {
    const url = new URL(resource.url || resource, win.location.href);
    if (url.origin !== WORKER_ORIGIN) {
      if (active && url.href.includes(active.session)) throw new Error("다른 주소에는 보낼 수 없어요.");
      return send(resource, init);
    }
    if (stopped && url.pathname !== "/tablet/end") throw new Error("연결이 끝났어요.");
    const moving = active && url.searchParams.get("t") === active.session;
    const headers = new Headers(init.headers || resource.headers);
    if (moving) {
      url.searchParams.delete("t");
      headers.set("X-Mapl-Tablet",active.session);
    }
    const r = await send(moving ? url.href : resource, {...init, headers, cache:"no-store",
      referrerPolicy:"no-referrer", credentials:"omit", redirect:"error"});
    if (moving && url.pathname === "/student-bundle" && [401,403,404].includes(r.status)) endTablet();
    return r;
  };
  win.addEventListener("mapl:yt-tick", e => { if (e.detail?.deltaSec > 0) touch(); });
  win.addEventListener("timeupdate", e => {
    if (e.target instanceof win.HTMLMediaElement && !e.target.paused) touch();
  },true);
  for (const type of ["pointerdown","keydown","touchstart","wheel"]) {
    win.addEventListener(type, touch, {capture:true,passive:true});
  }
}

function revoke(data) {
  if (data?.session) tabletPost("end", {session:data.session}).catch(() => {});
}
function stop() {
  if (stopped) return;
  stopped = true;
  clearTimeout(timer);
  document.documentElement.style.visibility = "hidden";
  const old = active;
  active = null;
  local.clear(); tab.clear();
  delete window.mapleTabletVoca;
  revoke(old);
}
export function endTablet() {
  if (stopped) return;
  stop();
  location.replace(location.pathname + "?tablet=ended");
}
function check() {
  clearTimeout(timer);
  if (stopped || !active) return;
  const left = Math.min(idle, expires) - Date.now();
  if (left <= 0 || generation !== readMark()) return endTablet();
  timer = setTimeout(check, left);
}
// 화면의 시계나 자동 새로고침은 접속을 연장하지 않는다. 터치·키 입력·실제 강의 재생만 인정한다.
async function renewOnActivity(current, start) {
  if (renewing || start < retryAfter || expires - start > RENEW_WITHIN) return;
  renewing = true;
  retryAfter = start + 30000;
  try {
    const data = await tabletPost("renew", current);
    check();
    if (active !== current || stopped || document.hidden) return;
    if (Number.isFinite(data.ttl) && data.ttl > 0) {
      expires = start + data.ttl;
      check(); // 응답이 늦게 와도 마지막 입력 시각을 바꾸지 않는다.
    }
  } catch (e) {
    if (active === current && e.message === "expired") endTablet();
    // 일시적인 통신 장애면 유효한 연결은 유지하고 다음 학습 동작에서 재시도한다.
  } finally { renewing = false; }
}
function touch() {
  check();
  if (!active || document.hidden) return;
  const now = Date.now();
  idle = now + IDLE;
  check();
  if (active) void renewOnActivity(active, now);
}

// 단어장도 같은 메모리만 사용한다. iframe 주소에는 이름·학생 번호·임시 키를 싣지 않는다.
export function tabletVocaSrc(q) {
  window.mapleTabletVoca = win => {
    // 운영 사이트는 /voca.html을 /voca로 바꾼다. 두 단어장 주소만 허용한다.
    if (!active || win.parent !== window || win.location.origin !== location.origin ||
        !["/voca.html", "/voca"].includes(win.location.pathname) ||
        win.location.search !== "?tablet=1") throw new Error("closed");
    isolate(win);
    return q.toString();
  };
  return "/voca.html?tablet=1";
}

export async function prepareWindow() {
  if (!shared) {
    // 같은 브라우저의 이전 학생·직원 탭과 뒤로가기 복원을 잠근다.
    const mark = readMark();
    if (mark) {
      history.replaceState(null,"",location.pathname + "?tablet=closed");
      return "closed";
    }
    if (entry.searchParams.has("staffTab")) {
      const sp = new URLSearchParams(entry.hash.slice(1));
      entry.hash = "";
      history.replaceState(null,"",location.pathname + "?staffTab=1");
      if (entry.searchParams.size !== 1 || !sp.get("tid") || !sp.get("tk")) return "staffClosed";
      staffWindow = {tid:sp.get("tid"),tk:sp.get("tk")};
      if (sp.has("id")) history.replaceState(null,"",location.pathname + "?staffTab=1&id="+encodeURIComponent(sp.get("id")));
    }
    const retire = () => {
      if (readMark() !== mark) {
        document.documentElement.style.visibility = "hidden";
        try { isolate(window); } catch {}
        location.replace(location.pathname + "?tablet=ended");
      }
    };
    window.addEventListener("storage", e => { if (e.key === MARK) retire(); });
    window.addEventListener("pageshow", retire);
    document.addEventListener("visibilitychange", retire);
    return "";
  }
  const ticket = entry.hash.slice(1);
  const clean = entry.searchParams.size === 1 && /^[a-f0-9]{64}$/.test(ticket);
  entry.hash = "";
  history.replaceState(null,"",location.pathname + "?tablet=closed");
  if (!clean) return ticket && ticket.length === 64 ? "expired" : "closed";
  try {
    generation = readMark();
    if (!storage) return "offline";
    isolate(window);
    window.addEventListener("storage", e => {
      e.stopImmediatePropagation();
      if ((e.key === MARK || !e.key) && readMark() !== generation) endTablet();
    },true);
    window.addEventListener("pagehide",stop);
    window.addEventListener("pageshow", () => { if (stopped) location.replace(location.pathname+"?tablet=closed"); });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) endTablet();
      else check();
    });
    const start = Date.now();
    const data = await tabletPost("exchange",{ticket});
    if (stopped || document.hidden || readMark() !== generation || !data.id ||
        !/^tab_[a-f0-9]{64}$/.test(data.session) || !Number.isFinite(data.ttl) || data.ttl <= 0) {
      revoke(data);
      return "closed";
    }
    // 검증 실패나 재사용만으로 개인 기기의 저장값이나 다른 창을 건드리지 않는다.
    const staffSaved = storage.getItem("mapl_master_mk") || storage.getItem("mapl_teacher_link_v1");
    const studentSaved = storage.getItem("mapl_student_link_v1") || storage.getItem("mapl_student_keys_v1");
    if ((staffSaved || studentSaved) &&
        !window.confirm((staffSaved ? "선생님" : "학생") + " 계정이 저장된 기기입니다. 공용 태블릿으로 전환하면 이 브라우저의 자동 로그인이 지워지고 이후에는 QR로만 접속할 수 있어요. 공용으로 바꿀까요?")) {
      revoke(data);
      return "closed";
    }
    active = {id:String(data.id),session:data.session};
    generation = crypto.randomUUID();
    storage.setItem(MARK,generation);
    if (generation !== readMark()) { revoke(active); active = null; return "closed"; }
    forgetCachedLogins(storage);
    expires = start + data.ttl;
    idle = Date.now() + IDLE;
    check();
    return stopped ? "closed" : "";
  } catch (err) { revoke(active); active = null; return err.message === "expired" ? "expired" : "offline"; }
}
