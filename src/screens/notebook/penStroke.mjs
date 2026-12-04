// [328차수] PDF 수업실 펜 — 그은 점을 매끄럽게 다듬는 곳(화면과 상관없는 계산만).
//   마우스는 1칸(1px) 단위로만 움직이고 손목으로 그어서, 그대로 이으면 선이 계단처럼 울퉁불퉁하고 떨린다.
//   ① 선이 마우스를 조금 뒤에서 따라오게 해서(따라오는 길이만큼) 손떨림·계단을 편다.
//   ② 너무 촘촘한 점(화면에서 1.5px 안쪽)은 건너뛰어 곡선이 오글오글하지 않게 한다.
//   ③ 손을 뗄 때는 마지막 실제 위치까지 이어 선이 마우스를 뗀 자리에서 끝나게 한다.
// [403차수] 마우스도 "움직인 거리" 기준으로 다듬는다(원장은 마우스로 필기한다 — 402차수는 펜·터치만 바꿔서 마우스는 그대로였다).
//   전에는 마우스를 빨리 움직이면 다듬기가 아예 안 걸려서(한 번에 7px 넘으면 그대로) 보통 빠르기로 쓴 글씨는 떨림이 그대로 남았다.
//   지금은 빠르든 느리든 같은 길이만큼 고르게 펴진다. 점이 촘촘하든 듬성하든 결과가 같다.

export const PEN_MIN_STEP_PX = 1.5;      // 화면에서 이만큼도 안 움직인 점은 건너뜀
// 따라오는 길이(화면 px). 크게 하면 더 매끄럽지만 선이 마우스보다 조금 더 늦게 오고 작은 글씨 모서리가 둥글어진다.
export const PEN_MOUSE_SMOOTH_PX = 4;    // 마우스 — 손목으로 그어 떨림이 커서 더 세게
export const PEN_STYLUS_SMOOTH_PX = 2;   // 펜·손가락([402차수])
export const penSmoothLength = pointerType => (pointerType === "pen" || pointerType === "touch" ? PEN_STYLUS_SMOOTH_PX : PEN_MOUSE_SMOOTH_PX);

// 한 번에 움직인 거리(화면 px) → 따라가는 정도(0~1). 1px 두 번 = 2px 한 번이 되게 만든 식.
export function penFollow(distPx, lengthPx = PEN_MOUSE_SMOOTH_PX) {
  const d = Number(distPx) || 0;
  return d <= 0 ? 0 : 1 - Math.exp(-d / lengthPx);
}

// 획 하나를 받는 거름망. start = 누른 자리(그림 좌표), scale = 화면 px ÷ 그림 좌표(확대하면 커짐).
//   add(점) — 마우스가 지나간 점(버려지던 사이 점 포함)을 하나씩 넣는다.
//   tip()   — 지금 그릴 때 선 끝에 잠깐 붙일 점(아직 목록에 안 들어간 다듬은 점).
//   finish() — 손을 뗄 때. 마지막 실제 위치까지 이은 최종 점 목록.
//   pointerType — "pen"·"touch"면 조금 약하게(2px), 그 밖(마우스)은 조금 세게(4px) 다듬는다.
export function createPenFilter(start, scale = 1, pointerType = "mouse") {
  const length = penSmoothLength(pointerType);
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const minStep = PEN_MIN_STEP_PX / s;
  const points = [{ x: start.x, y: start.y }];
  let smooth = { x: start.x, y: start.y };
  let raw = { x: start.x, y: start.y };
  const far = (a, b, limit) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 >= limit * limit;
  return {
    points,
    add(p) {
      // [403차수] 따라가는 정도는 "마우스가 방금 움직인 거리"로 정한다. 전에는 "선 끝에서 마우스까지 거리"로 정해서,
      //   선이 조금만 뒤처져도 금방 따라붙어 다듬기가 거의 풀려 버렸다(떨림이 그대로 남음).
      const moved = Math.hypot(p.x - raw.x, p.y - raw.y) * s;
      raw = { x: p.x, y: p.y };
      const dx = raw.x - smooth.x, dy = raw.y - smooth.y;
      const k = penFollow(moved, length);
      smooth = { x: smooth.x + dx * k, y: smooth.y + dy * k };
      if (far(smooth, points[points.length - 1], minStep)) points.push(smooth);
    },
    tip() {
      const last = points[points.length - 1];
      return last.x === smooth.x && last.y === smooth.y ? null : smooth;
    },
    finish() {
      if (far(raw, points[points.length - 1], minStep / 3)) points.push(raw);
      return points;
    },
  };
}

// 마우스 이벤트 하나에서 그 사이에 지나간 점을 모두 꺼낸다(브라우저가 화면 한 번에 하나로 묶어 버리던 점까지).
export function pointerSamples(event) {
  const native = event?.nativeEvent || event;
  let list = null;
  try { list = typeof native?.getCoalescedEvents === "function" ? native.getCoalescedEvents() : null; } catch (_) { list = null; }
  return list && list.length ? list : [native];
}
