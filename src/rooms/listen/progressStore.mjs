import { emptyRecord, updateRecord } from "./logic.mjs";

const dbName = "maple_listen", storeName = "progress";

// 이전 판의 기기 기록도 읽는다. 해석할 수 없는 원본은 임의로 교체하지 않는다.
function readLocal(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (data && typeof data === "object" && !Array.isArray(data) &&
        Object.values(data).every(r => r && Number.isInteger(r.plays) && r.plays >= 0 && r.plays <= 2))
      return { data };
    return { error: "damaged" };
  } catch (e) {
    return { error: e.name === "SyntaxError" ? "damaged" : "blocked" };
  }
}

function merge(records, source) {
  for (const [id, entry] of Object.entries(source || {})) {
    const prior = records[id] || emptyRecord;
    records[id] = { plays: Math.max(prior.plays, entry.plays),
      seen: !!(prior.seen || entry.seen), done: !!(prior.done || entry.done) };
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
          if (next.reset && !next.ignoreLocal) store.delete(key);
          else store.put({ records: next.records, ignoreLocal: next.ignoreLocal }, key);
        };
      } catch (e) { reject(e); }
      finally { db.close(); }
    };
  });
}

// 같은 기기의 학생·회차 하나. 공용 태블릿은 기존의 격리된 임시 저장소만 사용한다.
export async function progressStep(key, pending, action, id, shared, previous) {
  const reset = action === "reset", write = !!action;
  let result;
  function apply(saved) {
    const local = readLocal(key);
    const records = {};
    if (!reset) {
      if (!saved?.ignoreLocal) merge(records, local.data);
      merge(records, saved?.records);
      if (!saved && !local.data) merge(records, previous);
      merge(records, pending);
    }
    let accepted = true;
    if (write && !reset) {
      const prior = records[id] || emptyRecord;
      const after = updateRecord(prior, action);
      accepted = after !== prior || prior.seen;
      records[id] = after;
    }
    result = { records, accepted, reset, ignoreLocal: !!saved?.ignoreLocal, error: local.error };
    if (write && (local.data || reset)) {
      try {
        if (reset) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(records));
        result.ignoreLocal = false;
        result.error = null;
      } catch (e) {
        result.error = e.name === "QuotaExceededError" ? "quota" : "blocked";
        if (reset) result.ignoreLocal = true;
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
