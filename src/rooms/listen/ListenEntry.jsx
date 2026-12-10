import { useEffect, useState } from "react";
import { WORKER_ORIGIN } from "../../core/config.jsx";
import { fileUrl } from "./files.mjs";

export function ListenEntry({ examId, onOpen, style }) {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const url = fileUrl(WORKER_ORIGIN, examId, ".dictation.json");
    if (url) fetch(url, { method: "HEAD", signal: controller.signal })
      .then(r => { if (!controller.signal.aborted) setAvailable(r.ok); })
      .catch(() => {});
    return () => controller.abort();
  }, [examId]);
  return available && <button type="button" style={{ ...style, fontSize: 15, fontWeight: 700, color: "#14783f" }}
    onClick={() => onOpen(examId)}>듣기 빈칸 받아쓰기</button>;
}
