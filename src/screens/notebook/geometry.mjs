// 종이 너비에 대한 지우개 반지름과 선 두께의 절반을 더한다.
export const REMOVE_RADIUS=.012;
export const strokeContactRadius=width=>REMOVE_RADIUS+width/2000;

export function distToSegmentSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return (px - x1) ** 2 + (py - y1) ** 2;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}
// Interpolate fast eraser moves between sampled pointer positions.
export function segmentsTouch(a,b,c,d,width,height,radius) {
  const aspect = height / width;
  function cross(p,q,r) { return (q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x); }
  if (cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0) return true;
  const distance = (p,q,r) => distToSegmentSq(p.x,p.y*aspect,q.x,q.y*aspect,r.x,r.y*aspect);
  // 화면 좌표를 비율로 바꿀 때 딱 맞닿은 경계가 반올림으로 빠지지 않게 한다.
  const tolerance=Number.EPSILON*Math.max(1,aspect);
  return Math.min(distance(a,c,d),distance(b,c,d),distance(c,a,b),distance(d,a,b)) <= (radius+tolerance)**2;
}

export function drawSmoothStroke(ctx, points) {
  if (!points.length) return;
  ctx.beginPath();
  if (points.length === 1) {
    ctx.arc(points[0].x, points[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i].x + points[i + 1].x) / 2;
    const my = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}
