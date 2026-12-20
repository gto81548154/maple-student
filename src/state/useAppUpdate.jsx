import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { APP_BUILD_ID, clearCachesAndReload } from "../core/buildId.jsx";
import { fetchTextWithTimeout } from "../core/net.jsx";
import { updateIssue } from "./appDiagnostics.mjs";
import { draftsSaved, isNewerRelease, publicRead, releaseReady, safeStudentHome, updateHeld, waitForIdleUpdate } from "./autoUpdate.mjs";

const VERSION_CHECK_MS = 30 * 60 * 1000;
export function useAppUpdate(D) {
  const { mockBusyRef, mockTimedRef, recordBusyRef, viewingVideoRef, vocaHwBusyRef, vocabTestBusyRef,
    sheetDrafts, flushingRef, videoSaveInFlightRef, shared } = D;
  const [swUpdate, setSwUpdate] = useState({ state: "", msg: "" });
  const swUpdateRef = useRef(swUpdate);
  const setSw = (next) => { if(next.state==="failed") updateIssue("apply"); swUpdateRef.current = next; setSwUpdate(next); };
  const [release, setRelease] = useState(null);
  const checking = useRef(false);
  const checkUpdateRef = useRef(null);
  const home = D.tab === "home";
  const homeRef=useRef(D.tab);
  homeRef.current=D.tab;
  const wasHome = useRef(home);
  const autoReady = safeStudentHome(D) && !shared && swUpdate.state !== "applying";

  const appUpdateBusyMsg = () => {
    if (shared) return "다음에 새로 접속하면 업데이트돼요.";
    if (vocabTestBusyRef.current || vocaHwBusyRef.current || mockBusyRef.current || mockTimedRef.current ||
        viewingVideoRef.current || recordBusyRef.current || updateHeld(document)) {
      return "진행 중인 공부나 입력을 마친 뒤 업데이트해 주세요.";
    }
    if (flushingRef.current || videoSaveInFlightRef.current) return "학습 기록을 저장하고 있어요. 잠시 후 다시 시도해 주세요.";
    if (sheetDrafts.current.drafts.size) {
      let saved = false;
      try { saved = draftsSaved(sheetDrafts.current.drafts, window.sessionStorage); } catch {}
      if (!saved) return "저장되지 않은 마더텅 답안이 있어요. 제출 후 업데이트해 주세요.";
    }
    if (navigator.onLine === false) return "인터넷에 연결한 뒤 업데이트해 주세요.";
    return "";
  };

  // 기존 버전 확인 주기는 유지한다. 홈 복귀와 연결 복구 때도 새 판을 확인한다.
  useEffect(() => {
    if (!APP_BUILD_ID || shared) return;
    let dead = false;
    const check = async (target) => {
      if (dead || checking.current || document.hidden || navigator.onLine === false) return false;
      checking.current = true;
      try {
        const { resp, text } = await fetchTextWithTimeout("/version.json?t=" + Date.now(), publicRead);
        if (dead) return false;
        if (!resp.ok) { updateIssue("http"); return false; }
        let next;
        try {
          next = JSON.parse(text);
          if (typeof next?.build !== "string" || new Date(next.build).toISOString() !== next.build) throw Error();
        } catch { updateIssue("format"); return false; }
        if (typeof target === "string" && Date.parse(next.build)<Date.parse(target)) { updateIssue("lag"); return false; }
        const current = swUpdateRef.current;
        if (isNewerRelease(APP_BUILD_ID, next)) {
          if (current.state !== "applying") {
            updateIssue("pending");
            setSw({ state: "found", msg: "", via: "version", build:next.build,
              manual:current.build===next.build && current.manual===true });
            setRelease(next);
            return true;
          }
        } else {
          updateIssue(Date.parse(next.build)<Date.parse(APP_BUILD_ID) ? "lag" : "ok");
          setRelease(null);
          if (current.via === "version") setSw({ state: "", msg: "" });
        }
        return false;
      } catch { if (!dead) updateIssue("network"); return false; }
      finally { checking.current = false; }
    };
    checkUpdateRef.current = check;
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    window.addEventListener("maple:check-update", check);
    const timer = setInterval(check, VERSION_CHECK_MS);
    return () => {
      dead = true;
      checkUpdateRef.current = null;
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      window.removeEventListener("maple:check-update", check);
      clearInterval(timer);
    };
  }, [shared]);
  useEffect(() => {
    if (!wasHome.current && home) window.dispatchEvent(new Event("maple:check-update"));
    wasHome.current = home;
  }, [home]);

  // 홈을 떠나거나 창이 뜨는 즉시 대기 중인 전환을 취소한다. 자동 적용은 캐시나 학생 저장값을 지우지 않는다.
  useLayoutEffect(() => {
    if (!release || !autoReady) return;
    const report=issue=>{
      updateIssue(issue);
      const current=swUpdateRef.current;
      if(current.via!=="version"||current.build!==release.build||current.state==="applying")return;
      const message={assets:"새 파일을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
        pending:"공부와 저장을 마친 뒤 업데이트해 주세요.",storage:"자동 업데이트를 사용할 수 없어요. 직접 적용해 주세요.",
        stale:"아직 이전 버전이에요. 잠시 후 직접 적용해 주세요.",apply:"자동 적용이 멈췄어요. 직접 적용해 주세요."};
      setSw({...current,manual:true,msg:message[issue]||"직접 업데이트해 주세요."});
    };
    let storage;
    try { storage = window.sessionStorage; } catch { report("storage"); return; }
    return waitForIdleUpdate({
      release, doc: document, storage, report,
      ready: () => !checking.current && !document.hidden && swUpdateRef.current.state !== "applying" && !appUpdateBusyMsg(),
      prepare: next => releaseReady(next, fetchTextWithTimeout),
      reload: () => window.location.reload(),
    });
  }, [release, autoReady]);

  // 푸시용 서비스워커 교체만으로는 자동 새로고침하지 않는다.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let dead = false;
    let hadController = !!navigator.serviceWorker.controller;
    let reg = null;
    const tracked = new Set();
    const cleanups = [];
    const timers = [];
    const set = (state, msg = "") => { if (!dead) setSw({ state, msg }); };

    const trackWorker = (w) => {
      if (!w || tracked.has(w)) return;
      tracked.add(w);
      const onState = () => {
        if (dead) return;
        // installed + 이미 controller가 있다 = 새 판이 대기 중(자동으로 바꾸지 않는다). 첫 설치면 controller가 없어 안 띄운다.
        if (w.state === "installed" && navigator.serviceWorker.controller && swUpdateRef.current.state !== "applying") set("found");
        // 적용 중이었는데 새 워커가 버려졌다(redundant) = 실패
        if (w.state === "redundant" && swUpdateRef.current.state === "applying") set("failed");
      };
      w.addEventListener("statechange", onState);
      cleanups.push(() => w.removeEventListener("statechange", onState));
      onState(); // 리스너를 단 뒤 지금 상태도 한 번 본다(전환 순간을 놓치지 않게)
    };
    const attachReg = (r) => {
      if (!r || dead || reg === r) return;
      reg = r;
      if (r.waiting && navigator.serviceWorker.controller) set("found");
      if (r.installing) trackWorker(r.installing);
      const onFound = () => trackWorker(r.installing);
      r.addEventListener("updatefound", onFound);
      cleanups.push(() => r.removeEventListener("updatefound", onFound));
    };
    const poke = async () => {
      try {
        let r = await navigator.serviceWorker.getRegistration();
        if (!r) {
          // 등록은 학생 자료가 뜬 뒤(푸시 준비)에 생긴다 — 생길 때까지 기다리되 15초면 그만둔다(중복 등록은 안 한다)
          r = await Promise.race([
            navigator.serviceWorker.ready,
            new Promise((res) => { timers.push(setTimeout(() => res(null), 15000)); }),
          ]);
        }
        if (!r || dead) return;
        attachReg(r);
        try { await r.update(); } catch (e) { /* 오프라인이면 그냥 넘어간다 */ }
        if (dead) return;
        if (reg.waiting && navigator.serviceWorker.controller && swUpdateRef.current.state === "") set("found");
      } catch (e) { /* ignore */ }
    };
    const onVis = () => { if (!document.hidden) poke(); };
    const onCtrl = () => {
      if (dead) return;
      if (!hadController) { hadController = true; return; } // 첫 설치(claim) — 새 판 아님. 다음 교체부터 새 판이다
      if (!navigator.serviceWorker.controller) return;        // controller가 없어지는 현상은 새 판이 아니다
      if (swUpdateRef.current.state === "applying") return;   // 학생이 눌러서 바꾸는 중 — 아래 applyAppUpdate가 처리한다
      set("swapped");                                         // 외부 요인으로 바뀜 — 안내만, 자동 새로고침 없음
    };
    poke();
    document.addEventListener("visibilitychange", onVis);
    navigator.serviceWorker.addEventListener("controllerchange", onCtrl);
    return () => {
      dead = true;
      document.removeEventListener("visibilitychange", onVis);
      navigator.serviceWorker.removeEventListener("controllerchange", onCtrl);
      cleanups.forEach((f) => { try { f(); } catch (e) {} });
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);
  // 수동 단추도 캐시 정리 전후에 확인한다. 막혔다가 다시 눌렀을 때 적용 경로(via)를 보존한다.
  const hardReload = async () => {
    const previous = swUpdateRef.current;
    if (previous.state === "applying") return;
    const busy = appUpdateBusyMsg();
    if (busy) { setSw({ ...previous, state: previous.state || "failed", msg: busy }); return; }
    setSw({ state: "applying", msg: "" });
    const done = await clearCachesAndReload(() => !appUpdateBusyMsg());
    if (!done) setSw({ ...previous, state: previous.state || "failed", msg: appUpdateBusyMsg() || "잠시 후 다시 시도해 주세요." });
  };
  const applyAppUpdate = async () => {
    const cur = swUpdateRef.current.state;
    const busyMsg = appUpdateBusyMsg();
    if (busyMsg) { setSw({ ...swUpdateRef.current, msg: busyMsg }); return; }
    if (cur === "applying") return;
    // [142차수] 빌드 번호 차이로 찾은 새 판(또는 서비스워커가 아예 없는 폰) = 캐시를 비우고 새로고침
    if ((cur === "found" && swUpdateRef.current.via === "version") || !("serviceWorker" in navigator)) {
      const original=swUpdateRef.current;
      if(original.via==="version"&&release){
        setSw({...original,state:"applying",msg:""});
        const valid=await releaseReady(release,fetchTextWithTimeout);
        if(swUpdateRef.current.build!==release.build)return;
        const held=appUpdateBusyMsg();
        const paused=document.hidden||homeRef.current!==D.tab;
        setSw({...original,manual:true,msg:!valid?"새 파일을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.":held});
        if(!valid||held||paused)return;
      }
      return hardReload();
    }
    // 이미 새 controller로 바뀐 상태면 메시지를 다시 보낼 필요 없이 새로고침만(학생이 눌렀으니 이건 사용자 요청의 후속 동작).
    if (cur === "swapped") { try { window.location.reload(); } catch (e) {} return; }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      // [102차수] 등록을 기다리는 사이에도 시험·영상이 시작됐을 수 있다 — 기다린 뒤 한 번 더 본다. (1차 검토 지적 4번)
      const busyAfterWait = appUpdateBusyMsg();
      if (busyAfterWait) { setSw({ ...swUpdateRef.current, msg: busyAfterWait }); return; }
      const waiting = reg && reg.waiting;
      if (!waiting) {
        // 대기 중인 워커가 없다 = 이미 바뀌었거나(→ 새로고침) 아직 안 왔다(→ 실패 안내)
        if (navigator.serviceWorker.controller && cur === "found") { try { window.location.reload(); } catch (e) {} return; }
        setSw({ state: "failed", msg: "" }); return;
      }
      setSw({ state: "applying", msg: "" });
      let done = false;
      const finish = () => {
        if (done) return; done = true;
        navigator.serviceWorker.removeEventListener("controllerchange", onSwapped);
        clearTimeout(timer);
      };
      const onSwapped = () => {
        // 대상 워커가 활성화되고 controller가 실제로 바뀐 것을 확인한 뒤에만 새로고침(학생이 누른 요청의 후속 동작)
        if (!navigator.serviceWorker.controller) return;
        finish();
        // [102차수] 교체를 기다리는 동안(최대 10초) 학생이 시험·영상을 시작했을 수 있다 — 새로고침 직전에 다시 본다.
        //   바쁘면 새로고침하지 않고 "이미 바뀜(swapped)"으로 안내만 한다. 일을 마친 뒤 [업데이트]를 다시 누르면 그때 새로고침된다.
        //   (새 워커는 이미 활성화돼 있으므로 다시 메시지를 보낼 필요가 없다 → swapped 경로가 맞다) (1차 검토 지적 4번)
        const busyNow = appUpdateBusyMsg();
        if (busyNow) { setSw({ state: "swapped", msg: "🆕 새 버전이 준비됐어요. 진행 중인 시험·영상을 마친 뒤 [업데이트]를 눌러 주세요." }); return; }
        try { window.location.reload(); } catch (e) {}
      };
      // 리스너를 먼저 걸고 → 그 다음 메시지를 보낸다(순서가 바뀌면 교체 순간을 놓칠 수 있다)
      navigator.serviceWorker.addEventListener("controllerchange", onSwapped);
      const timer = setTimeout(() => {
        // 10초 안에 안 바뀌면(sw.js가 메시지를 모르거나 실패) 안내하고 단추를 정상으로 돌린다 — 다시 시도·반복 새로고침은 안 한다
        finish();
        setSw({ state: "failed", msg: "" });
      }, 10000);
      try { waiting.postMessage({ type: "SKIP_WAITING" }); } catch (e) { finish(); setSw({ state: "failed", msg: "" }); }
    } catch (e) {
      setSw({ state: "failed", msg: "" });
    }
  };
  return { applyAppUpdate, reloadAppHard: hardReload, swUpdate, checkUpdateRef };
}
