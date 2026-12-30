// maple-sync의 기존 본인 확인과 조건부 저장 함수를 사용한다. 학생앱에는 포함하지 않는다.
export async function listenProgress1230(request, env, cors) {
  const reply = (status, progress) => json({ success: status === 200, progress }, status,
    { ...cors, "Cache-Control": "private, no-store" });
  if (!/^application\/json\b/i.test(request.headers.get("content-type") || "") ||
      Number(request.headers.get("content-length") || 0) > 32768) return reply(400);
  let body;
  try {
    const text = await request.text();
    if (text.length > 32768) return reply(400);
    body = JSON.parse(text);
  } catch { return reply(400); }
  const { studentId, t, examId, progress, action } = body || {};
  const sid = String(studentId ?? "");
  if (!bundleSidIsSafe(sid) || typeof t !== "string" || !t.trim() || t.length > 100) return reply(403);
  if (typeof examId !== "string" || !/^20\d\d-(?:0[1-9]|1[0-2])-g[123]$/.test(examId) ||
      !["sync", "update", "reset"].includes(action)) return reply(400);
  const incoming = listenState(progress);
  if (!incoming) return reply(400);
  try {
    const student = await assertStudentSelfAccess(env, sid, t, { requireToken: true });
    if (!tabletEligible(student) || String(student.id) !== sid) return reply(403);
    const key = "listenProgress3_" + sid + ":" + examId;
    const result = await commitKv1224(env, [key], raw => {
      const old = raw[key] == null ? { epoch: 0, rev: 0, cursor: "", records: {} } : listenState(JSON.parse(raw[key]));
      if (!old) throw new Error("invalid stored progress");
      const same = old.epoch === incoming.epoch && old.rev === incoming.rev;
      if (action === "reset" && !same) return { out: { status: 409, progress: old } };
      if (incoming.epoch > old.epoch || incoming.rev > old.rev) return { out: { status: 409, progress: old } };
      if (incoming.epoch < old.epoch) return { out: { status: 200, progress: old } };
      let next;
      if (action === "reset") {
        next = { epoch: old.epoch + 1, rev: old.rev, cursor: "", records: {} };
      } else {
        next = mergeListening(old, incoming);
        if (Object.keys(next.records).length > 256) return { out: { status: 400 } };
        // 조회나 오래된 기기에서 재전송된 위치는 최근 공부한 위치를 덮지 않는다.
        if (action !== "update" || !same) next.cursor = old.cursor;
        if (JSON.stringify(next) === JSON.stringify(old)) return { out: { status: 200, progress: old } };
      }
      next.rev++;
      return { next: { [key]: next }, out: { status: 200, progress: next } };
    });
    return reply(result.status, result.progress);
  } catch (error) {
    return reply([400, 401, 403, 404].includes(error.status) ? 403 : 503);
  }
}
