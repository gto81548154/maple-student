import { WORKER_ORIGIN } from "./config.jsx";

// 평소의 링크 복원·번들 백업 코드가 실행되기 전에 한 창의 수명을 정한다.
const MARK = "maple:shared-window";
const entry = new URL(location.href);
let shared = entry.searchParams.has("tablet");
// 계정관리에서 연 창은 이 탭에서만 읽고 폰에 저장한 선생님을 바꾸지 않는다.
export let staffWindow = null;
export function staffPath(params) {
  if(active?.preview) { active.preview.close(); return "about:blank"; }
  return location.pathname+"?staffTab=1#"+params.toString();
}
const SESSION = "maple:tablet-session";
let active = null, generation = "", stopped = false;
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
export const tabletConnected = () => !!active && !stopped && generation === readMark();
const readSession = () => {
  try {
    const saved = JSON.parse(storage?.getItem(SESSION));
    if (!saved?.generation || saved.generation !== readMark() || !/^(tab|staff)_[a-f0-9]{64}$/.test(saved.session)) return null;
    return {session:saved.session, staff:saved.session.startsWith("staff_")};
  } catch { return null; }
};
export const studentParams = () => shared
  ? new URLSearchParams(active?.staff ? (active.preview ? {id:active.preview.id} : {}) : active ? {id:active.id, t:active.session} : {})
  : new URLSearchParams(location.search);

export async function tabletPost(action, body) {
  if (!WORKER_ORIGIN) throw new Error("offline");
  const ctrl = new AbortController();
  const limit = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(WORKER_ORIGIN + "/tablet/" + action, {
      method:"POST", headers:{"Content-Type":"application/json"}, credentials:"omit",
      referrerPolicy:"no-referrer", redirect:"error", cache:"no-store", signal:ctrl.signal,
      keepalive:["end","cancel","staff-end","staff-cancel"].includes(action), body:JSON.stringify(body)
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
    if (stopped && !["/tablet/end","/tablet/staff-end"].includes(url.pathname)) throw new Error("연결이 끝났어요.");
    const param = active?.staff && url.searchParams.has("tid") ? "tk" : "t";
    const moving = active && url.searchParams.get(param) === active.session;
    const headers = new Headers(init.headers || resource.headers);
    if (moving) {
      url.searchParams.delete(param);
      headers.set("X-Mapl-Tablet",active.session);
    }
    const r = await send(moving ? url.href : resource, {...init, headers, cache:"no-store",
      referrerPolicy:"no-referrer", credentials:"omit", redirect:"error"});
    if (moving && active?.staff && ["/teacher/home","/teacher/students"].includes(url.pathname) && r.status===403) {
      endTablet(); throw new Error("교직원 연결 종료");
    }
    if (moving && url.pathname === "/student-bundle" && [401,403,404].includes(r.status)) {
      // 열람할 학생 자료가 없어도 선생님 본인의 태블릿 연결은 유지한다.
      if (active?.preview) active.preview.close(); else endTablet();
    }
    return r;
  };
}

function revoke(data) {
  if (data?.session) tabletPost(data.staff?"staff-end":"end", {session:data.session}).catch(() => {});
}
// 다른 창에서 새 학생이 연결된 경우 그 연결은 절대 지우지 않는다.
function clearSaved() {
  if (generation && readMark() === generation) {
    storage.removeItem(SESSION);
    storage.setItem(MARK,crypto.randomUUID());
  }
}
export function endTablet() {
  if (stopped) return;
  if(active?.preview) return active.preview.end();
  stopped = true;
  document.documentElement.style.visibility = "hidden";
  const old = active;
  active = null;
  local.clear(); tab.clear();
  delete window.mapleTabletVoca;
  staffWindow=null;
  delete window.mapleStaffPreview;
  try { clearSaved(); } finally {
    revoke(old);
    location.replace(location.pathname + "?tablet=ended");
  }
}

// [241차수] 학생이 「사용 종료」를 누르면 아직 안 보낸 마더텅 답만 먼저 보낸다. 화면은 바로 가리고 길어도 3초면 끝낸다.
const leaving = new Set();
export function beforeTabletEnd(fn) { leaving.add(fn); return () => { leaving.delete(fn); }; }
export async function finishTablet() {
  if (leaving.size && !stopped) {
    document.documentElement.style.visibility = "hidden";
    await Promise.race([
      Promise.all([...leaving].map(async fn => fn())).catch(() => {}),
      new Promise(done => setTimeout(done, 3000))
    ]);
  }
  endTablet();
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

// 학생과 교직원은 같은 기기에서 한 연결만 유지한다. 교직원 계정 번호는
// 복원할 때 서버가 확인한 값만 쓰고, 브라우저에는 취소할 수 있는 연결 키만 남긴다.
function activateTablet(data, session, staff) {
  if (staff) {
    staffWindow={tid:String(data.tid),tk:session};
    active={staff:true,session,tid:staffWindow.tid};
  } else active={id:String(data.id),session};
}

// 공용 태블릿에서 학생 열람은 같은 출처의 자식 창 안에서만 허용한다.
export function openStaffPreview(studentId) {
  if(!active?.staff || !staffWindow || stopped || window!==window.top || window.mapleStaffPreview) return;
  const box=document.createElement("dialog"),frame=document.createElement("iframe");
  frame.title="학생 화면 보기 전용";
  box.style.cssText="padding:0;border:0;margin:0;width:100%;max-width:100%;height:100%;max-height:100%";
  frame.style.cssText="border:0;display:block;width:100%;height:100%";
  const close=()=>{delete window.mapleStaffPreview; box.remove();};
  box.addEventListener("close",close,{once:true});
  window.mapleStaffPreview=win=>{
    if(!active || stopped || win!==frame.contentWindow || win.location.origin!==location.origin ||
        win.location.pathname!==location.pathname || win.location.search!=="?tablet=staff-view") throw new Error("closed");
    return {id:String(studentId),auth:{...staffWindow},close,end:endTablet};
  };
  frame.src=location.pathname+"?tablet=staff-view";
  box.appendChild(frame); document.body.appendChild(box); box.showModal();
}
function staffPreview() {
  try {
    const view=window.parent.mapleStaffPreview(window);
    staffWindow=view.auth;
    generation=readMark();
    active={staff:true,preview:view,session:staffWindow.tk};
    isolate(window);
    return "";
  } catch {return "closed";}
}

export async function prepareWindow() {
  const mode=entry.searchParams.get("tablet")||"";
  if (mode==="staff-view") return staffPreview();
  if (mode==="staff-closed") return "closed";
  const staffQR=mode.startsWith("staff-");
  const saved = readSession();
  // 기기를 다시 켜고 기본 주소로 들어와도 같은 브라우저에 연결된 기기만 복원한다.
  const route = /^#[a-zA-Z]{1,32}(?:\?[^#]*)?$/.test(entry.hash) ? entry.hash : "";
  const resume = !!saved && (!entry.hash || !!route) && (!entry.search ||
    (entry.searchParams.size === 1 && entry.searchParams.get("tablet") === "resume"));
  const staff = resume ? saved.staff : staffQR;
  if (staff && window!==window.top) return "closed";
  if (resume) shared = true;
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
  if (!clean && !resume) return ticket && ticket.length === 64 ? "expired" : "closed";
  try {
    generation = readMark();
    if (!storage) return "offline";
    isolate(window);
    window.addEventListener("storage", e => {
      e.stopImmediatePropagation();
      if (((e.key === MARK || !e.key) && readMark() !== generation) ||
          (e.key === SESSION && active && readSession()?.session !== active.session)) endTablet();
    },true);
    const validate = () => {
      if (stopped || readMark() !== generation) return endTablet();
      if (!active || document.hidden) return;
      document.documentElement.style.visibility = "";
      // 재개 중 통신이 잠시 끊겨도 진행 중인 필기를 버리지 않는다.
      const check=active.staff ? tabletPost("staff-check",{tid:active.tid,session:active.session})
        : tabletPost("resume",{session:active.session});
      check.catch(err => {
        if (err.message === "expired") endTablet();
      });
    };
    window.addEventListener("pagehide",()=>{ document.documentElement.style.visibility="hidden"; });
    window.addEventListener("pageshow",e=>{ if(e.persisted) validate(); });
    document.addEventListener("visibilitychange",()=>{ if(!document.hidden)validate(); });
    if (resume) {
      history.replaceState(null,"",location.pathname+"?tablet=resume"+route);
      const data=await tabletPost(staff?"staff-resume":"resume",{session:saved.session});
      if (!(staff?data.tid:data.id) || stopped || readMark() !== generation || readSession()?.session !== saved.session) return "closed";
      activateTablet(data,saved.session,staff);
      return "";
    }
    const data = await tabletPost(staff?"staff-exchange":"exchange",{ticket,remember:true});
    const valid = staff ? data.tid && /^staff_[a-f0-9]{64}$/.test(data.session)
      : data.id && /^tab_[a-f0-9]{64}$/.test(data.session);
    if (stopped || readMark() !== generation || !valid || data.remember !== true) {
      revoke({staff,session:data.session});
      return "closed";
    }
    // 검증 실패나 재사용만으로 개인 기기의 저장값이나 다른 창을 건드리지 않는다.
    const staffSaved = storage.getItem("mapl_master_mk") || storage.getItem("mapl_teacher_link_v1");
    const studentSaved = storage.getItem("mapl_student_link_v1") || storage.getItem("mapl_student_keys_v1");
    if ((staffSaved || studentSaved) &&
        !window.confirm((staffSaved ? "선생님" : "학생") + " 계정이 저장된 기기입니다. 공용 태블릿으로 전환하면 이 브라우저의 자동 로그인이 지워지고 이후에는 QR로만 접속할 수 있어요. 공용으로 바꿀까요?")) {
      revoke({staff,session:data.session});
      return "closed";
    }
    activateTablet(data,data.session,staff);
    const nextMark = crypto.randomUUID();
    storage.setItem(MARK,nextMark);
    generation = nextMark;
    if (generation !== readMark()) { revoke(active); active = null; return "closed"; }
    forgetCachedLogins(storage);
    // 이름·개인 링크·답안 대신 이 브라우저의 취소 가능한 태블릿 키만 보존한다.
    storage.setItem(SESSION,JSON.stringify({generation,session:active.session}));
    if (readSession()?.session !== active.session) throw new Error("offline");
    revoke(saved);
    history.replaceState(null,"",location.pathname+"?tablet=resume");
    return "";
  } catch (err) {
    if ((active && readSession()?.session===active.session) || (resume && err.message === "expired")) clearSaved();
    revoke(active); active=null;
    return err.message === "expired" ? (resume?"closed":"expired") : "offline";
  }
}
