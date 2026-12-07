// [194차수] 본문노트 쪽(InkPage)과 쪽 넘김 버튼만 따로 띄워 보는 시험 틀 — PDF 대신 빈 쪽을 준다.
import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { InkPage } from "../../../src/screens/notebook/InkPage.jsx";
import { TurnButton } from "../../../src/screens/notebook/Notebook.jsx";
import "../../../src/screens/notebook/notebook.css";

const doc = { numPages: 3, getPage: async () => ({
  getViewport: ({ scale }) => ({ width: 595 * scale, height: 842 * scale, convertToViewportPoint: (x, y) => [x, y] }),
  getTextContent: async () => ({ items: [], styles: {} }),
  render: () => ({ promise: Promise.resolve(), cancel() {} }),
}) };
function Room() {
  const [zoom, setZoom] = useState(100), [ink, setInk] = useState([]), [page, setPage] = useState(1);
  const scroll = useRef(null), penAt = useRef(-1e9);
  const tool = new URLSearchParams(location.search).get("tool") || "pen";
  const locked = tool !== "move" && tool !== "word";
  function scale(ratio, x, y) {
    const sc = scroll.current, paper = sc.firstElementChild, before = paper.getBoundingClientRect();
    const px = (x - before.left) / before.width, py = (y - before.top) / before.height;
    flushSync(() => setZoom(z => Math.min(275, Math.max(100, z * ratio))));
    const after = paper.getBoundingClientRect();
    sc.scrollLeft += after.left + after.width * px - x; sc.scrollTop += after.top + after.height * py - y;
  }
  const notePen = e => { if (e.pointerType === "pen" && (e.type !== "pointermove" || e.buttons)) penAt.current = e.timeStamp; };
  window.__state = () => ({ zoom: Math.round(zoom), ink: ink.length, page, left: scroll.current.scrollLeft, top: scroll.current.scrollTop });
  return <div className="nb-room" style={{ display: "flex", flexDirection: "column" }} onPointerDownCapture={notePen} onPointerMoveCapture={notePen} onPointerUpCapture={notePen}>
    <div className="nb-reader">
      <TurnButton className="nb-turn nb-prev" disabled={page === 1} onTurn={() => setPage(page - 1)} label="이전 쪽" icon="back" penAt={penAt} />
      <div className="nb-scroll" ref={scroll} data-locked={locked}>
        <InkPage key={page} doc={doc} page={page} ink={ink} tool={tool} locked={locked} append={item => setInk(list => [...list, { id: String(list.length), ...item }])}
          zoom={zoom} setZoom={scale} scrollRef={scroll} onTurn={setPage} onError={() => {}} onWord={() => {}} selectedBox={null} penAt={penAt} />
      </div>
      <TurnButton className="nb-turn nb-next" disabled={page === 3} onTurn={() => setPage(page + 1)} label="다음 쪽" icon="next" penAt={penAt} />
    </div>
  </div>;
}
createRoot(document.getElementById("root")).render(<Room />);
