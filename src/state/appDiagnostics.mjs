// 창이 열려 있는 동안만 유지한다. 원본 UA, 주소, 예외 메시지는 전송하지 않는다.
// 이 창의 최근 결과만 표시한다. 주소, 개인별 열쇠, 학생 이름은 넣지 않는다.
export function signalReport(previous,code,at=Date.now()){
  const reasons={link:"본인 연결을 확인해 주세요",config:"앱 버전 정보가 없습니다",browser:"다른 브라우저에서 열어 주세요",
    waiting:"첫 보고 대기 중",network:"인터넷 연결을 확인해 주세요",timeout:"응답 대기 시간 초과",format:"서버 응답을 확인할 수 없어요",
    200:"정상",400:"보고 형식 확인 필요",403:"본인 연결 또는 재원 상태 확인 필요",405:"보고 방식 확인 필요",
    429:"잠시 후 다시 시도",503:"서버 처리 지연"};
  const status=Number.isInteger(code)&&code>=100&&code<=599?code:null;
  return {at,lastOK:status===200?at:previous?.lastOK||null,status,
    message:Object.hasOwn(reasons,code)?reasons[code]:"응답 확인 필요"};
}

let issue = "checking";
export function updateIssue(code) { issue = code; }

export function diagnosticInfo(win, shared = false, interrupted = false) {
  try {
    const nav = win.navigator;
    const ua = nav.userAgent || "";
    const os = /iPhone|iPod/i.test(ua) ? "iphone" :
      /iPad/i.test(ua) || (/Macintosh/i.test(ua) && nav.maxTouchPoints > 1) ? "ipad" :
      /Android/i.test(ua) ? "android" : "other";
    const home = !!(nav.standalone || win.matchMedia?.("(display-mode: standalone)")?.matches);
    const client = /KAKAOTALK/i.test(ua) ? "kakao" : /SamsungBrowser/i.test(ua) ? "samsung" :
      /Edg(A|iOS)?\/|OPR\/|NAVER|; wv\)/i.test(ua) ? "other" :
      /CriOS\/|Chrome\//i.test(ua) ? "chrome" : /Safari\//i.test(ua) ? "safari" : "other";
    return {client,os,home,issue:shared ? "shared" : issue,interrupted};
  } catch { return undefined; }
}
