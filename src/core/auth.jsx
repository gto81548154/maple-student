import { isTablet, staffWindow } from "./tablet.js";
import { WORKER_ORIGIN } from "./config.jsx";

// ─── [마스터] 원장 전용 앱 ───────────────────────────────
// 판별값(이름·뒷4자리)과 마스터 열쇠는 워커에만 있다 — 이 파일은 번들로 공개되므로 절대 넣지 않는다.
// 앱은 본인 확인을 통과했을 때 워커가 내려준 열쇠를 폰에 보관만 하고, 주소창에는 ?master=1 만 남긴다.
// (주소창·스크린샷·브라우저 방문기록·링크 복사로 열쇠가 새는 구멍을 막기 위함)
export const MASTER_MK_KEY = "mapl_master_mk";
export const MASTER_ID = "__master__";
   // 원장 전용 가상 학생 id — 마플보카 진도가 이 이름으로 따로 저장된다
const getMasterMk = () => { try { return localStorage.getItem(MASTER_MK_KEY) || ""; } catch (e) { return ""; } };
export const clearMasterMk = () => { try { localStorage.removeItem(MASTER_MK_KEY); } catch (e) {} };
// 설치형 PWA가 쿼리 없이 실행될 때를 대비해 마지막 학생 링크(id/t)를 저장·복원한다.
// (일부 브라우저가 manifest start_url의 쿼리를 버리는 문제 대응 — URL을 복원하면 이후 파싱 로직이 전부 그대로 동작)
// ─── [교사 열람 모드 2026-08-27] 선생님 전용 진입 ───────────────────
// 선생님은 계정관리에서 받은 개인 링크 `?tid={계정id}&tk={교사토큰}` 으로 들어온다.
//   · 학생 링크(?id=&t=)와 열쇠 이름이 아예 다르므로 두 모드가 절대 섞이지 않는다.
//   · 원장이 계정관리에서 [재발급]을 누르면 워커의 토큰이 바뀌어 옛 링크는 그 자리에서 죽는다.
//   · 학생 화면을 열어볼 때는 `?tid=&tk=&id={학생id}` — 학생 열쇠(t) 없이 워커가 통과시키고,
//     "앱 접속" 배지도 안 찍히며, 이 앱에서도 읽기 전용으로 동작한다(아래 IS_STAFF_VIEW).
const TEACHER_LINK_KEY = "mapl_teacher_link_v1";
const getSavedTeacherLink = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(TEACHER_LINK_KEY) || "null");
    return saved && saved.tid && saved.tk ? saved : null;
  } catch (e) { return null; }
};
export const saveTeacherLink = (tid, tk) => { try { localStorage.setItem(TEACHER_LINK_KEY, JSON.stringify({ tid: String(tid), tk: String(tk) })); } catch (e) {} };
const clearTeacherLink = () => { try { localStorage.removeItem(TEACHER_LINK_KEY); } catch (e) {} };
export const LINK_STORE_KEY = "mapl_student_link_v1";
// [167차수] 학생별 열쇠 기억장 — { [학생id]: t }. 한 폰(PC)에서 여러 학생 링크를 열어도 각자 열쇠가 남는다. 최대 30명.
const STUDENT_KEYS_STORE = "mapl_student_keys_v1";
const readStudentKeys = () => {
  try {
    const v = JSON.parse(localStorage.getItem(STUDENT_KEYS_STORE) || "null");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch (e) { return {}; }
};
const writeStudentKeys = (keys) => {
  try {
    const ids = Object.keys(keys);
    if (ids.length > 30) ids.slice(0, ids.length - 30).forEach((k) => { delete keys[k]; });
    localStorage.setItem(STUDENT_KEYS_STORE, JSON.stringify(keys));
  } catch (e) { /* 저장 공간 문제는 무시 — 기억만 못 할 뿐 */ }
};
const restoreStudentLink = () => {
  try {
    const sp = new URLSearchParams(window.location.search);
    // [176차수] "선생님 링크가 끊겼어요" 안내 화면에서는 아무 링크도 되살리지 않는다. 전에는 이 폰에 예전 학생 링크가 남아 있으면
    //   안내 화면 뒤에서 그 학생으로 앱이 켜져(자료 받기·"앱 접속" 표시) 돌고 있었다.
    if (sp.has("teacher_dead")) return;
    // [마스터] 마스터 모드에서는 학생 링크를 저장하지 않는다.
    // 저장하면 다음 실행 때 아래 복원 로직이 그 학생 화면을 띄워 마스터 진입로가 막힌다.
    if (sp.has("master")) {
      // [171차수] 주소에 master와 학생 id가 같이 있는데 이 폰에 원장 열쇠가 없으면(다른 브라우저로 열기·주소 복사·저장 지움)
      //   예전에는 그냥 그 학생인 것처럼 켜져서 "앱 접속"이 찍히고 강의 시청·알림·숙제 TEST가 학생 것으로 남았다.
      //   이제 학생 id·열쇠를 주소에서 떼고 로그인 화면으로 보낸다. 원장 열쇠가 있는 폰은 전과 같다.
      if (!getMasterMk() && sp.get("id")) {
        window.history.replaceState(null, "", window.location.pathname + "?master=1");
      }
      return;
    }
    // [교사] 선생님 링크(tid·tk)가 실려 오면 그것부터 저장한다. 학생 화면을 열어보는 중이라
    //   id가 함께 있어도 학생 링크로 저장하면 안 된다(다음에 열 때 학생 화면이 떠 교사 진입로가 막힌다).
    if (sp.get("tid") && sp.get("tk")) return; // 본인 홈 응답을 확인한 뒤에만 저장
    if (sp.get("id")) {
      // [167차수] 열쇠(t) 빠진 옛 링크(?id=만 있는 주소)로 들어와도, 이 폰이 그 학생의 진짜 링크로 한 번이라도
      //   들어온 적이 있으면 그때 기억해 둔 열쇠를 주소에 다시 채워 준다(원장 결정 11-12 "방법 2").
      //   · 처음 보는 폰은 기억해 둔 열쇠가 없으니 지금처럼 서버가 막는다 — 안전은 그대로.
      //   · 예전에는 열쇠 없는 링크로 들어오면 저장해 둔 열쇠까지 빈칸으로 덮어썼다 → 이제 덮어쓰지 않는다.
      //   · 열쇠가 재발급돼 기억한 열쇠가 죽었으면 서버가 거절한다(예전과 같다). 새 링크로 들어오면 새 열쇠로 바뀐다.
      const linkId = String(sp.get("id"));
      let linkT = sp.get("t") || "";
      const keys = readStudentKeys();
      if (linkT) {
        keys[linkId] = linkT;
        writeStudentKeys(keys);
      } else {
        let remembered = keys[linkId] || "";
        if (!remembered) {
          // 167차수 이전에 저장된 "마지막 링크"에 같은 학생의 열쇠가 남아 있으면 그것을 쓴다.
          try {
            const prev = JSON.parse(localStorage.getItem(LINK_STORE_KEY) || "null");
            if (prev && String(prev.id) === linkId && prev.t) remembered = String(prev.t);
          } catch (e) { /* ignore */ }
        }
        if (remembered) {
          linkT = remembered;
          keys[linkId] = remembered;
          writeStudentKeys(keys);
          sp.set("t", remembered);
          window.history.replaceState(null, "", window.location.pathname + "?" + sp.toString() + (window.location.hash || ""));
        }
      }
      localStorage.setItem(LINK_STORE_KEY, JSON.stringify({ id: linkId, t: linkT }));
      return;
    }
    // [마스터] 파라미터 없이 열렸고 폰에 마스터 열쇠가 있으면 마스터 홈으로 복원한다(이름+뒷4자리 재입력 없음).
    // 학생 링크 복원보다 우선 — 원장 폰에 학생 링크가 남아 있어도 마스터가 열린다.
    if (getMasterMk()) {
      sp.set("master", "1");
      window.history.replaceState(null, "", window.location.pathname + "?" + sp.toString());
      return;
    }
    // [교사] 쿼리 없이 열렸고 폰에 선생님 열쇠가 있으면 선생님 홈으로 되돌린다(설치형 PWA 대응).
    const savedT = getSavedTeacherLink();
    if (savedT) {
      sp.set("tid", savedT.tid); sp.set("tk", savedT.tk);
      window.history.replaceState(null, "", window.location.pathname + "?" + sp.toString());
      return;
    }
    const saved = JSON.parse(localStorage.getItem(LINK_STORE_KEY) || "null");
    if (saved && saved.id) {
      sp.set("id", String(saved.id));
      if (saved.t) sp.set("t", String(saved.t));
      window.history.replaceState(null, "", window.location.pathname + "?" + sp.toString() + (window.location.hash === "#chat" ? "#chat" : ""));
    }
  } catch (e) {}
};
if (!isTablet() && !staffWindow) restoreStudentLink();
// [마스터] 지금 화면이 마스터 모드인지 — restoreStudentLink()가 주소를 고친 뒤에 계산해야 한다.
// 주소에 master가 있어도 폰에 열쇠가 없으면 마스터가 아니다(주소만 흉내낸 접근 차단).
export const MASTER_MK = (() => {
  try {
    if (!new URLSearchParams(window.location.search).has("master")) return "";
    return getMasterMk();
  } catch (e) { return ""; }
})();
export const IS_MASTER_MODE = !!MASTER_MK;
// [교사] 지금 화면이 교사 모드인지 — restoreStudentLink()가 주소를 고친 뒤에 계산해야 한다.
// 주소에 tid·tk가 둘 다 있어야 하고, 진짜인지는 워커가 판정한다(틀리면 403 → 아래에서 열쇠를 지우고 안내 화면).
export const TEACHER_AUTH = (() => {
  if (staffWindow) return staffWindow;
  try {
    const sp = new URLSearchParams(window.location.search);
    const tid = sp.get("tid") || "";
    const tk = sp.get("tk") || "";
    return tid && tk ? { tid, tk } : null;
  } catch (e) { return null; }
})();
export const IS_TEACHER_MODE = !!TEACHER_AUTH;
// [교사] 학생 화면을 "직원(원장·선생님)이 열어보는 중"인지 — 기록을 남기면 안 되는 자리에 함께 쓴다.
//   (출석 QR 숨김·푸시 끔·PWA 시작주소 안 건드림·학생 시청 통계 오염 방지·PASS 축하 안 띄움)
export const IS_STAFF_VIEW = IS_MASTER_MODE || IS_TEACHER_MODE;
// [184차수 원장 결정 11-19] 마스터 홈과 원장 링크를 합친다 — 마스터 열쇠로 들어와도 원장 화면(TeacherHome)이 뜬다.
//   워커(11-19판 4)가 "tid=admin + 마스터 열쇠"를 원장으로 받아 준다. 그래서 원장 화면이 쓰는 문(/teacher/*)에 그 조합으로 나간다.
//   · IS_TEACHER_MODE 는 그대로 "주소에 tid·tk가 있을 때"만 참이다 — 마스터로 학생 화면을 열 때의 규칙(마스터 띠·기록 안 남김)은 안 바뀐다.
//   · 마스터 열쇠는 여전히 주소창에 안 나온다(요청 주소에만 실린다).
//   · 옛 워커는 이 조합을 403으로 막는다 → 아래 teacherLinkDead 가 예전 마스터 홈으로 되돌린다(MASTER_LEGACY).
export const STAFF_AUTH = TEACHER_AUTH || (IS_MASTER_MODE ? { tid: "admin", tk: MASTER_MK, master: true } : null);
const MASTER_LEGACY_KEY = "mapl_master_legacy";
export const MASTER_LEGACY = (() => { try { return IS_MASTER_MODE && sessionStorage.getItem(MASTER_LEGACY_KEY) === "1"; } catch (e) { return false; } })();
// [교사] 교사 문 주소 만들기 — 항상 tid·tk를 달고 나간다.
export const teacherUrl = (path, extra = {}) => {
  const u = new URL(String(WORKER_ORIGIN || "") + path, window.location.origin);
  u.searchParams.set("tid", STAFF_AUTH ? STAFF_AUTH.tid : "");
  u.searchParams.set("tk", STAFF_AUTH ? STAFF_AUTH.tk : "");
  Object.entries(extra).forEach(([k, v]) => u.searchParams.set(k, String(v)));
  return u.toString();
};
// [교사] 링크가 죽었을 때(재발급·계정 삭제) 폰의 열쇠를 지우고 안내 화면으로 돌린다.
export const teacherLinkDead = () => {
  // [184차수] 마스터로 들어온 원장 화면에서 거절당한 경우 — 선생님 열쇠와는 상관없다. 이 창에서는 예전 마스터 홈을 쓴다
  //   (옛 워커이거나 마스터 열쇠가 바뀐 경우. 열쇠가 바뀐 것이면 예전 마스터 홈이 본인 확인 화면으로 돌려보낸다).
  if (IS_MASTER_MODE && !TEACHER_AUTH) {
    try { sessionStorage.setItem(MASTER_LEGACY_KEY, "1"); } catch (e) {}
    try { window.location.href = window.location.pathname + "?master=1"; } catch (e) {}
    return;
  }
  const saved = getSavedTeacherLink();
  if (saved && TEACHER_AUTH && saved.tid === TEACHER_AUTH.tid && saved.tk === TEACHER_AUTH.tk) clearTeacherLink();
  try { window.location.href = window.location.pathname + "?teacher_dead=1"; } catch (e) {}
};
