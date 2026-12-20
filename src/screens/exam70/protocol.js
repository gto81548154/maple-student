import { WORKER_ORIGIN } from "../../core/config.jsx";
import { mockPagesFor } from "../../domain/mock.jsx";

export const pages = mockPagesFor(false);
export const minute = 60000;

// 값은 복원하거나 지우지 않는다. 기존 일반 공용 QR의 무작위 창 표시는 로그인 정보가 아니다.
export function cleanTablet() {
  try {
    return [localStorage, sessionStorage].every(store => Object.keys(store).every(key =>
      !/^(?:mapl_|maple[_.:-]|maplevoca_|sb-)/i.test(key) ||
      ["maple:shared-window", "mapl_pwa_banner_dismissed_v1", "maple:ink-device"].includes(key)));
  } catch {
    return false;
  }
}

export function requireValid(ok) {
  if (!ok) throw new Error("invalid");
}

export async function post(action, body, cancel) {
  const ctrl = new AbortController();
  const abort = () => ctrl.abort();
  cancel?.addEventListener("abort", abort, {once:true});
  const timer = setTimeout(abort, action === "audio" ? 120000 : 8000);
  try {
    requireValid(WORKER_ORIGIN && !cancel?.aborted);
    const r = await fetch(WORKER_ORIGIN + "/exam70/" + action, {
      method:"POST", cache:"no-store", credentials:"omit", redirect:"error",
      referrerPolicy:"no-referrer", signal:ctrl.signal, keepalive:action === "end",
      headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
    });
    if (!r.ok) throw new Error(r.status < 500 ? "denied" : "unavailable");
    if (action === "audio") {
      const blob = await r.blob();
      requireValid(blob.size && /^(audio\/(mp3|mpeg)|application\/octet-stream)$/i.test(blob.type.split(";")[0]));
      return blob;
    }
    const data = await r.json();
    if (data?.success !== true) throw new Error("denied");
    return data;
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener("abort", abort);
  }
}

export const secret = value => typeof value === "string" && value.trim().length > 0;
export const stamp = value => Number.isSafeInteger(value) && value > 0;
export const sameAnswers = (a,b) => a.length === 45 && a.every((v,i) => v === b[i]);

// 화면에는 허용된 필드만 전달한다. 회차 교체, 단계 역행, 기존 시한 연장은 허용하지 않는다.
export function readState(data, prior) {
  const { now, phase, roundId, title, startedAt, endsAt, entryEndsAt, expiresAt, idleAt,
    position, audioDone, rev, answers, page } = data;
  const order = ["ready", "running", "entry"];
  requireValid(order.includes(phase) && (secret(roundId) || Number.isSafeInteger(roundId)) &&
    secret(title) && stamp(now) && stamp(expiresAt) && stamp(idleAt));
  if (prior) {
    requireValid(prior.roundId === roundId && order.indexOf(phase) >= order.indexOf(prior.phase));
    if (prior.phase !== "ready") requireValid(startedAt === prior.startedAt && endsAt <= prior.endsAt);
    if (prior.phase === "entry") requireValid(entryEndsAt <= prior.entryEndsAt && rev >= prior.rev);
  }
  const untilEntry=data.untilEntry===true;
  if(prior)requireValid(untilEntry===!!prior.untilEntry);
  const supervised=untilEntry && phase!=="ready";
  if(supervised)requireValid(stamp(entryEndsAt) && entryEndsAt>=endsAt && entryEndsAt<=endsAt+15*minute);
  // 승인된 시험만 시작 시 한 번 접속 시한을 바꾼다. 조기 종료하면 짧아진 입력 마감을 따른다.
  const cap=supervised?Math.min(entryEndsAt,prior?.phase==="ready"?Infinity:prior?.expiresAt??Infinity)
    :prior?.expiresAt??now+80*minute;
  const state = {phase, roundId, title, startedAt, endsAt, entryEndsAt, untilEntry,
    expiresAt:Math.min(expiresAt,cap),
    idleAt:Math.min(idleAt,supervised?cap:now+10*minute)};
  if (phase !== "ready") requireValid(stamp(startedAt) && stamp(endsAt) &&
    endsAt >= startedAt && endsAt <= startedAt + 70 * minute);
  if (phase === "entry") {
    requireValid(stamp(entryEndsAt) && entryEndsAt <= endsAt + 15 * minute && now >= endsAt &&
      Number.isSafeInteger(rev) && rev >= 0 && Number.isInteger(page) && !!pages[page] &&
      Array.isArray(answers) && answers.length === 45 &&
      answers.every(v => Number.isInteger(v) && v >= 0 && v <= 5));
    Object.assign(state, {answers:answers.slice(), rev, page});
  } else {
    requireValid(Number.isFinite(position) && position >= 0 && typeof audioDone === "boolean");
    Object.assign(state, {position, audioDone});
  }
  return state;
}
