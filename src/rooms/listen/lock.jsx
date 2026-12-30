import { useSyncExternalStore } from "react";
import { getSelfAccessToken } from "../../core/bundle.jsx";
import { IS_STAFF_VIEW } from "../../core/auth.jsx";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { fetchWithTimeout } from "../../core/net.jsx";
import { loadMockExamState, mockExamRemainingMs } from "../../domain/mock.jsx";

// [258차수] 스크립트에는 듣기 정답이 다 나온다. 메뉴만 잠그지 않고 화면 자체가 "답을 냈나, 시험 중인가"를 본다.
// 시험은 다른 창에서 시작할 수도 있으므로, 미리 열어 둔 화면도 1초마다 다시 본다(시간이 끝나면 저절로 풀린다).
const running = studentId => {
  const exam = loadMockExamState(studentId);
  return !!exam && exam.phase === "running" && mockExamRemainingMs(exam.startedAt, exam.mode, Date.now()) > 0;
};
function watch(callback) {
  const timer = setInterval(callback, 1000), events = ["storage", "focus", "pageshow"];
  events.forEach(name => window.addEventListener(name, callback));
  return () => { clearInterval(timer); events.forEach(name => window.removeEventListener(name, callback)); };
}
export const useExamRunning = studentId => useSyncExternalStore(watch, () => !IS_STAFF_VIEW && running(studentId));

// 답을 낸 회차. 모의고사 메뉴가 받아 온 기록을 그대로 쓰고, 주소로 바로 들어왔을 때만 서버에 묻는다.
const solved = new Set(), key = (studentId, examId) => studentId + ":" + examId;
export function keepSolved(studentId, rounds) {
  for (const r of rounds) {
    const k = key(studentId, r.id);
    if (Array.isArray(r.myAttempts) && r.myAttempts.some(a => a && !a.noListening)) solved.add(k);
    else solved.delete(k);
  }
}
export async function checkSolved(studentId, examId) {
  if (IS_STAFF_VIEW || solved.has(key(studentId, examId))) return true;
  const resp = await fetchWithTimeout(`${WORKER_ORIGIN}/mock/rounds`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ studentId, t: getSelfAccessToken() }),
  }, 20000);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.success || !Array.isArray(data.rounds)) throw new Error("답을 낸 기록을 확인하지 못했어요");
  keepSolved(studentId, data.rounds);
  return solved.has(key(studentId, examId));
}
