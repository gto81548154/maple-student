import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { isTablet } from "../../core/tablet.js";
import { TAP, UI } from "../../theme/tokens.jsx";
import { COLUMN, columnLeft, sheetScroll, sheetZoom } from "../../domain/toeicSheet.mjs";

GlobalWorkerOptions.workerSrc = worker;
// [250차수] 문제지·해설을 앱 안에서 본다. 새 창으로 나가지 않아서 답 칸과 재생 단추가 늘 같이 보인다.
//   spots = 그 회차 번호 자리표(없으면 쪽만 넘겨 본다), go = { n, key } 그 번호로 옮기기(key가 바뀔 때마다 한 번)
const MAX_PIXELS = 13e6;
const step = { minWidth: TAP, minHeight: TAP, padding: "0 12px", border: `1px solid ${UI.line}`, borderRadius: 10, background: "#fff", color: UI.text, fontSize: 14, fontWeight: 800, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" };
export default function ToeicPaper({ url, label, section, firstNumber = 1, spots = null, go = null, firstPage = 1 }) {
  const box = useRef(null), sheet = useRef(null), want = useRef({ col: 0 });
  const [doc, setDoc] = useState(null), [failed, setFailed] = useState(false), [turn, setTurn] = useState(0);
  const [page, setPage] = useState(firstPage), [near, setNear] = useState(0), [scale, setScale] = useState(1);
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 }), [ratio, setRatio] = useState(1.38);
  const zoom = Math.min(4, Math.max(1, (near ? sheetZoom(section, near, boxSize.w) : boxSize.w && boxSize.w < 560 ? COLUMN : 1) * scale));
  const pageW = Math.round(boxSize.w * zoom), pageH = Math.round(pageW * ratio);
  useEffect(() => {
    const abort = new AbortController();
    let task = null;
    setDoc(null); setFailed(false);
    fetch(url, { signal: abort.signal, ...(isTablet() ? { cache: "no-store" } : {}) }).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .then(data => { task = getDocument({ data, isEvalSupported: false }); return task.promise; })
      .then(d => { if (!abort.signal.aborted) setDoc(d); }).catch(e => { if (!abort.signal.aborted && e.name !== "AbortError") setFailed(true); });
    return () => { abort.abort(); task?.destroy(); };
  }, [url, turn]);
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return undefined;
    const read = () => { if (node.clientWidth) setBoxSize(s => (s.w === node.clientWidth && s.h === node.clientHeight ? s : { w: node.clientWidth, h: node.clientHeight })); };
    read();
    const watch = new ResizeObserver(read); watch.observe(node);
    return () => watch.disconnect();
  }, []);
  // 그 번호로 옮기기
  useEffect(() => {
    if (!go) return;
    setNear(go.n);
    const spot = spots?.[go.n - firstNumber];
    if (!spot) return;
    want.current = { n: go.n }; setPage(spot[0]);
    // 같은 쪽 안에서 옮길 때는 다시 그리지 않으므로 여기서 바로 옮긴다.
    if (spot[0] === page) requestAnimationFrame(settle);
  }, [go?.key, spots]);   // eslint-disable-line react-hooks/exhaustive-deps
  const view = useRef({}); view.current = { boxW: boxSize.w, boxH: boxSize.h, pageW, pageH };
  function settle() {
    const w = want.current, node = box.current;
    if (!w || !node || !view.current.pageW) return;
    node.scrollTo(w.n ? sheetScroll(spots, w.n - firstNumber, view.current) : { left: columnLeft(w.col, view.current), top: 0 });
  }
  useLayoutEffect(settle, [page, pageW, pageH]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 쪽 그리기 — 새 그림이 다 되면 바꿔 끼워 깜빡이지 않게 한다.
  useEffect(() => {
    if (!doc || !pageW) return undefined;
    let dead = false, task = null;
    (async () => {
      try {
        const p = await doc.getPage(Math.min(page, doc.numPages));
        if (dead) return;
        const base = p.getViewport({ scale: 1 }), h = base.height / base.width;
        setRatio(h);
        const dense = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(MAX_PIXELS / (pageW * pageW * h)));
        const vp = p.getViewport({ scale: pageW * dense / base.width }), canvas = document.createElement("canvas");
        canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
        canvas.style.cssText = "display:block;width:100%;height:100%";
        canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", `${label} ${page}쪽`);
        task = p.render({ canvasContext: canvas.getContext("2d"), viewport: vp });
        await task.promise;
        if (!dead) sheet.current?.replaceChildren(canvas);
      } catch (e) { if (!dead && e?.name !== "RenderingCancelledException") setFailed(true); }
    })();
    return () => { dead = true; task?.cancel(); };
  }, [doc, page, pageW]);   // eslint-disable-line react-hooks/exhaustive-deps
  const total = doc?.numPages || 0;
  const turnTo = (n, col) => { want.current = { col }; setPage(n); };
  const wide = columnLeft(1, view.current) > 0, onRight = () => box.current.scrollLeft > pageW * .28, toColumn = col => box.current.scrollTo({ left: columnLeft(col, view.current), top: 0 });
  // 크게 볼 때는 왼쪽 단 → 오른쪽 단 → 다음 쪽 차례로 넘어간다.
  const next = () => { if (wide && !onRight()) toColumn(1); else if (page < total) turnTo(page + 1, 0); };
  const back = () => { if (wide && onRight()) toColumn(0); else if (page > 1) turnTo(page - 1, wide ? 1 : 0); };
  const resize = by => { const b = box.current, at = { left: b.scrollLeft / b.scrollWidth, top: b.scrollTop / b.scrollHeight }; want.current = null; setScale(s => Math.min(3, Math.max(.4, s * by))); requestAnimationFrame(() => requestAnimationFrame(() => b.scrollTo({ left: at.left * b.scrollWidth, top: at.top * b.scrollHeight }))); };
  return <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
    <div ref={box} data-paper style={{ flex: 1, minHeight: 0, overflow: "auto", background: "#dfe3ea", WebkitOverflowScrolling: "touch" }}>
      {failed ? <div role="alert" style={{ padding: 34, textAlign: "center", fontSize: 14, color: UI.sub }}><p style={{ marginBottom: 12 }}>{label}를 불러오지 못했어요.</p><button onClick={() => setTurn(n => n + 1)} style={step}>다시 불러오기</button></div>
        : <div ref={sheet} style={{ width: pageW || "100%", height: pageH || 300, background: "#fff" }}/>}
      {!doc && !failed && <div role="status" style={{ position: "absolute", left: 0, right: 0, marginTop: -200, textAlign: "center", fontSize: 14, color: UI.sub }}>{label}를 불러오는 중이에요...</div>}
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", background: "#fff", borderTop: `1px solid ${UI.line}` }}>
      <button onClick={back} disabled={!doc} aria-label="앞쪽" style={step}>‹ 앞</button>
      <span aria-live="polite" style={{ flex: 1, textAlign: "center", fontSize: 13, fontWeight: 700, color: UI.sub }}>{total ? `${page} / ${total}쪽` : ""}</span>
      <button onClick={() => resize(1 / 1.25)} disabled={!doc || zoom <= 1} aria-label="작게" style={{ ...step, opacity: zoom <= 1 ? .4 : 1 }}>－</button>
      <button onClick={() => resize(1.25)} disabled={!doc || zoom >= 4} aria-label="크게" style={{ ...step, opacity: zoom >= 4 ? .4 : 1 }}>＋</button>
      <button onClick={next} disabled={!doc} aria-label="다음 쪽" style={step}>다음 ›</button>
    </div>
  </div>;
}
