import { useEffect, useRef, useState } from "react";
import { toeicDraftKey, TOEIC_DRAFT_EVENT } from "./useOwnerToeic.jsx";
import { toeicQuestionNumbers } from "../../domain/toeicAnswerKeys.mjs";
import { validateToeicAnswers } from "../../domain/toeicGrading.mjs";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const empty = () => Array(100).fill(null);
// [250차수] 답 보관·저장·채점. 답안지와 문제지 아래의 답 칸이 같은 답을 함께 쓰도록 ToeicAnswerSheet.jsx에서 그대로 옮겼다(하는 일은 같다).
export function useToeicAnswers(id, toeic) {
  const rec = toeic.tests[id] || {}, section = id.split("-")[1];
  const storageKey = toeicDraftKey(id);
  const read = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      return { answers: raw ? validateToeicAnswers(id, JSON.parse(raw)) : null, error: "" };
    } catch { return { answers: null, error: "기기에 보관한 답을 읽지 못했어요. 저장된 답을 불러오거나 브라우저 설정을 확인해 주세요." }; }
  };
  const [local, setLocal] = useState(read);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const lock = useRef(false), submitted = useRef("");
  const edits = useRef(Promise.resolve());
  const draftLock = fn => navigator.locks?.request
    ? navigator.locks.request(storageKey + ":edit", fn)
    : Promise.reject(new Error("최신 브라우저에서 답을 입력해 주세요."));
  const latestAnswers = () => {
    const current = read();
    if (current.error) throw new Error(current.error);
    return current.answers || validateToeicAnswers(id, toeic.current().tests[id]?.answerDraft || empty());
  };
  const answers = local.answers || rec.answerDraft || empty();
  const numbers = toeicQuestionNumbers(section), count = answers.filter(a => a !== null).length;
  const grade = rec.grade, unchanged = grade && same(answers, grade.answers);
  const isPending = !!rec.gradePending;
  useEffect(() => {
    if (unchanged && !isPending && message.startsWith("채점을 요청")) setMessage("채점 결과가 저장됐어요.");
  }, [unchanged, isPending, message]);
  useEffect(() => {
    const changed = e => { if (e.key === storageKey) { setLocal(read()); setMessage("다른 창에서 바꾼 이 기기의 답을 불러왔어요."); setConfirm(false); } };
    // [162] 저장 상태 칸에서 막힌 기록을 버리면 그 답이 기기 보관 답으로 돌아온다.
    const restored = e => { if (e.detail?.id === id) { setLocal(read()); setMessage("보내지 못한 답을 이 기기 보관 답으로 되돌렸어요. 다시 저장하거나 채점할 수 있어요."); setConfirm(false); submitted.current = ""; } };
    window.addEventListener("storage", changed);
    window.addEventListener(TOEIC_DRAFT_EVENT, restored);
    return () => { window.removeEventListener("storage", changed); window.removeEventListener(TOEIC_DRAFT_EVENT, restored); };
  }, [storageKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // An optimistic server draft is already durable in the ordered outbox.
  useEffect(() => {
    if (!busy && local.answers && same(local.answers, rec.answerDraft)) {
      let active = true;
      void draftLock(() => {
        if (!active) return;
        const current = read();
        if (!current.error && same(current.answers, local.answers) && same(current.answers, toeic.current().tests[id]?.answerDraft)) {
          localStorage.removeItem(storageKey);
          setLocal({ answers: null, error: "" });
        } else if (!same(current.answers, local.answers) || current.error) setLocal(current);
      }).catch(() => { /* Keep the draft if storage is unavailable. */ });
      return () => { active = false; };
    }
  }, [rec.answerDraft, local.answers, storageKey, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const edit = (index, value) => {
    if (lock.current) return;
    // Read the newest stored draft inside the cross-tab lock, never a render's old array.
    edits.current = edits.current.then(() => draftLock(() => {
      const next = latestAnswers().slice(); next[index] = value;
      localStorage.setItem(storageKey, JSON.stringify(next));
      setLocal({ answers: next, error: "" }); setConfirm(false); setMessage(""); submitted.current = "";
    })).catch(() => { setMessage("기기 저장 공간이 부족하거나 저장이 차단되어 이번 답을 보관하지 못했어요."); });
  };
  const send = async (gradeNow) => {
    if (lock.current || local.error || (gradeNow && isPending)) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      await edits.current;
      await draftLock(async () => {
        const next = latestAnswers(), fingerprint = JSON.stringify(next);
        if (gradeNow && submitted.current === fingerprint) return;
        if (gradeNow && next.includes(null) && confirm !== fingerprint) { setLocal(read()); setConfirm(fingerprint); return; }
        const ok = await toeic.save(id, gradeNow ? { submitAnswers: next.slice() } : { answerDraft: next.slice() });
        if (ok) {
          if (gradeNow) submitted.current = fingerprint;
          setMessage(gradeNow ? "채점을 요청했어요. 연결되면 결과가 저장돼요." : "답 저장을 요청했어요. 위의 저장 상태를 확인해 주세요.");
          setConfirm(false);
        } else setMessage("저장 요청을 보관하지 못했어요. 이 기기의 답을 유지했어요.");
      });
    } catch (e) { setMessage(e.message || "답을 저장하지 못했어요. 이 기기의 답을 유지했어요."); }
    finally { lock.current = false; setBusy(false); }
  };
  const restore = async () => {
    if (lock.current || isPending) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      await edits.current;
      const before = localStorage.getItem(storageKey);
      if (before && !window.confirm("이 기기에 보관한 답을 바꾸고 서버에 저장된 최신 답을 불러올까요?")) return;
      if (!await toeic.reload()) { setMessage("최신 답을 불러오지 못했어요. 이 기기의 답을 유지했어요."); return; }
      await draftLock(() => {
        if (localStorage.getItem(storageKey) !== before) { setLocal(read()); setMessage("불러오는 동안 다른 창에서 답이 바뀌어 그 답을 유지했어요."); return; }
        localStorage.removeItem(storageKey); setLocal({ answers: null, error: "" }); setConfirm(false); submitted.current = ""; setMessage("서버에 저장된 최신 답을 불러왔어요.");
      });
    } catch { setMessage("기기 저장 설정을 확인해 주세요. 이 기기의 답을 유지했어요."); }
    finally { lock.current = false; setBusy(false); }
  };
  return { rec, section, numbers, answers, count, grade, unchanged, isPending, busy, message, confirm, error: local.error, onlyHere: !!local.answers,
    saved: same(answers, rec.answerDraft), edit, send, restore, cancel: () => setConfirm(false) };
}
