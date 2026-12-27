// [250차수] 회차 화면 계산 — 문제지 번호 자리표(R2 toeic/sheet.json)와 음원 자리표(toeic/lc.json)로 "지금 몇 번"을 맞춘다.
//   sheet.json = { version, tests: { "v3-lc-01": [[쪽, 칸(0 왼쪽 · 1 오른쪽), 높이(천분율)] × 100] } }
export function toeicSheetOk(data) {
  const tests = data && data.version === 1 && data.tests;
  return !!tests && Object.keys(tests).length > 0 && Object.values(tests).every(t => Array.isArray(t) && t.length === 100
    && t.every(s => Array.isArray(s) && s.length === 3 && Number.isInteger(s[0]) && s[0] >= 1 && (s[1] === 0 || s[1] === 1) && s[2] >= 0 && s[2] <= 1000));
}
// 지금 나오는 문제(묶음)의 차례. 첫 문제 앞의 안내 말이면 -1.
export function unitAt(units, sec) {
  let at = -1;
  for (let i = 0; i < units.length && sec >= units[i][2] - .3; i++) at = i;
  return at;
}
export const unitOf = (units, n) => units.find(u => n >= u[0] && n < u[0] + u[1]);
export const partOf = n => (n < 7 ? 1 : n < 32 ? 2 : n < 71 ? 3 : 4);
// [252차수] 어디까지 들을지 — one: 그 문제만(파트3·4는 대화 하나에 문제가 셋) · part: 그 문제부터 그 파트 끝까지 · all: 끝까지
export const PLAY_MODES = ["one", "part", "all"];
export function playRange(units, mode, n) {
  const u = unitOf(units, n), p = partOf(n);
  if (mode === "one") return { from: u[2], to: u[3] };
  if (mode === "part") return { from: u[2], to: units.filter(x => partOf(x[0]) === p).pop()[3] };
  return { from: n === 1 ? 0 : u[2], to: Infinity };
}
export const unitName = u => (u[1] > 1 ? `${u[0]}~${u[0] + u[1] - 1}번` : `${u[0]}번`);
// 지난번 듣던 자리에서 이어 들을 초. 거의 안 들었거나 끝까지 들었으면 0(처음부터).
export const resumeAt = (sec, dur) => { const at = Number(sec) || 0; return at > 5 && dur > 0 && at < dur - 10 ? at : 0; };
// 답을 고른 뒤 넘어갈 번호. 듣는 중이면 지금 나오는 묶음 안에서만 넘어간다(다음 문제 소리가 나오면 저절로 옮겨 간다).
export function nextNumber(n, last, unit = null) {
  if (n >= last) return n;
  return unit && n + 1 >= unit[0] + unit[1] ? n : n + 1;
}
// 좁은 화면에서 처음 보여 줄 크기 — 두 단으로 된 쪽은 한 단씩 크게, 사진과 파트2는 한 쪽 그대로.
export function sheetZoom(section, n, width) {
  if (width >= 560) return 1;
  if (section === "lc") return n <= 31 ? 1 : COLUMN;
  return n <= 130 ? COLUMN : 1.6;
}
// 한 단(쪽 너비의 41%쯤)이 화면에 꽉 차는 크기와, 그때 왼쪽·오른쪽 단이 시작하는 자리
export const COLUMN = 2.3;
export const columnLeft = (col, view) => { const max = Math.max(0, view.pageW - view.boxW); return max < view.boxW * .4 ? 0 : Math.min(max, view.pageW * (col ? .495 : .065)); };
// 문제지 칸에서 그 번호가 보이게 옮길 자리. 단의 맨 위 문제면 위에 있는 그림이나 표까지 보이게 한다.
export function sheetScroll(spots, index, view) {
  const [page, col, y] = spots[index], top = y / 1000 * view.pageH, prev = spots[index - 1];
  const first = !prev || prev[0] !== page || prev[1] !== col;
  const up = first ? (top < view.boxH * .6 ? 0 : top - view.boxH * .55) : top - 14;
  return { top: Math.min(Math.max(0, view.pageH - view.boxH), Math.max(0, up)), left: columnLeft(col, view) };
}
