// 이 회차의 공개 MP3는 끊겼거나 다른 시험이다. 예전 시험 저장값도 주소보다 회차를 먼저 본다.
const corrected = new Set(["2025-03-g1", "2025-09-g2", "2025-11-g3"]);
export const needsPrivateAudio = id => corrected.has(String(id).toLowerCase());

// .script.json = [254차수] 빈칸 문장과 발음 해설. 예전 앱(253차수까지)은 .dictation.json을 답 내기 전에도 보여 주므로 이름을 바꿨다.
export function fileUrl(origin, examId, extension) {
  if (!/^[a-z0-9_-]+$/i.test(examId || "")) return null;
  if (extension !== ".script.json" && (extension !== ".mp3" || needsPrivateAudio(examId))) return null;
  return origin + "/files/mock-audio/" + examId + extension;
}

export function publicAudioUrl(origin, roundId, audioPath) {
  const fallback = fileUrl(origin, roundId, ".mp3");
  if (!fallback || !audioPath) return fallback;
  // 다른 회차에 잘못 연결한 공개 파일도 열지 않는다.
  try {
    const url = new URL(origin + audioPath);
    const file = decodeURIComponent(url.pathname).split("/").pop();
    if (url.origin !== origin || needsPrivateAudio(file.replace(/\.mp3$/i, ""))) return null;
    return url.href;
  } catch { return null; }
}

export async function fetchExamAudio(origin, id, t, roundId, signal) {
  if (!origin || !id || !t || !corrected.has(roundId)) throw new Error("인증 정보를 확인해 주세요.");
  const response = await fetch(origin + "/exam70/listen", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, t, roundId }), signal,
    credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", redirect: "error",
  });
  if (response.status !== 200 || response.redirected ||
      !/^audio\/(mpeg|mp3)(?:\s*;|$)/i.test(response.headers.get("content-type") || "")) {
    throw new Error("듣기 파일을 받을 수 없어요.");
  }
  const blob = await response.blob();
  if (!blob.size) throw new Error("듣기 파일이 비어 있어요.");
  return blob;
}
