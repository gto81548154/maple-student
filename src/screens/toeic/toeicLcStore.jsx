import { useEffect, useState } from "react";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { toeicFile, toeicWho } from "../../core/toeicAccess.jsx";
import { emptyLcLog, readLcLog, toeicLcOk } from "../../domain/toeicLc.mjs";
import { toeicSheetOk } from "../../domain/toeicSheet.mjs";

// [249차수] 토익 자리표 — 한 번 받으면 앱을 끌 때까지 다시 안 받는다. LC 5문제와 회차 화면이 같이 쓴다.
function makeTable(key, ok) {
  let cache = null, loading = null;
  return function useTable() {
    const [state, setState] = useState({ data: cache, failed: false }), [turn, setTurn] = useState(0);
    useEffect(() => {
      if (cache) { setState({ data: cache, failed: false }); return undefined; }
      let dead = false;
      setState({ data: null, failed: false });
      loading ||= fetch(toeicFile(key)).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
        .then(d => { if (!ok(d)) throw new Error("모양"); cache = d; return d; }).finally(() => { loading = null; });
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
