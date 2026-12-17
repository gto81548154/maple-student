// 원장앱·학생앱 공통. 마플싱커는 기존 7칸 번호를 전송한다. 원본은 그대로 둔다.
export const LEVEL_NAMES = ["스타터", "베이직", "에센셜", "프라임", "마스터"];
const FROM_SEVEN = [0, 1, 1, 2, 3, 4, 4, 5];
export const fiveLevel = value => FROM_SEVEN[Number(value)] || 0;
export const levelLabel = n => n >= 1 && n <= LEVEL_NAMES.length ? n + "단계 " + LEVEL_NAMES[n-1] : "서랍";
