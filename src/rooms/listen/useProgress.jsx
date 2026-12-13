import { useEffect, useState } from "react";
import { emptyRecord, updateRecord } from "./logic.mjs";

function read(key) {
  const value = JSON.parse(localStorage.getItem(key) || "{}");
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("기록을 읽을 수 없어요");
  return value;
}

export function useProgress(key) {
  const [records, setRecords] = useState(() => { try { return read(key); } catch { return {}; } });
  const [storageError, setStorageError] = useState("");
  useEffect(() => {
    function sync(event) {
      if (event.key !== key && event.key !== null) return;
      try { setRecords(read(key)); } catch { setStorageError("이 기기의 기록을 읽을 수 없어요."); }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  // 같은 학생이 탭을 두 개 열어도 읽기와 쓰기를 한 묶음으로 처리한다.
  async function change(write) {
    try {
      const result = navigator.locks ? await navigator.locks.request(key, write) : write();
      setStorageError("");
      return result;
    } catch {
      setStorageError("기기에 기록을 저장할 수 없어요. 저장 공간과 브라우저 설정을 확인해 주세요.");
      return false;
    }
  }

  function record(id, action) {
    return change(() => {
      const latest = read(key);
      const before = latest[id] || emptyRecord;
      const after = updateRecord(before, action);
      if (before === after) { setRecords(latest); return false; }
      latest[id] = after;
      localStorage.setItem(key, JSON.stringify(latest));
      setRecords(latest);
      return true;
    });
  }

  function reset() {
    if (!window.confirm("이 회차의 모든 듣기 횟수와 끝낸 기록을 지우고 처음부터 할까요?")) return;
    change(() => {
      localStorage.removeItem(key);
      setRecords({});
    });
  }
  return { records, record, reset, storageError };
}
