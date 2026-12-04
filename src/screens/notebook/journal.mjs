import { WORKER_ORIGIN } from "../../core/config.jsx";

export function visibleInk(events, page) {
  const rows = events.filter(e => e.page === page);
  const undone = new Set(rows.filter(e => e.kind === "undo").map(e => e.target));
  const active = rows.filter(e => !undone.has(e.id));
  const removed = new Set(active.filter(e => e.kind === "remove").flatMap(e => e.targets));
  return active.filter(e => (e.kind === "pen" || e.kind === "mask") && !removed.has(e.id));
}

export function undoTarget(events, page, device) {
  const undone = new Set(events.filter(e => e.kind === "undo").map(e => e.target));
  return [...events].reverse().find(e => e.page === page && e.device === device &&
    ["pen", "remove", "mask"].includes(e.kind) && !undone.has(e.id));
}

export function lastPage(events) {
  return [...events].reverse().find(e => e.kind === "page")?.page || 1;
}

export async function request(auth, assignment, part, body, signal) {
  const headers = { "X-Notebook-Student": auth.student };
  if (auth.token) headers.Authorization = "Bearer " + auth.token;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(WORKER_ORIGIN + "/api/notebooks/" + encodeURIComponent(assignment) + "/" + part, {
    method: body ? "POST" : "GET", credentials: "same-origin", headers, signal,
    referrerPolicy: "no-referrer", cache: "no-store", redirect: "error",
    body: body && JSON.stringify(body),
  });
  if (!response.ok) {
    const err = new Error(response.status === 403 || response.status === 401
      ? "이 계정으로 열 수 없는 수업 자료예요." : response.status === 404
      ? "연결된 본문노트 파일을 찾을 수 없어요." : response.status === 409
      ? "교재 판이 바뀌었어요. 수업 목록에서 다시 열어 주세요." : "저장 서버에 연결하지 못했어요.");
    err.status = response.status;
    throw err;
  }
  return part.startsWith("pdf?") ? response.arrayBuffer() : response.json();
}

// Each operation owns a key. Two tabs can append or acknowledge independently.
export function openJournal(auth, assignment, meta, onChange, onDenied) {
  if (meta.student !== auth.student) throw new Error("학생 계정을 다시 확인해 주세요.");
  const prefix = "maple:ink:" + JSON.stringify([meta.student, meta.material, meta.version]) + ":";
  const suffix = "?v=" + encodeURIComponent(meta.version);
  let server = meta.events;
  let revision = meta.revision;
  let closed = false, sending = false, dirty = false, timer, failures = 0;
  const controller = new AbortController();
  const pending = () => Object.keys(localStorage).filter(k => k.startsWith(prefix))
    .map(k => JSON.parse(localStorage.getItem(k))).filter(Boolean).sort((a,b) => a.order - b.order || a.id.localeCompare(b.id));
  let memory = [];
  const queue = () => [...new Map([...pending(), ...memory].map(e => [e.id, e])).values()];
  function publish(status) {
    const waiting = queue();
    const seen = new Set(server.map(e => e.id));
    onChange([...server, ...waiting.filter(e => !seen.has(e.id))], status ||
      (memory.length ? "기기 저장 공간 부족" : waiting.length ? "이 기기에 저장됨" : "내 계정에 저장됨"));
  }
  async function sync() {
    if (closed) return;
    if (sending) { dirty = true; return; }
    clearTimeout(timer);
    sending = true;
    let retry = false;
    try {
      const batch = queue().slice(0, 12);
      const result = await request(auth, assignment, "ink" + suffix, batch.length ? { events: batch } : null, controller.signal);
      if (closed) return;
      if (result.student !== meta.student || result.version !== meta.version) throw Object.assign(new Error("교재 또는 학생이 바뀌었어요."), {status:409});
      if (result.revision >= revision) { server = result.events; revision = result.revision; }
      const ack = new Set(result.events.map(e => e.id));
      if (batch.some(e => !ack.has(e.id))) throw new Error("계정 저장 확인을 받지 못했어요.");
      for (const e of batch) localStorage.removeItem(prefix + e.id);
      memory = memory.filter(e => !ack.has(e.id));
      failures = 0;
      publish();
      dirty ||= queue().length > 0;
    } catch (error) {
      if (closed) return;
      if ([401,403,404,409].includes(error.status)) { closed = true; onDenied(error.message); return; }
      publish(memory.length ? "기기 저장 실패 · 창을 열어 두세요" : queue().length ? "이 기기에 저장됨 · 전송 대기" : "계정 연결 확인 필요");
      retry = !error.status || error.status >= 500;
    } finally {
      sending = false;
      if (!closed && (dirty || retry)) {
        dirty = false;
        timer = setTimeout(sync, retry ? Math.min(30000, 1000 * 2 ** Math.min(failures++,5)) : 0);
      }
    }
  }
  const device = localStorage.getItem("maple:ink-device") || crypto.randomUUID();
  localStorage.setItem("maple:ink-device", device);
  function append(data) {
    if (closed) return;
    const e = { ...data, id: crypto.randomUUID(), order: performance.timeOrigin + performance.now(), device };
    try { localStorage.setItem(prefix + e.id, JSON.stringify(e)); }
    catch { memory.push(e); }
    publish();
    void sync();
  }
  function onStorage(e) { if (e.key?.startsWith(prefix)) void sync(); }
  window.addEventListener("storage", onStorage);
  window.addEventListener("online", sync);
  window.addEventListener("focus", sync);
  publish();
  if (queue().length) void sync();
  return { append, sync, device, close() {
    closed = true; controller.abort(); clearTimeout(timer);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("online", sync); window.removeEventListener("focus", sync);
  }};
}
