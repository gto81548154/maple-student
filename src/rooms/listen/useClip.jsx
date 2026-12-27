import { useCallback, useLayoutEffect, useRef, useState } from "react";

// 한 회차의 audio 하나를 계속 쓴다. 멈춘 뒤 도착하는 이전 play() 응답은 버린다.
export function useClip(record) {
  const audioRef = useRef(null);
  const active = useRef(null);
  const frame = useRef(0);
  const lastPress = useRef(-Infinity);
  const [phase, setPhase] = useState("idle");
  const [error, setError] = useState("");

  const stop = useCallback(() => {
    if (active.current?.pending) lastPress.current = -Infinity;
    active.current = null;
    cancelAnimationFrame(frame.current);
    audioRef.current?.pause();
    setPhase("idle");
  }, []);

  useLayoutEffect(() => {
    const audio = audioRef.current;
    function hide() { if (document.hidden) stop(); }
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      active.current = null;
      cancelAnimationFrame(frame.current);
      audio?.pause();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
    };
  }, [stop]);

  function fail() {
    if (!active.current) return;
    stop();
    lastPress.current = -Infinity;
    setError("소리를 재생할 수 없어요. 연결을 확인하고 다시 들어 주세요.");
  }

  // free = 정답을 본 뒤라 횟수를 세지 않는다
  function play(sentence, { plays, free, rate }, current) {
    const audio = audioRef.current;
    const now = performance.now();
    if (!audio || !current() || (!free && plays >= 2) || now - lastPress.current < 350 || active.current?.pending) return;
    lastPress.current = now;
    stop();
    setError("");
    const clip = { sentence, pending: true, left: 3 };
    active.current = clip;
    setPhase("starting");
    function checkEnd() {
      if (active.current !== clip) return;
      // 자리 옮기기를 무시하는 폰에서 앞부분이 통째로 나오지 않게 다시 옮기고, 그래도 안 되면 멈춘다.
      if (!audio.seeking && audio.currentTime < sentence.start - 1) {
        if (clip.left-- > 0) audio.currentTime = sentence.start;
        else return fail();
      }
      if (audio.currentTime >= sentence.end || audio.ended) stop();
      else frame.current = requestAnimationFrame(checkEnd);
    }
    try {
      audio.currentTime = sentence.start;
      audio.playbackRate = rate;
      // 아이폰에서도 play()를 누름 처리 안에서 바로 부른다.
      audio.play().then(async () => {
        if (active.current !== clip) return;
        if (!current() || audio.paused || audio.error) return stop();
        checkEnd();
        const counted = free || await record(sentence.id, "play");
        if (active.current !== clip) return;
        clip.pending = false;
        if (counted) setPhase("playing");
        else stop();
      }).catch(() => { if (active.current === clip) fail(); });
    } catch { fail(); }
  }

  function onMetadata() {
    if (active.current) audioRef.current.currentTime = active.current.sentence.start;
  }

  function leaveSentence() {
    stop();
    lastPress.current = -Infinity;
    setError("");
  }
  return { audioRef, phase, error, play, stop, fail, onMetadata, leaveSentence };
}
