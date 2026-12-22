// [402차수] PDF 수업실 "낱말 발음 듣기" — 화면 없이도 시험할 수 있는 계산만 모은 곳.
//   ① PDF 쪽의 글자 정보(글 조각 목록)에서 영어 낱말과 그 자리(쪽 크기를 1로 본 비율)를 뽑는다.
//   ② 누른 자리에 어떤 낱말이 있는지 찾는다.
//   낱말 = 영어 글자 묶음. don't · well-known처럼 사이에 ' 나 - 가 낀 것은 한 낱말로 본다.
//   앞뒤에 붙은 쉼표·마침표·따옴표·괄호, 한글·숫자는 낱말에 넣지 않는다.

import {plainLatin} from "../../domain/english.mjs";

const WORD_RE = /[A-Za-z]+(?:['’\-][A-Za-z]+)*/g;

// 글에서 영어 낱말을 차례로 꺼낸다 → [{ text, start, end }] (start·end는 글 안의 자리)
export function englishWordsIn(str) {
  const out = [];
  const s = String(str ?? "");
  // 외래 지명과 인명도 한 번에 누를 수 있도록 글자 위치는 유지하고 발음 기호만 접어 본다.
  // 일부 PDF는 줄을 바꾸는 붙임표를 제어 문자로 내보낸다. 복합어의 나머지 붙임표가 있을 때만 잇는다.
  const latin = plainLatin(s).replace(/\b([a-z]+(?:-[a-z]+)+)\u0002(?=[a-z])/gi,"$1-")
    .replace(/([a-z])\u0002(?=[a-z]+-[a-z])/gi,"$1-");
  WORD_RE.lastIndex = 0;
  let m;
  while ((m = WORD_RE.exec(latin))) {
    const start=m.index;
    let end=WORD_RE.lastIndex;
    // 교재의 favo(u)rable, analytic(al), dis(as)sociate 같은 영미식 병기.
    const optional=latin[end]==="(" && latin.slice(end).match(/^\((u|al|as)\)([a-z]*)/);
    if(optional && /^(?:unfavo|favo|labo|colo|neighbo|behavio|analytic|periodic|dis)$/i.test(m[0])){
      end+=optional[0].length;
      WORD_RE.lastIndex=end;
      out.push({text:m[0]+optional[1]+optional[2],start,end});
    }else out.push({text:s.slice(start,end).replace(/\u0002/g,"-"),start,end});
  }
  return out;
}

// 읽어 줄 글 — 둥근 따옴표(’)는 곧은 것(')으로 바꾼다.
export const speakableWord = text => String(text ?? "").replace(/’/g, "'");

// 글자 폭을 잴 도구가 없을 때 쓰는 어림 폭(좁은 글자·넓은 글자를 대충 구분)
function roughWidth(str) {
  let w = 0;
  for (const ch of str) {
    if (/[iljtfI.,;:'’!|()\[\] ]/.test(ch)) w += 0.5;
    else if (/[mwMW@]/.test(ch)) w += 1.5;
    else if (/[A-Z0-9]/.test(ch)) w += 1.2;
    else if (ch.charCodeAt(0) > 0x2e80) w += 1.8;   // 한글·한자
    else w += 1;
  }
  return w;
}

// PDF 글 조각 목록 → 낱말 상자 목록.
//   items   — pdf.js getTextContent().items ({ str, transform:[a,b,c,d,e,f], width, height })
//   toView  — (x, y) → [화면 x, 화면 y] (배율 1 기준). pdf.js viewport.convertToViewportPoint
//   viewW·viewH — 배율 1일 때 쪽의 너비·높이
//   measure — (글, 조각) → 폭. 낱말이 조각 안 어디쯤인지 비율로 잡는 데만 쓴다(없으면 어림 폭). 조각을 같이 주는 것은 글꼴 종류(명조·고딕·타자기체)에 맞춰 재라고.
//   돌려주는 상자: { text, x, y, w, h } — 모두 쪽 크기에 대한 비율(0~1)
export function wordBoxesFromTextItems(items, { toView, viewW, viewH, measure = roughWidth } = {}) {
  if (!Array.isArray(items) || typeof toView !== "function" || !(viewW > 0) || !(viewH > 0)) return [];
  const boxes = [];
  let prev = null;   // 바로 앞 조각의 마지막 낱말(조각 끝에 닿아 있을 때만) — 한 낱말이 두 조각으로 쪼개진 것을 잇는다
  for (const item of items) {
    const str = typeof item?.str === "string" ? item.str : "";
    const t = item?.transform;
    if (!str || !Array.isArray(t) || t.length < 6) { if (item?.hasEOL) prev = null; continue; }
    const [a, b, c, d, e, f] = t.map(Number);
    const ux = Math.hypot(a, b), vy = Math.hypot(c, d);
    const width = Number(item.width) || 0;
    const height = Number(item.height) || vy || ux;
    if (!(width > 0) || !(height > 0) || !(ux > 0)) { prev = null; continue; }
    const dir = { x: a / ux, y: b / ux };                                   // 글이 나아가는 쪽
    const up = vy > 0 ? { x: c / vy, y: d / vy } : { x: -dir.y, y: dir.x };  // 글자 위쪽
    const total = measure(str, item) || 1;
    const words = englishWordsIn(str);
    let first = true, last = null;
    for (const word of words) {
      const from = width * (measure(str.slice(0, word.start), item) / total);
      const to = width * (measure(str.slice(0, word.end), item) / total);
      // 글자 아래로 내려가는 꼬리(g·y)와 위 여백까지 덮게 조금 넉넉히
      const corners = [[from, -0.25 * height], [to, -0.25 * height], [from, 0.9 * height], [to, 0.9 * height]].map(([along, rise]) =>
        toView(e + dir.x * along + up.x * rise, f + dir.y * along + up.y * rise));
      const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
      const box = { text: word.text, x: Math.min(...xs) / viewW, y: Math.min(...ys) / viewH, w: (Math.max(...xs) - Math.min(...xs)) / viewW, h: (Math.max(...ys) - Math.min(...ys)) / viewH };
      // 앞 조각 끝 낱말과 이 조각 첫 낱말이 빈칸 없이 딱 붙어 있으면 한 낱말로 잇는다(글꼴 사정으로 쪼개 넣은 PDF)
      if (first && prev && word.start === 0 && sameLine(prev, box) && gapBetween(prev, box) <= Math.max(prev.h, box.h) * 0.12 * (viewH / viewW)) {
        const x2 = Math.max(prev.x + prev.w, box.x + box.w), y2 = Math.max(prev.y + prev.h, box.y + box.h);
        prev.text += box.text;
        prev.x = Math.min(prev.x, box.x); prev.y = Math.min(prev.y, box.y);
        prev.w = x2 - prev.x; prev.h = y2 - prev.y;
        last = word.end === str.length ? prev : null;
      } else {
        boxes.push(box);
        last = word.end === str.length ? box : null;
      }
      first = false;
    }
    // 낱말이 없는 조각(빈칸·쉼표·한글)이 사이에 끼면 잇지 않는다. 줄이 끝나도 잇지 않는다.
    prev = item.hasEOL ? null : (words.length ? last : null);
  }
  return boxes;
}

const sameLine = (p, q) => Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) > Math.min(p.h, q.h) * 0.6;
const gapBetween = (p, q) => Math.abs(q.x - (p.x + p.w));

// 누른 자리(쪽 크기에 대한 비율)에 있는 낱말. padX·padY = 살짝 빗나가도 잡아 주는 여유(비율).
//   여러 개가 걸리면 가운데가 가장 가까운 낱말.
export function wordAt(boxes, nx, ny, padX = 0, padY = 0) {
  if (!Array.isArray(boxes)) return null;
  let best = null, bestDist = Infinity;
  for (const box of boxes) {
    if (nx < box.x - padX || nx > box.x + box.w + padX || ny < box.y - padY || ny > box.y + box.h + padY) continue;
    const dist = Math.hypot(nx - (box.x + box.w / 2), (ny - (box.y + box.h / 2)) * 3);   // 세로로 빗나간 것을 더 크게 본다(윗줄·아랫줄과 헷갈리지 않게)
    if (dist < bestDist) { best = box; bestDist = dist; }
  }
  return best;
}

// 나란히 놓인 쪽들(두 쪽 보기) 가운데 누른 자리가 속한 쪽과, 그 쪽 안에서의 비율 자리.
//   parts — [{ left, width, height }] (화면 px) · x, y — 종이 왼쪽 위에서 잰 화면 px
export function locateInParts(parts, x, y) {
  if (!Array.isArray(parts)) return null;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!(p?.width > 0) || !(p?.height > 0)) continue;
    if (x >= p.left && x <= p.left + p.width && y >= 0 && y <= p.height) return { index: i, nx: (x - p.left) / p.width, ny: y / p.height };
  }
  return null;
}
