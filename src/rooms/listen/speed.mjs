// 모의고사 듣기 빠르기 — 문제별 듣기와 스크립트 공부가 같이 쓴다. 이 기기가 기억한다.
export const SPEEDS = [[.8, "느리게"], [1, "보통"], [1.2, "빠르게"]];
const KEY = "maple_mock_question_speed";
export const loadSpeed = () => { try { const v = Number(localStorage.getItem(KEY)); return SPEEDS.some(s => s[0] === v) ? v : 1; } catch { return 1; } };
export const saveSpeed = v => { try { localStorage.setItem(KEY, String(v)); } catch { /* 이번에만 쓴다 */ } };
