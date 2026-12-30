// 원문은 파일로 남기지 않고 최신 활성판과 대조한 뒤 메모리에서만 조립한다.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

export const label = "마플싱커 1230 듣기 복습 기록 동기화";
export const baseline = "72192a0a81ce8d57a552a5e5d5a9cbc2b614b3aee6bcabeb6fe9704b62a0ace9";
export function addListening(source) {
  const marker = '      if (request.method === "POST" && path === "/mock/rounds") {';
  const current = "마플싱커 1229 설문 팝업과 홈 띠 짧은 글";
  if (createHash("sha256").update(source).digest("hex") !== baseline ||
      source.split(marker).length !== 2 || source.split(current).length !== 2 ||
      /\/listen\/progress|listenProgress3_|function (?:listenState|mergeListening|listenProgress1230)\b/.test(source))
    throw new Error("서버 기준판 변경 또는 경로 중복");
  const load = path => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n").replace(/^export /gm, "");
  const route = '      if (request.method === "POST" && path === "/listen/progress") {\n' +
    '        return await listenProgress1230(request, env, corsHeaders);\n      }\n';
  return source.replace(current, label).replace(marker, route + marker) +
    "\n" + load("../../src/rooms/listen/progressSync.mjs") + "\n" + load("./worker.mjs") + "\n";
}
