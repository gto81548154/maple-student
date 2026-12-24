// [212차수] 자동으로 바꿀 수 있는 것은 현재보다 새 배포본뿐이다.
const AUTO_KEY = "maple:auto-update";
const ENTRY = /^\/assets\/index-[\w-]+\.js$/;
export function isNewerRelease(current, release) {
  const next = release?.build;
  return typeof next === "string" && Date.parse(next) > Date.parse(current)
    && new Date(next).toISOString() === next;
}

export function safeStudentHome({ personal, tab, loading, error, offlineNotice, refreshing,
  popupCards, passQueue, showAttQr, labOpen, viewingVideo }) {
  return !!personal && tab === "home" && !loading && !error && !offlineNotice && !refreshing
    && !popupCards?.length && !passQueue?.length && !showAttQr && !labOpen && !viewingVideo;
}

// 마더텅은 화면을 나가도 메모리에 답이 남는다. 저장 실패 시 유일한 사본을 잃지 않도록 한다.
// [241차수] 답은 폰에 적어 둔다. 같은 폰의 다른 창에서 더 쓴 것이 적혀 있으면 그것이 최신이다.
export function draftsSaved(drafts, storage) {
  try {
    for (const [key, draft] of drafts) {
      const saved = storage.getItem(key);
      if (saved !== JSON.stringify(draft) && !(JSON.parse(saved)?.t > draft.t)) return false;
    }
    return true;
  } catch { return false; }
}

export function updateHeld(doc) {
  return !!(doc.activeElement?.matches("input,textarea,select,[contenteditable]") ||
    doc.querySelector('dialog[open],[role="dialog"],[aria-modal="true"],[data-update-hold]'));
}

// 루트와 공개 정적 파일만 받는다. 학생 링크의 쿼리·인증값은 보내지 않는다.
export const publicRead = { cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" };
export async function releaseReady(release, read) {
  const { assets, build } = release;
  if (!Array.isArray(assets) || assets.length > 32 ||
      !assets.every(p => typeof p === "string" && /^\/assets\/[\w.-]+\.(js|css)$/.test(p))) return false;
  const entry = assets.find(p => ENTRY.test(p));
  if (!entry || !assets.some(p => /^\/assets\/App-[\w-]+\.js$/.test(p))) return false;
  try {
    const { resp, text } = await read("/", publicRead);
    if (resp.status !== 200 || !text.includes('name="maple-build" content="' + build + '"') ||
        !text.includes('src="' + entry + '"')) return false;
    // 해시가 붙은 파일은 일반 브라우저 캐시를 활용해 실제 전환 때도 재사용한다.
    const results = await Promise.all(assets.map(async path => {
      const file = await read(path, { ...publicRead, cache: "default" }, 15000);
      const type = file.resp.headers.get("content-type") || "";
      const expected = path.endsWith(".css") ? /^text\/css\b/i : /^(text|application)\/(java|ecma)script\b/i;
      return file.resp.status === 200 && expected.test(type) && !!file.text.trim() && !file.text.trimStart().startsWith("<");
    }));
    return results.every(Boolean);
  } catch { return false; }
}

// 같은 탭에서 같은 판을 두 번 자동 적용하지 않는다. 저장소가 막힌 환경은 수동 적용만 허용한다.
export function waitForIdleUpdate({ release, doc, storage, ready, prepare, reload, report = () => {}, delay = 2000, maxRetries = 5 }) {
  const noop = () => {};
  try { if (storage.getItem(AUTO_KEY) === release.build) { report("stale"); return noop; } }
  catch { report("storage"); return noop; }
  let stopped = false, timer, verified, startedAt, retries=0;
  const options = { capture: true, passive: true };
  const events = ["pointerdown", "keydown", "input", "focusin", "focusout", "scroll"];
  function stop() {
    stopped = true;
    clearTimeout(timer);
    events.forEach(name => doc.removeEventListener(name, schedule, options));
  }
  function schedule() {
    if(stopped)return;
    clearTimeout(timer);
    timer = setTimeout(attempt, delay);
  }
  function retry() {
    if(stopped||timer)return;
    if(retries++ < maxRetries)return schedule();
    stop();
    report("pending");
  }
  async function attempt() {
    timer = null;
    if(stopped)return;
    if(!ready())return retry();
    try {
      // 준비 도중 터치하면 다시 조용해질 때까지 기다린다. 실패 시 다음 확인 기회까지 현재 화면을 유지한다.
      if (!verified || Date.now() - startedAt > 30000) {
        startedAt = Date.now();
        verified = Promise.resolve().then(()=>prepare(release)).catch(()=>false);
      }
      if (!await verified) { if (!stopped) report("assets"); return stop(); }
      if (stopped || timer) return;
      if (!ready())return retry();
      if (storage.getItem(AUTO_KEY) === release.build){stop();report("stale");return;}
      storage.setItem(AUTO_KEY, release.build);
      if (storage.getItem(AUTO_KEY) !== release.build) { report("storage"); return stop(); }
      stop();
      try { reload(); } catch { report("apply"); }
    } catch { if (!stopped) report("storage"); stop(); }
  }
  events.forEach(name => doc.addEventListener(name, schedule, options));
  schedule();
  return stop;
}
