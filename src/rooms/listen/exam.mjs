import { IS_STAFF_VIEW } from "../../core/auth.jsx";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { fetchTextWithTimeout } from "../../core/net.jsx";
import { fileUrl } from "./files.mjs";
import { readExam } from "./logic.mjs";

// 스크립트(빈칸 문장) 자료 한 벌. 단추와 공부 화면이 같은 것을 쓰므로 한 번만 받는다. 없거나 아직 보여 주면 안 되는 자료는 null.
const kept = new Map();
async function read(examId) {
  const url = fileUrl(WORKER_ORIGIN, examId, ".script.json");
  if (!url) return null;
  const { resp, text } = await fetchTextWithTimeout(url, {}, 15000, "듣기 자료");
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error("듣기 자료를 받지 못했어요");
  const exam = readExam(JSON.parse(text), examId);
  return exam.checked || IS_STAFF_VIEW ? exam : null;
}
export function loadExam(examId) {
  if (!kept.has(examId)) kept.set(examId, read(examId).catch(e => { kept.delete(examId); throw e; }));
  return kept.get(examId);
}
