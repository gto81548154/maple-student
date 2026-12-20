// 창이 열려 있는 동안만 유지한다. 원본 UA, 주소, 예외 메시지는 전송하지 않는다.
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
