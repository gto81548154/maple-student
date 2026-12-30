import { useEffect, useRef, useState } from "react";
import { isTablet } from "../../core/tablet.js";
import { getSelfAccessToken } from "../../core/bundle.jsx";
import { IS_STAFF_VIEW } from "../../core/auth.jsx";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { fetchTextWithTimeout } from "../../core/net.jsx";
import { progressKey } from "./logic.mjs";
import { progressStep } from "./progressStore.mjs";
import { listenState } from "./progressSync.mjs";

const messages = {
  damaged: "기존 기록을 읽을 수 없어요.",
  quota: "기기 저장 공간이 부족해요.",
  blocked: "브라우저에서 기록을 저장할 수 없어요.",
};

async function requestProgress(studentId, examId, exam, state, reset) {
  const t = getSelfAccessToken();
  if (!t) throw new Error("로그인 확인 필요");
  const records = {};
  for (const item of exam.items) for (const { id } of item.sentences) {
    const r = state.records[id];
    if (r) records[id] = { plays: r.plays, seen: !!r.seen, done: !!r.done, ...(r.first && { first: r.first }) };
  }
  const progress = { epoch: state.epoch, rev: state.rev, cursor: state.cursor, records };
  const action = reset ? "reset" : state.pending ? "update" : "sync";
  const { resp, text } = await fetchTextWithTimeout(WORKER_ORIGIN + "/listen/progress", {
    method: "POST", headers: { "Content-Type": "application/json" },
    credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", redirect: "error", keepalive: true,
    body: JSON.stringify({ studentId, t, examId, action, progress }),
  }, 5000, "듣기 기록");
  const data = JSON.parse(text);
  const remote = listenState(data.progress);
  if (!remote || (!(resp.ok && data.success) && !(reset && resp.status === 409)))
    throw new Error("저장 확인 실패");
  return { remote, conflict: resp.status === 409 };
}

export function useProgress(studentId, examId, exam) {
  const key = (IS_STAFF_VIEW ? "preview:" : "") + progressKey(studentId, examId);
  const shared = isTablet();
  const [state, setState] = useState(null);
  const [storageError, setStorageError] = useState("");
  const [status, setStatus] = useState("");
  const latest = useRef(null);
  const localQueue = useRef(Promise.resolve());
  const network = useRef(Promise.resolve());
  const channel = useRef(null);
  const ready = useRef(false);
  const resetting = useRef(false);
  const refreshing = useRef(false);

  // 재생은 기기에 먼저 기록한다. 서버 연결이 늦거나 끊겨도 재생을 멈추지 않는다.
  function local(op) {
    const update = async () => {
      const next = await progressStep(key, op, shared, latest.current);
      if (op) {
        setStorageError(next.error ? messages[next.error] : "");
        if (!next.error) channel.current?.postMessage("change");
      }
      latest.current = next.state;
      if (ready.current) setState(next.state);
      return next.accepted;
    };
    localQueue.current = localQueue.current.then(update, update);
    return localQueue.current;
  }

  function sync(reset = false) {
    const send = async () => {
      await localQueue.current;
      if (IS_STAFF_VIEW) {
        if (reset) await local({ action: "reset" });
        return;
      }
      const sent = latest.current;
      if (!sent) return;
      setStatus("saving");
      try {
        const { remote, conflict } = await requestProgress(studentId, examId, exam, sent, reset);
        await local({ remote, ack: sent.pending, action: reset && !conflict ? "reset" : "sync" });
        setStatus(conflict ? "conflict" : "saved");
      } catch {
        setStatus(reset ? "resetFailed" : "offline");
      }
    };
    network.current = network.current.then(send, send);
    return network.current;
  }

  useEffect(() => {
    let active = true;
    local().then(() => active && sync()).then(() => {
      if (active) { ready.current = true; setState(latest.current); }
    });
    function refresh() {
      if (!ready.current || document.hidden || refreshing.current || resetting.current) return;
      refreshing.current = true;
      sync().finally(() => { refreshing.current = false; });
    }
    function readPeer(event) { if (!event || event.key === key || event.key === null) local(); }
    if (!shared) {
      window.addEventListener("storage", readPeer);
      try {
        channel.current = new BroadcastChannel(key);
        channel.current.onmessage = () => readPeer();
      } catch { /* 저장소 알림으로도 다른 탭의 변경을 읽는다. */ }
    }
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("storage", readPeer);
      channel.current?.close();
      channel.current = null;
    };
  }, [key, shared]);

  async function record(id, action, cursor = id) {
    if (resetting.current) return false;
    const accepted = await local({ id, action, cursor });
    if (accepted && !IS_STAFF_VIEW) sync();
    return accepted;
  }
  async function reset() {
    if (resetting.current || !window.confirm(IS_STAFF_VIEW ? "미리보기 기록을 지울까요?" :
        "모든 기기에서 이 회차의 듣기 횟수와 완료 기록을 지울까요?")) return;
    resetting.current = true;
    try { await sync(true); } finally { resetting.current = false; }
  }
  return { ...state, record, reset, storageError, status, shared, retry: () => sync() };
}
