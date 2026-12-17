import {staffWindow, staffPath} from "../../core/tablet.js";
import {useState} from "react";
import {TAP, UI} from "../../theme/tokens.jsx";

// 교사 홈 응답과 일치하는 자기 계정만. 학생 열람 주소와 원장 마스터 키는 복사하지 않는다.
export function MyTeacherLink({auth,teacher}) {
  const [result,setResult] = useState("");
  if (!auth?.tid || !auth.tk || auth.master || String(teacher?.id) !== auth.tid) return null;
  const url = new URL("/", location.origin);
  url.searchParams.set("tid",auth.tid);
  url.searchParams.set("tk",auth.tk);
  async function copy() {
    setResult("");
    try {
      await navigator.clipboard.writeText(url.href);
      setResult("내 링크를 복사했어요. 다른 사람에게 보내지 마세요.");
    } catch {
      const box = document.createElement("textarea");
      try {
        box.value = url.href;
        box.style.cssText = "position:fixed;opacity:0;top:0;left:0";
        document.body.appendChild(box);
        box.select();
        if (!document.execCommand("copy")) throw new Error();
        setResult("내 링크를 복사했어요. 다른 사람에게 보내지 마세요.");
      } catch { setResult("복사가 차단됐어요. 브라우저의 복사 권한을 확인해 주세요."); }
      finally { box.remove(); }
    }
  }
  const style = {flex:1,minHeight:TAP,display:"flex",alignItems:"center",justifyContent:"center",
    borderRadius:12,border:0,color:UI.navy,background:"#e7effb",fontSize:14,fontWeight:750,
    textDecoration:"none",fontFamily:"inherit",cursor:"pointer"};
  return <section aria-label="내 선생님 앱" style={{marginBottom:14}}>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      <a style={style} href={staffWindow ? staffPath(url.searchParams) : url.href} rel="noopener noreferrer" target="_blank">내 계정으로 열기</a>
      <button type="button" onClick={copy} style={{...style,background:UI.navy,color:"#fff"}}>내 링크 복사</button>
    </div>
    <div role="status" style={{color:UI.sub,fontSize:12,marginTop:6}}>{result || "본인 기기에서만 사용하는 선생님 전용 링크예요."}</div>
  </section>;
}
