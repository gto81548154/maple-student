import {createPortal} from "react-dom";
import {useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore} from "react";
import {getInstall, requestInstall, setHomeAdded, subscribeInstall} from "../core/install.mjs";
import {IS_IOS_UA, IS_KAKAO_UA, IS_MOBILE_UA, isPwaStandalone, openOutsideKakao} from "../core/pwa.jsx";
import {isTablet} from "../core/tablet.js";
import {UI, TAP} from "../theme/tokens.jsx";

const button = {background:UI.navy, color:"white", fontFamily:"inherit", fontSize:15, fontWeight:800,
  border:0, borderRadius:12, minHeight:TAP, padding:"0 15px", cursor:"pointer"};

function instructions() {
  if (IS_KAKAO_UA) return [
    "카카오톡에서는 바로 추가할 수 없어요. 아래 ‘브라우저로 열기’를 눌러 주세요.",
    "열리지 않으면 카카오톡 메뉴에서 ‘다른 브라우저로 열기’를 선택하세요.",
    (IS_IOS_UA?"Safari":"Chrome")+"에서 학생앱을 열고 ‘홈 추가’를 다시 누르세요."
  ];
  if (IS_IOS_UA) return [
    "Safari에서 공유 버튼(상자 위 화살표)을 누르세요. 보이지 않으면 페이지 메뉴에서 ‘공유’를 선택하세요.",
    "‘홈 화면에 추가’를 누르세요. 목록에 없으면 맨 아래 ‘동작 편집’에서 추가하세요.",
    "‘웹 앱으로 열기’가 보이면 켜고 ‘추가’를 누르세요."
  ];
  if (IS_MOBILE_UA) return [
    "Chrome에서 오른쪽 위 더보기(⋮)를 누르세요.",
    "‘설치 및 바로가기 만들기’에서 ‘설치’를 누르세요.",
    "대신 ‘홈 화면에 추가’가 보이면 그 메뉴에서 ‘설치’ 또는 ‘바로가기 만들기’를 선택하세요."
  ];
  return [
    "Chrome이나 Edge 주소창 오른쪽의 설치 아이콘을 누르세요.",
    "아이콘이 없으면 브라우저 메뉴에서 ‘앱 설치’ 또는 ‘바로가기 만들기’를 선택하세요."
  ];
}

function InstallGuide({close, allowConfirm}) {
  const box = useRef(null);
  const [fallback,setFallback] = useState(false);
  useLayoutEffect(() => {
    const node = box.current;
    const trigger = document.activeElement;
    if (!fallback) {
      try {
        if (!node.open) node.showModal();
        if (node.open) return () => { if (node.open) node.close(); };
      } catch { /* 대화상자를 열 수 없는 브라우저는 일반 화면에 안내한다. */ }
      setFallback(true);
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.focus();
    return () => {
      document.body.style.overflow = prev;
      trigger?.focus?.();
    };
  }, [fallback]);

  function handleKey(e) {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    if (e.key !== "Tab") return;
    const actions = box.current.querySelectorAll("button");
    const first = actions[0], last = actions[actions.length-1];
    if (e.shiftKey && (e.target === first || e.target === box.current)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && e.target === last) {
      e.preventDefault(); first.focus();
    }
  }
  const attrs = {ref:box,className:"mp-add-guide","aria-label":"홈 화면에 추가하는 방법",
    style:{margin:"auto",padding:22,width:"90vw",maxWidth:380,maxHeight:"85vh",overflowY:"auto",overscrollBehavior:"contain",
      boxSizing:"border-box",border:0,borderRadius:20,color:UI.navy,background:UI.card,textAlign:"left",whiteSpace:"normal"}};
  const body = <>
    <strong style={{fontSize:20}}>홈 화면에 추가</strong>
    <ol style={{margin:"16px 0",paddingLeft:22,lineHeight:1.6,fontSize:15,wordBreak:"keep-all",overflowWrap:"anywhere"}}>
      {instructions().map(step => <li key={step} style={{marginBottom:10}}>{step}</li>)}
    </ol>
    {IS_KAKAO_UA && <button type="button" style={{...button,width:"100%",marginBottom:10}} onClick={openOutsideKakao}>브라우저로 열기</button>}
    <button type="button" style={{...button,width:"100%",background:UI.blue}} onClick={close}>닫기</button>
    {allowConfirm && !IS_KAKAO_UA && <button type="button" style={{...button,marginTop:6,width:"100%",background:UI.blueBg,color:UI.blue}}
      onClick={()=>{close();setHomeAdded(true, true);}}>이미 추가했어요</button>}
  </>;
  return createPortal(fallback
    ? <div style={{position:"fixed",inset:0,zIndex:2147483646,display:"flex",background:"rgba(15,23,42,.42)"}}>
        <div {...attrs} tabIndex={-1} role="dialog" aria-modal="true" onKeyDown={handleKey}>{body}</div>
      </div>
    : <dialog {...attrs} onCancel={e=>{e.preventDefault();close();}}>{body}</dialog>,document.body);
}

export function InstallButton({settings=false}) {
  const {installed, event, busy} = useSyncExternalStore(subscribeInstall, getInstall);
  const [showGuide,setShowGuide] = useState(false);
  const standalone = isPwaStandalone();
  useEffect(() => {
    if (standalone && !getInstall().installed) setHomeAdded(true);
  }, [standalone]);
  useEffect(() => {
    if (installed || standalone) setShowGuide(false);
  }, [standalone, installed]);
  if (standalone || installed) {
    if (!settings) return null;
    return standalone ? <div style={{marginTop:10,color:UI.okFg}}>홈 화면에서 실행 중이에요.</div> :
      <div style={{marginTop:10,fontSize:14,color:UI.text}}>
        홈 추가 버튼을 숨겼어요. 아이콘을 지웠다면 다시 표시할 수 있어요.
        <button type="button" style={{...button,marginTop:10,background:UI.blueBg,color:UI.blue}}
          onClick={()=>setHomeAdded(false)}>홈 추가 버튼 다시 표시</button>
      </div>;
  }
  function open() {
    if (!event || IS_KAKAO_UA) setShowGuide(true);
    else requestInstall().catch(()=>setShowGuide(true));
  }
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
    {showGuide && <InstallGuide close={()=>setShowGuide(false)} allowConfirm={!isTablet()}/>}
  </>;
}
