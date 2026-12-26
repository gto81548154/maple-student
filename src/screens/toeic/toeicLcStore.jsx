import { useEffect, useState } from "react";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { toeicFile, toeicWho } from "../../core/toeicAccess.jsx";
import { emptyLcLog, readLcLog, toeicLcOk } from "../../domain/toeicLc.mjs";

// [249차수] 음원 자리표(R2 toeic/lc.json) — 한 번 받으면 앱을 끌 때까지 다시 안 받는다. LC 5문제와 회차 화면이 같이 쓴다.
let CACHE = null, loading = null;
export function useToeicLcData() {
  const [state, setState] = useState({ data: CACHE, failed: false }), [turn, setTurn] = useState(0);
  useEffect(() => {
    if (CACHE) { setState({ data: CACHE, failed: false }); return undefined; }
    let dead = false;
    setState({ data: null, failed: false });
    loading ||= fetch(toeicFile("toeic/lc.json")).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(d => { if (!toeicLcOk(d)) throw new Error("모양"); CACHE = d; return d; }).finally(() => { loading = null; });
    loading.then(data => { if (!dead) setState({ data, failed: false }); }).catch(() => { if (!dead) setState({ data: null, failed: true }); });
    return () => { dead = true; };
  }, [turn]);
  return { ...state, retry: () => setTurn(n => n + 1) };
}
// 푼 기록 — 이 기기에만. 이름표에 계정 번호만 넣고 열쇠는 넣지 않는다.
const logKey = () => "mapl_toeic_lc_v1:" + WORKER_ORIGIN + ":" + toeicWho();
export const loadLcLog = () => { try { return readLcLog(window.localStorage.getItem(logKey())); } catch { return emptyLcLog(); } };
export const saveLcLog = log => { try { window.localStorage.setItem(logKey(), JSON.stringify(log)); return true; } catch { return false; } };
