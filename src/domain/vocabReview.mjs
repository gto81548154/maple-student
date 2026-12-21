// 홈·더보기·월별 TEST의 복습 대상은 같다. 비어 있는 항목은 화면에서만 건너뛴다.
export function isReviewWord(w) {
  return !!w && (w.status || "active") === "active" &&
    Array.isArray(w.correctAnswers) && w.correctAnswers.length > 0;
}
