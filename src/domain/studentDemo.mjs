// 시연 전용. 학생 저장소·수업 기록·과제 계산에 넣지 않는다.
export const isTabletDemo=student=>student?.name==="태블릿테스트-가상고1"&&student.school==="고등학교"&&String(student.grade)==="1";

export const demoTasks={
  step1:"마더텅 빨간책 고1 1회 18~20번 풀기 → 정답의 근거에 밑줄 긋기\n리딩그라피 5권 01번 읽기 → 모르는 단어 3개를 단어장에 담기",
  step2:"워드마스터 수능 26개정 DAY 01 · 40개",
  step3:"1차-천일문 기본 UNIT 01 강의 보기 → 예문에서 주어와 동사 찾기\n2차-천일문 고등그래머 UNIT 01 → 문장의 기본 구조 정리하기",
  step4:"리딩그라피 5권 01번 본문노트 TEST 풀기\n단어장에 저장한 3개 뜻 쓰기 → 틀린 단어 다시 풀기",
  step5:"다음 수업에서 쓸 리딩그라피 5권 02번 본문노트 받기",
};

export const demoWords=[
  ["practical","실용적인, 실제적인","12-22"],["glove","장갑","12-22"],["character","성격, 등장인물","12-22"],
  ["occur","일어나다, 발생하다","11-26"],["success","성공","11-26"],["trial","시도, 시험","11-19"],
].map(([w,meaning,date])=>({w,means:[meaning],at:Date.parse("2026-"+date+"T15:00:00+09:00"),source:"예시"}));
