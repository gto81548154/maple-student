// 홈·더보기·월별 TEST의 연습 대상이다. 주간 경고는 별도로 구분한다. 비어 있는 항목은 화면에서만 건너뛴다.
export function isReviewWord(w) {
  return !!w && (w.status || "active") === "active" &&
    Array.isArray(w.correctAnswers) && w.correctAnswers.length > 0;
}

// 선생님이 수업 중 담은 단어는 즉시 연습할 수 있지만 주간 기한은 없다.
export function isWeeklyReviewWord(w) {
  return isReviewWord(w) && w.saveSource !== "classroom";
}
