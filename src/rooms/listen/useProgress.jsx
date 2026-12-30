import { useEffect, useRef, useState } from "react";
import { emptyRecord, updateRecord } from "./logic.mjs";

const temporary = "듣기는 계속할 수 있어요. 지금은 이 화면에서만 기록돼요.";

function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch { return null; }
}

export function useProgress(key) {
  const [records, setRecords] = useState(() => read(key) ?? {});
  const [storageError, setStorageError] = useState("");
  const latest = useRef(records);
  const pending = useRef(new Set());

  // 기기에 쓰지 못한 문장만 합친다. 다른 탭에서 더 들었거나 정답을 본 기록도 유지한다.
  function merge(saved) {
    if (!saved) return { ...latest.current };
    for (const id of pending.current) {
      const here = latest.current[id], there = saved[id] || emptyRecord;
      saved[id] = { ...there, plays: Math.max(here.plays, there.plays),
        seen: here.seen || there.seen, done: here.done || there.done };
    }
    return saved;
  }
  function publish(next) {
    latest.current = next;
    setRecords(next);
    setStorageError(pending.current.size ? temporary : "");
  }

  useEffect(() => {
    function sync(event) {
      if (event.key !== key && event.key !== null) return;
      const saved = read(key);
      if (!saved) return setStorageError(temporary);
      if (event.newValue === null) pending.current.clear();
      publish(merge(saved));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  // 잠금을 거절한 브라우저에서는 다른 탭의 저장값을 덮어쓰지 않는다.
  async function change(write) {
    let entered = false;
    try {
      if (navigator.locks?.request) return await navigator.locks.request(key, () => {
        entered = true;
        return write(true);
      });
    } catch (error) {
      if (entered) throw error;
      return write(false);
    }
    return write(true);
  }

  function record(id, action) {
    return change(canWrite => {
      const saved = read(key);
      const next = merge(saved);
      const before = next[id] || emptyRecord;
      const after = updateRecord(before, action);
      if (before !== after) {
        next[id] = after;
        pending.current.add(id);
      }
      if (canWrite && saved && pending.current.size) {
        try {
          localStorage.setItem(key, JSON.stringify(next));
          pending.current.clear();
        } catch { /* 다음 기록 때 다시 저장한다. */ }
      }
      publish(next);
      // false는 정답 확인 전 두 번을 이미 다 들은 경우에만 돌려준다.
      return before !== after || before.seen === true;
    });
  }

  function reset() {
    if (!window.confirm("이 회차의 모든 듣기 횟수와 끝낸 기록을 지우고 처음부터 할까요?")) return;
    change(canWrite => {
      try {
        if (canWrite) {
          localStorage.removeItem(key);
          pending.current.clear();
          publish({});
          return;
        }
      } catch { /* 저장소에 접근할 수 없으면 화면의 기록도 유지한다. */ }
      setStorageError("기록을 지우지 못했어요. 잠시 후 다시 시도해 주세요.");
    });
  }
  return { records, record, reset, storageError };
}
