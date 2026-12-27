import { useEffect, useState } from "react";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { toeicFile, toeicWho } from "../../core/toeicAccess.jsx";
import { emptyLcLog, readLcLog, toeicLcOk } from "../../domain/toeicLc.mjs";
import { PLAY_MODES, toeicSheetOk } from "../../domain/toeicSheet.mjs";

// [249차수] 토익 자리표 — 한 번 받으면 앱을 끌 때까지 다시 안 받는다. LC 5문제와 회차 화면이 같이 쓴다.
function makeTable(key, ok) {
  let cache = null, loading = null;
  // [258차수] 인터넷이 잠깐 끊긴 것이면 1초 뒤에 한 번 더 받아 본다.
  const load = left => fetch(toeicFile(key)).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then(d => { if (!ok(d)) throw new Error("모양"); cache = d; return d; })
    .catch(e => { if (!left) throw e; return new Promise(done => setTimeout(done, 1000)).then(() => load(left - 1)); });
  return function useTable() {
    const [state, setState] = useState({ data: cache, failed: false }), [turn, setTurn] = useState(0);
    useEffect(() => {
      if (cache) { setState({ data: cache, failed: false }); return undefined; }
      let dead = false;
      setState({ data: null, failed: false });
      loading ||= load(1).finally(() => { loading = null; });
      loading.then(data => { if (!dead) setState({ data, failed: false }); }).catch(() => { if (!dead) setState({ data: null, failed: true }); });
      return () => { dead = true; };
    }, [turn]);
    return { ...state, retry: () => setTurn(n => n + 1) };
  };
}
export const useToeicLcData = makeTable("toeic/lc.json", toeicLcOk);          // 음원: 문제마다 몇 초부터 몇 초까지
export const useToeicSheetMap = makeTable("toeic/sheet.json", toeicSheetOk);   // [250차수] 문제지: 번호마다 몇 쪽 어디
// 푼 기록 — 이 기기에만. 이름표에 계정 번호만 넣고 열쇠는 넣지 않는다.
const logKey = () => "mapl_toeic_lc_v1:" + WORKER_ORIGIN + ":" + toeicWho();
export const loadLcLog = () => { try { return readLcLog(window.localStorage.getItem(logKey())); } catch { return emptyLcLog(); } };
export const saveLcLog = log => { try { window.localStorage.setItem(logKey(), JSON.stringify(log)); return true; } catch { return false; } };
// [252차수] 회차에서 어디까지 들을지(한 문제·한 파트·전체) — 이 기기에서 마지막에 고른 것. 처음에는 한 문제.
const MODE_KEY = "mapl_toeic_play_v1";
export const loadPlayMode = () => { try { const m = window.localStorage.getItem(MODE_KEY); return PLAY_MODES.includes(m) ? m : "one"; } catch { return "one"; } };
export const savePlayMode = m => { try { window.localStorage.setItem(MODE_KEY, m); } catch { /* 못 남겨도 이번에는 그대로 쓴다 */ } };
