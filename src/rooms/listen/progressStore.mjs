import { emptyRecord, updateRecord } from "./logic.mjs";
import { mergeListening, listenState } from "./progressSync.mjs";

const dbName = "maple_listen", storeName = "progress";
const blank = () => ({ epoch: 0, rev: 0, cursor: "", records: {} });
const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  b => b.toString(16).padStart(2, "0")).join("");

// This random counter key is scoped to listening. It carries no student identity.
let fallback;
function playbackDevice() {
  const key="maple_listen_counter";
  try {
    const saved=localStorage.getItem(key);
    if (/^[a-f0-9]{24}$/.test(saved)) return saved;
    fallback ||= nonce().slice(0,24);
    localStorage.setItem(key,fallback);
  } catch { fallback ||= nonce().slice(0,24); }
  return fallback;
}

// 278차수까지의 문장별 기록은 그대로 읽는다. 위치와 초기화 번호는 같은 쓰기로 보관한다.
function readLocal(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (!data || typeof data !== "object" || Array.isArray(data)) return { error: "damaged" };
    const { $sync = {}, ...records } = data;
    if (!Number.isSafeInteger($sync.epoch ?? 0) || !Number.isSafeInteger($sync.rev ?? 0) ||
        !Object.values(records).every(r => r && Number.isInteger(r.plays) && r.plays >= 0 && (r.by ? !!listenState({ ...blank(), records: { "1-1":r } }) : r.plays<=2)))
      return { error: "damaged" };
    return { state: { ...blank(), ...$sync, records } };
  } catch (e) {
    return { error: e.name === "SyntaxError" ? "damaged" : "blocked" };
  }
}

// IndexedDB는 다른 탭의 읽기와 변경도 같은 순서로 처리한다. 완료 전에 성공으로 표시하지 않는다.
function transact(key, write, apply) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    let expired = false;
    const timer = setTimeout(() => { expired = true; reject(new Error("open timeout")); }, 1800);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => { clearTimeout(timer); reject(request.error); };
    request.onsuccess = () => {
      clearTimeout(timer);
      const db = request.result;
      if (expired) return db.close();
      try {
        const tx = db.transaction(storeName, write ? "readwrite" : "readonly");
        const store = tx.objectStore(storeName);
        const get = store.get(key);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        get.onsuccess = () => {
          const next = apply(get.result);
          if (!write) return;
          store.put({ ...next.state, ignoreLocal: next.ignoreLocal }, key);
        };
      } catch (e) { reject(e); }
      finally { db.close(); }
    };
  });
}

// 이전 기기, 다른 탭, 저장소가 막혔을 때 화면에 남긴 기록, 서버 응답을 한 순서로 처리한다.
export async function progressStep(key, op, shared, previous) {
  const write = !!op;
  let result;
  function apply(saved) {
    const local = readLocal(key);
    let state = previous || blank();
    if (!saved?.ignoreLocal && local.state) state = mergeListening(state, local.state);
    if (saved) {
      const { ignoreLocal, ...db } = saved;
      state = mergeListening(state, { ...blank(), ...db });
    }
    let accepted = true;
    if (op?.remote) {
      const { remote, ack } = op;
      const keepPosition = state.pending && state.pending !== ack && state.epoch === remote.epoch;
      const combined = mergeListening(state, remote);
      state = keepPosition ? { ...combined, cursor: state.cursor, at:state.at, pending: state.pending } : combined;
    } else if (op?.action === "reset") {
      state = { ...blank(), epoch: state.epoch + 1 };
    } else if (op) {
      const { id, action, cursor } = op;
      const prior = state.records[id] || emptyRecord;
      const after = updateRecord(prior, action);
      accepted = after !== prior || prior.seen;
      if (accepted) {
        const entry = { ...prior, plays: after.plays, seen: !!after.seen, done: !!after.done };
        if (action === "play") {
          const id = playbackDevice();
          entry.by = { ...prior.by, [id]:(prior.by?.[id] || 0) + 1 };
        }
        state = { ...state, cursor, at:Date.now(), pending: nonce(), records: { ...state.records, [id]: entry } };
      }
    }
    result = { state, accepted, ignoreLocal: !!saved?.ignoreLocal, error: local.error };
    if (write && (local.state || op.action === "reset")) {
      try {
        const { records, ...$sync } = state;
        localStorage.setItem(key, JSON.stringify({ ...records, $sync }));
        result.ignoreLocal = false;
        result.error = null;
      } catch (e) {
        result.error = e.name === "QuotaExceededError" ? "quota" : "blocked";
        if (op.action === "reset") result.ignoreLocal = true;
      }
    }
    return result;
  }

  if (!shared) {
    try {
      await transact(key, write, apply);
      result.error = null;
      return result;
    } catch {
      // 쓰기 완료가 거절된 경우에도 이미 센 횟수를 다시 더하지 않는다.
      if (result) return result;
    }
  }
  // IndexedDB를 쓸 수 없는 브라우저는 기존 저장소를 계속 쓴다.
  if (!shared && write) {
    try {
      if (navigator.locks?.request) return await navigator.locks.request(key, () => apply());
    } catch { if (result) return result; }
  }
  return apply();
}
