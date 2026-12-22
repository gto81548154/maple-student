import {useRef, useSyncExternalStore} from "react";
import {getInstall, requestInstall, subscribeInstall} from "../core/install.mjs";
import {IS_IOS_UA, IS_KAKAO_UA, IS_MOBILE_UA, isPwaStandalone, openOutsideKakao} from "../core/pwa.jsx";
import {UI, TAP} from "../theme/tokens.jsx";

export function InstallButton({settings=false}) {
  const dialog = useRef(null);
  const {installed, event, busy} = useSyncExternalStore(subscribeInstall, getInstall);
  if (installed || isPwaStandalone()) {
    return settings ? <div style={{marginTop:10, color:UI.okFg}}>홈 화면에 추가됨</div> : null;
  }
  const steps = IS_KAKAO_UA ? ["먼저 "+(IS_IOS_UA?"Safari":"기본 브라우저")+"에서 학생앱을 열어 주세요.", "새로고침 옆의 ‘홈 화면에 추가’를 눌러 주세요."]
    : IS_IOS_UA ? ["Safari에서 공유 버튼(□ 위에 ↑)을 누르세요.", "‘홈 화면에 추가’를 고른 뒤 ‘추가’를 누르세요."]
    : IS_MOBILE_UA ? ["Chrome 오른쪽 위의 메뉴(⋮)를 누르세요.", "‘홈 화면에 추가’를 고르고 ‘설치’ 또는 ‘바로가기 만들기’를 누르세요."]
    : ["Chrome이나 Edge 주소창 오른쪽의 설치 아이콘을 누르세요.", "아이콘이 없으면 브라우저 메뉴에서 ‘앱 설치’ 또는 ‘바로가기 만들기’를 선택하세요."];
  function open() {
    if (!event || IS_KAKAO_UA) dialog.current.showModal();
    else requestInstall().catch(() => dialog.current?.showModal());
  }
  const button = {background:UI.navy, color:"white", fontFamily:"inherit", fontSize:15, fontWeight:800,
    border:0, borderRadius:12, minHeight:TAP, padding:"0 15px", cursor:"pointer"};
  return <>
    <style>{`.mp-install{display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap}
      .mp-add-guide::backdrop{background:rgba(15,23,42,.42)}
      @media(max-width:540px){[data-student-header] .mp-install .mp-long{display:none}}
      @media(max-width:410px){
        [data-student-header] .mp-install{flex-direction:column;gap:1px;padding:2px 5px!important;min-width:48px;font-size:11px!important}
        [data-student-header] button[aria-label="출석 QR 열기"],[data-student-header] button[aria-label="사용 종료"]{padding:0 7px!important}}
      @media(max-width:345px){[data-student-header] .mp-install span{display:none}
        [data-student-header] .mp-install{min-width:44px}}
    `}</style>
    <button type="button" aria-label="홈 화면에 추가" title="홈 화면에 추가" disabled={busy} onClick={open}
      className="mp-install" style={settings ? {...button,marginTop:10} :
        {...button,padding:"0 10px",fontSize:12,color:UI.blue,background:UI.blueBg,border:"1px solid "+UI.line}}>
      <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        <path d="M3 11l9-8 9 8M5 10v10h8m5-6v7m-3.5-3.5h7"/>
      </svg>
      <span>홈<span className="mp-long"> 화면에</span> 추가</span>
    </button>
    <dialog className="mp-add-guide" ref={dialog} aria-label="홈 화면에 추가하는 방법"
      style={{margin:"auto",padding:22,width:"min(380px, 90vw)",boxSizing:"border-box",border:0,borderRadius:20,color:UI.navy,background:"white",textAlign:"left",whiteSpace:"normal"}}>
      <strong style={{fontSize:20}}>홈 화면에 추가</strong>
      <ol style={{paddingLeft:22,lineHeight:1.6,fontSize:15,wordBreak:"keep-all"}}>
        {steps.map(step => <li key={step} style={{marginBottom:10}}>{step}</li>)}
      </ol>
      {IS_KAKAO_UA && <button type="button" style={{...button,width:"100%",marginBottom:10}} onClick={openOutsideKakao}>브라우저로 열기</button>}
      <button type="button" style={{...button,width:"100%",background:UI.blue}} onClick={()=>dialog.current.close()}>닫기</button>
    </dialog>
  </>;
}
