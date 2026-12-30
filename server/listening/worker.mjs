// maple-sync의 기존 본인 확인과 조건부 저장 함수를 사용한다. 학생앱에는 포함하지 않는다.
export async function listenProgress1230(request, env, cors) {
  // Project old clients back to their 0..2 schema. Never persist the projection.
  let current=false;
  const reply = (status, progress) => json({ success: status === 200, progress: !progress || current ? progress : {
    ...progress, records:Object.fromEntries(Object.entries(progress.records).map(([id,r])=>[id,{
      plays:Math.min(r.plays,2), seen:r.seen, done:r.done, ...(r.first && r.plays===1 && {first:r.first})
    }]))
  } }, status,
    { ...cors, "Cache-Control": "private, no-store" });
  if (!/^application\/json\b/i.test(request.headers.get("content-type") || "") ||
      Number(request.headers.get("content-length") || 0) > 262144) return reply(400);
  let body;
  try {
    const text = await request.text();
    if (text.length > 262144) return reply(400);
    body = JSON.parse(text);
  } catch { return reply(400); }
  const { studentId, t, examId, progress, action } = body || {};
  const sid = String(studentId ?? "");
  if (!bundleSidIsSafe(sid) || typeof t !== "string" || !t.trim() || t.length > 100) return reply(403);
  if (typeof examId !== "string" || !/^20\d\d-(?:0[1-9]|1[0-2])-g[123]$/.test(examId) ||
      !["sync", "update", "reset"].includes(action)) return reply(400);
  if (action === "reset") return reply(403);
  current = body.format === 2;
  const incoming = listenState(progress);
  if (!incoming) return reply(400);
  if (incoming.at) incoming.at = Math.min(incoming.at, Date.now());
  try {
    const student = await assertStudentSelfAccess(env, sid, t, { requireToken: true });
    if (!tabletEligible(student) || String(student.id) !== sid) return reply(403);
    const key = "listenProgress3_" + sid + ":" + examId;
    const result = await commitKv1224(env, [key], raw => {
      const old = raw[key] == null ? { epoch: 0, rev: 0, cursor: "", records: {} } : listenState(JSON.parse(raw[key]));
      if (!old) throw new Error("invalid stored progress");
      if (incoming.epoch > old.epoch || incoming.rev > old.rev) return { out: { status: 409, progress: old } };
      if (incoming.epoch < old.epoch) return { out: { status: 200, progress: old } };
      if (!current) {
        // Old tabs send the capped projection back. Retain their completed answers, not a duplicate count.
        for (const [id,row] of Object.entries(incoming.records)) {
          const prior=old.records[id];
          if (prior?.by) incoming.records[id]={...prior,seen:prior.seen||row.seen,done:prior.done||row.done};
        }
      }
      const next=mergeListening(old,incoming);
      if (!listenState(next) || JSON.stringify(next).length>250000) return {out:{status:400}};
      // A read or late upload cannot overwrite the latest actual play or answer check.
      const move=action==="update" && (current ? (incoming.at||0)>(old.at||0) :
        !old.at && incoming.rev===old.rev);
      if (!move) {
        next.cursor=old.cursor;
        if (old.at) next.at=old.at; else delete next.at;
      }
      if (JSON.stringify(next) === JSON.stringify(old)) return { out:{status:200,progress:old} };
      next.rev++;
      return { next: { [key]: next }, out: { status: 200, progress: next } };
    });
    return reply(result.status, result.progress);
  } catch (error) {
    return reply([400, 401, 403, 404].includes(error.status) ? 403 : 503);
  }
}
