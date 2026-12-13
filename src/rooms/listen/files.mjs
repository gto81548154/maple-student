export function fileUrl(origin, examId, extension) {
  if (!/^[a-z0-9_-]+$/i.test(examId || "")) return null;
  return origin + "/files/mock-audio/" + examId + extension;
}
