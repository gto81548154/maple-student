import { useEffect, useState } from "react";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { fetchWithTimeout } from "../../core/net.jsx";
import { fileUrl } from "./files.mjs";

export function ListenEntry({ examId, onOpen, style }) {
  const [status, setStatus] = useState("checking");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    const url = fileUrl(WORKER_ORIGIN, examId, ".dictation.json");
    if (url) fetchWithTimeout(url, { method: "HEAD" })
      .then(r => {
        if (current) setStatus(r.ok ? "available" : r.status === 404 ? "missing" : "error");
      })
      .catch(() => { if (current) setStatus("error"); });
    return () => { current = false; };
  }, [examId, attempt]);
  if (status === "error") return <button type="button" style={style} onClick={() => {
    setStatus("checking");
    setAttempt(n => n + 1);
  }}>받아쓰기 자료를 확인하지 못했어요 · 다시 확인</button>;
  return status === "available" && <button type="button" style={{ ...style, fontSize: 15, fontWeight: 700, color: "#14783f" }}
    onClick={() => onOpen(examId)}>듣기 빈칸 받아쓰기</button>;
}
