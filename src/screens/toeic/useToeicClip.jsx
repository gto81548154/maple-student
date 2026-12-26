import { useEffect, useRef, useState } from "react";
import { isTablet } from "../../core/tablet.js";
import { parseToeicId, toeicFileUrl } from "../../domain/toeic.jsx";
import { usePrivateFile } from "../../ui/TabletFiles.jsx";

// [249차수] 회차 음원에서 정한 자리(from~to초)만 튼다. 문제가 바뀌어도 같은 회차면 음원을 다시 받지 않는다.
//   play는 누른 그 자리에서 바로 불러야 한다 — 아이폰은 손가락으로 누른 순간이 아니면 소리를 막는다.
const STOP = { clip: "", at: 0, playing: false, loading: false, ended: false, error: "" };
export function useToeicClip() {
  const el = useRef(null), seg = useRef(null), src = useRef(""), turn = useRef(0), file = usePrivateFile();
  const [state, setState] = useState(STOP);
  const patch = next => setState(s => ({ ...s, ...next }));
  const play = async (test, from, to, clip = "") => {
    const a = el.current, my = ++turn.current;
    if (!a) return;
    seg.current = { from, to };
    setState({ ...STOP, clip, loading: true });
    try {
      if (src.current !== test) {
        const p = parseToeicId(test), url = toeicFileUrl(p.v, "lc", p.nn, "mp3");
        a.pause();
        const ready = isTablet() ? await file.load(url) : url;
        if (my !== turn.current) return;
        a.src = ready; src.current = test;
      }
      a.currentTime = from;
      await a.play();
      if (my === turn.current) patch({ playing: !a.paused, loading: false });
    } catch (e) {
      if (my !== turn.current || e.name === "AbortError") return;
      if (e.name !== "NotAllowedError") src.current = "";   // 못 받은 음원은 다음에 누를 때 다시 받는다
      patch({ loading: false, playing: false, error: e.name === "NotAllowedError" ? "소리를 들으려면 ▶ 다시 듣기를 눌러 주세요." : "소리를 불러오지 못했어요. 인터넷을 확인하고 다시 들어 주세요." });
    }
  };
  const stop = () => { turn.current++; seg.current = null; el.current?.pause(); setState(STOP); };
  const toggle = () => { const a = el.current; if (!a || !seg.current) return; if (a.paused) a.play().catch(() => {}); else a.pause(); };
  useEffect(() => () => { turn.current++; el.current?.pause(); }, []);
  const element = <audio ref={el} preload="metadata" style={{ display: "none" }}
    onLoadedMetadata={e => { const s = seg.current; if (s && Math.abs(e.currentTarget.currentTime - s.from) > .5) e.currentTarget.currentTime = s.from; }}
    onPlaying={() => patch({ playing: true, loading: false, error: "" })}
    onPause={() => patch({ playing: false })}
    onError={() => { if (!src.current) return; src.current = ""; patch({ loading: false, playing: false, error: "소리를 불러오지 못했어요. 인터넷을 확인하고 다시 들어 주세요." }); }}
    onTimeUpdate={e => {
      const a = e.currentTarget, s = seg.current;
      if (!s || a.seeking || a.currentTime < s.from - .5) return;
      if (a.currentTime >= s.to) { a.pause(); patch({ at: 1, playing: false, ended: true }); return; }
      patch({ at: Math.max(0, (a.currentTime - s.from) / (s.to - s.from)), ended: false });
    }}/>;
  return { ...state, play, stop, toggle, element };
}
