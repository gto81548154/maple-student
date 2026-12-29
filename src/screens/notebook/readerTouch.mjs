import { wordAt } from "./wordSpeech.mjs";

// 모두 화면의 CSS 픽셀이다. 필기·지우개·가리개와 펜 잠금의 두 손가락 기준은 유지한다.
export const readingTool = tool => tool === "move" || tool === "word";

export function isPalm(e, tool) {
  return Math.max(e.width || 0, e.height || 0) > (readingTool(tool) ? 90 : 60);
}

export function withinTap(start, e) {
  const distance = Math.hypot(e.clientX - start.x, e.clientY - start.y);
  return distance <= (e.pointerType === "touch" ? 12 : 7);
}

export function tappedWord(boxes, rect, start, e) {
  const {left, top, width, height} = rect;
  if (!(width > 0 && height > 0)) return null;
  if (e.pointerType !== "touch") {
    return wordAt(boxes, (e.clientX-left)/width, (e.clientY-top)/height, 1/width, 1/height);
  }
  // 손을 뗄 때 옆 글자 쪽으로 흔들려도 처음 누른 글자가 우선이다.
  const x = (start.x-left)/width, y = (start.y-top)/height;
  const direct = wordAt(boxes, x, y);
  if (direct || !boxes?.length) return direct;
  // 긴 낱말은 중심이 멀 수 있으므로 가장 가까운 테두리로 고른다.
  let best = null, distance = Infinity;
  for (const box of boxes) {
    const dx = Math.max(box.x-x, 0, x-(box.x+box.w))*width;
    const dy = Math.max(box.y-y, 0, y-(box.y+box.h))*height;
    const gap = Math.hypot(dx, dy);
    if (gap <= 4 + 1e-9 && gap < distance) {
      distance = gap;
      best = box;
    }
  }
  return best;
}
