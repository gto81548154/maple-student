import { useEffect, useRef, useState } from "react";
import { isTablet } from "../../core/tablet.js";
import { progressStep } from "./progressStore.mjs";

const messages = {
  damaged: "기존 기록을 읽을 수 없어요.",
  quota: "기기 저장 공간이 부족해요.",
  blocked: "브라우저에서 기록을 저장할 수 없어요.",
};

export function useProgress(key) {
  const [records, setRecords] = useState(null);
  const [storageError, setStorageError] = useState("");
  const latest = useRef(null);
  const pending = useRef({});
  const queue = useRef(Promise.resolve());
  const channel = useRef(null);
  const shared = isTablet();

  // 재생 직후 정답을 눌러도 먼저 시작한 저장이 끝나고 나서 처리한다.
  function change(action, id) {
    const update = async () => {
      const next = await progressStep(key, pending.current, action, id, shared, latest.current);
      if (action === "reset" && next.error) {
        setStorageError("기록을 지우지 못했어요. 잠시 후 다시 시도해 주세요.");
        return false;
      }
      if (action) {
        if (next.error) pending.current[id] = next.records[id];
        else {
          pending.current = {};
          channel.current?.postMessage(action);
        }
        setStorageError(next.error ? messages[next.error] + " 지금은 이 화면에서만 기록돼요." : "");
      }
      latest.current = next.records;
      setRecords(next.records);
      return next.accepted;
    };
    queue.current = queue.current.then(update, update);
    return queue.current;
  }

  useEffect(() => {
    // 저장된 횟수와 완료 표시를 불러온 다음 첫 미완료 문장을 고른다.
    change();
    if (shared) return;
    function refresh(reset) {
      if (reset) pending.current = {};
      change();
    }
    function sync(event) {
      if (event.key === key || event.key === null) refresh(event.newValue === null);
    }
    window.addEventListener("storage", sync);
    try {
      channel.current = new BroadcastChannel(key);
      channel.current.onmessage = event => refresh(event.data === "reset");
    } catch { /* 다른 탭에 알릴 수 없어도 저장과 복원은 독립적으로 동작한다. */ }
    return () => {
      window.removeEventListener("storage", sync);
      channel.current?.close();
      channel.current = null;
    };
  }, [key, shared]);

  function reset() {
    if (window.confirm("이 회차의 모든 듣기 횟수와 끝낸 기록을 지우고 처음부터 할까요?")) change("reset");
  }
  return { records, record: (id, action) => change(action, id), reset, storageError };
}
