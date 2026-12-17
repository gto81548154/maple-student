import { useEffect, useRef, useState } from "react";

// 마플보카와 같은 재생기를 사용한다. 닫힌 화면의 요청이 뒤늦게 재생되지 않게 한다.
export function useWordVoice() {
  const [speechNote, setSpeechNote] = useState("");
  const cancel = useRef(null);
  useEffect(() => () => { cancel.current?.(); }, []);
  function stopVoice(message = "") {
    cancel.current?.();
    cancel.current = null;
    setSpeechNote(message);
  }
  function speak(text, rate) {
    stopVoice();
    if (!window.mapleVoice) return setSpeechNote("발음 기능을 불러오지 못했어요. 화면을 새로 열어 주세요.");
    cancel.current = window.mapleVoice.speak(text, setSpeechNote, rate);
  }
  return { speak, stopVoice, speechNote };
}
