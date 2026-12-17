import { useEffect, useRef, useState } from "react";
import { isTablet } from "../core/tablet.js";

// <audio>와 PDF 새 창은 인증 헤더를 보낼 수 없다. 공용 창에서만 메모리 주소를 쓴다.
export function usePrivateFile() {
  const state = useRef({});
  function clear() {
    state.current.abort?.abort();
    if (state.current.src) URL.revokeObjectURL(state.current.src);
    state.current = {};
  }
  useEffect(() => clear, []);
  async function load(url) {
    clear();
    const abort = new AbortController();
    state.current.abort = abort;
    const result = await fetch(url,{signal:abort.signal,cache:"no-store"});
    if (!result.ok) throw new Error("자료를 열지 못했어요.");
    const blob = await result.blob();
    if (abort.signal.aborted) throw new DOMException("closed","AbortError");
    state.current.src = URL.createObjectURL(blob);
    return state.current.src;
  }
  return {clear,load};
}

export function useLessonAudio(url) {
  const [value,setValue] = useState(null);
  const file = usePrivateFile();
  useEffect(() => {
    if (!isTablet() || !url) return;
    file.load(url).then(src => setValue({url,src})).catch(err => {
      if (err.name !== "AbortError") setValue({url,failed:true});
    });
    return file.clear;
  },[url]);
  return !isTablet() ? {src:url} : value?.url === url ? value : {};
}

export function LessonPdf({url,style,children}) {
  const file = usePrivateFile();
  const [open,setOpen] = useState(false);
  const [src,setSrc] = useState("");
  const [failed,setFailed] = useState(false);
  const dialog = useRef(null);
  useEffect(() => { if (open) dialog.current.showModal(); },[open]);
  if (!isTablet()) return <a href={url} target="_blank" rel="noopener noreferrer" style={style}>{children}</a>;
  function close() { file.clear(); setOpen(false); setSrc(""); setFailed(false); }
  async function show() {
    setOpen(true);
    try { setSrc(await file.load(url)); }
    catch (err) { if (err.name !== "AbortError") setFailed(true); }
  }
  return <>
    <button type="button" onClick={show} style={style}>{children}</button>
    {open && <dialog ref={dialog} onCancel={close} aria-label={children}
      style={{border:0,borderRadius:14,padding:12,margin:"auto",width:"95vw",height:"92dvh"}}>
      <button type="button" onClick={close} style={{minHeight:44,width:"100%"}}>닫기</button>
      {src ? <iframe title={children} src={src} style={{width:"100%",height:"calc(100% - 48px)",border:0}}/> :
        <p role="status">{failed ? "자료를 열지 못했어요." : "자료를 불러오고 있어요."}</p>}
    </dialog>}
  </>;
}
