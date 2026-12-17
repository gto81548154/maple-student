import { useLayoutEffect, useState } from "react";
import { getSelfAccessToken } from "../../core/bundle.jsx";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { isTablet, tabletTimeLeft } from "../../core/tablet.js";
import { TAP } from "../../theme/tokens.jsx";
import { fetchExamAudio, needsPrivateAudio, publicAudioUrl } from "./files.mjs";

// 70분 시험과 받아쓰기가 같은 경로를 쓴다. 재생은 파일 준비 후 학생이 누른 순간에만 한다.
export function useExamAudio(audioRef, studentId, roundId, audioPath, enabled = true) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: "loading" });
  const privateAudio = needsPrivateAudio(roundId);
  const publicUrl = privateAudio ? null : publicAudioUrl(WORKER_ORIGIN, roundId, audioPath);

  useLayoutEffect(() => {
    const audio = audioRef.current;
    if (!enabled || !audio) return;
    const controller = new AbortController();
    let closed = false, objectUrl, timeout;
    const current = () => !closed && audioRef.current === audio;
    function release() {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      controller.abort();
      audio.removeEventListener("error", fail);
      audio.removeEventListener("play", checkSession);
      audio.removeEventListener("timeupdate", checkSession);
      document.removeEventListener("visibilitychange", checkSession);
      window.removeEventListener("pagehide", fail);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
    function fail() {
      if (!current()) return;
      release();
      setState({ status: "error" });
    }
    function checkSession() {
      if (isTablet()) {
        const left = tabletTimeLeft();
        if (document.hidden || !left || left.sessionMs <= 0 || left.idleMs <= 0) fail();
      }
      return current();
    }
    async function prepare() {
      try {
        if (!checkSession()) return;
        if (privateAudio) {
          setState({ status: "loading" });
          // 가장 큰 파일은 약 63MB. 본문을 받다가 멈추는 경우까지 제한한다.
          timeout = setTimeout(fail, 120000);
          const token = getSelfAccessToken();
          const blob = await fetchExamAudio(WORKER_ORIGIN, studentId, token, roundId, controller.signal);
          clearTimeout(timeout);
          if (!checkSession()) return;
          if (getSelfAccessToken() !== token) return fail();
          objectUrl = URL.createObjectURL(blob);
          audio.src = objectUrl;
        } else {
          if (!publicUrl) return fail();
          audio.src = publicUrl;
        }
        setState({ status: "ready", current: checkSession });
      } catch { fail(); }
    }
    audio.addEventListener("error", fail);
    window.addEventListener("pagehide", fail);
    if (isTablet()) {
      document.addEventListener("visibilitychange", checkSession);
      audio.addEventListener("play", checkSession);
      audio.addEventListener("timeupdate", checkSession);
    }
    prepare();
    return release;
  }, [audioRef, enabled, studentId, roundId, privateAudio, publicUrl, attempt]);

  return { ...state, retry: () => setAttempt(n => n + 1) };
}

export function AudioStatus({ source }) {
  if (source.status === "ready") return null;
  if (source.status === "loading") return <p role="status">듣기 파일을 준비하고 있어요…</p>;
  return <div role="alert" style={{ fontSize: 14, textAlign: "center", marginBottom: 12 }}>
    듣기 파일을 열 수 없어요. 연결을 확인해 주세요.<br />
    <button type="button" onClick={source.retry} style={{ minHeight: TAP, marginTop: 8, padding: "8px 16px",
      background: "#1C66A5", color: "#fff", font: "inherit", fontWeight: 700, border: 0, borderRadius: 10 }}>듣기 다시 시도</button>
  </div>;
}
