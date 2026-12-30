// Apply only to the reviewed server. Keep all non-listening code byte-identical.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
export const label = "마플싱커 1230 무제한 듣기와 문장별 누적 횟수";
export const baseline = "a3d4dfd4c8876c04674a8c8312d9236b40911676f54f5acb3c230e847c912c83";
export function apply(source) {
  const old="마플싱커 1230 단어 채점 검수와 묶음 이름 연동";
  const start=source.indexOf("// 기기와 서버에서 같은 규칙");
  const end=source.indexOf("// Only the vocabulary OCR",start);
  if (createHash("sha256").update(source).digest("hex")!==baseline || source.split(old).length!==2 ||
      start<0 || end<0 || !source.slice(start,end).includes("async function listenProgress1230"))
    throw Error("186판과 다릅니다. 듣기와 채점 코드를 다시 대조하세요.");
  const load = path => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n").replace(/^export /gm, "");
  return source.slice(0,start).replace(old,label) + load("../../src/rooms/listen/progressSync.mjs") +
    "\n" + load("./worker.mjs") + "\n" + source.slice(end);
}
