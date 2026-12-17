// 일반 창끼리는 기존 QR 교대 로직을 유지하고 시험만 단독으로 연다.
// 로그인 복원이 일어나는 모듈과 tablet.js 모두 잠금을 얻은 뒤에만 읽는다.
const lockName = "maple-student-window";

function blocked(text) {
  const panel = document.createElement("main");
  panel.style.cssText = "margin:22vh auto;padding:28px;text-align:center;color:#182848;line-height:1.7";
  panel.textContent = text;
  document.getElementById("root").replaceChildren(panel);
}

export async function enterStudentWindow(root, start) {
  const url = new URL(location.href);
  const exam = url.searchParams.has("exam70");
  if (exam) {
    const clean = url.pathname === "/" && url.search === "?exam70=1" && !url.hash;
    history.replaceState(null, "", "/?exam70=1");
    if (!clean || window !== window.top || !navigator.locks?.request || !crypto.randomUUID)
      return blocked("공용 태블릿에서 선생님이 안내한 시험 주소를 새 창으로 열어 주세요.");
  }
  if (!navigator.locks?.request) return start();
  return navigator.locks.request(lockName, {mode: exam ? "exclusive" : "shared", ifAvailable:true}, async lock => {
    if (!lock) {
      if (!exam) history.replaceState(null, "", location.pathname + "?tablet=closed");
      return blocked("다른 창에서 학생앱을 사용 중이에요. 먼저 사용을 끝내고 다시 열어 주세요.");
    }
    if (exam) {
      const { openExam } = await import("../screens/exam70/Exam70.jsx");
      return openExam(root);
    }
    // 로그인·QR 화면이 살아 있는 동안 공유 잠금을 유지한다. 문서 폐기 시 자동 반환된다.
    if (await start()) return new Promise(() => {});
  });
}
