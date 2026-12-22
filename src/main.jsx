import './core/install.mjs';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { enterStudentWindow } from './core/studentWindow.js';

const root = ReactDOM.createRoot(document.getElementById("root"));
function notice(reason) {
  const message = {
    staffClosed:"선생님 전용 창을 다시 열어 주세요",
    closed:"태블릿 연결이 끝났어요",
    expired:"이미 사용했거나 만료된 QR이에요",
    offline:"연결을 확인할 수 없어요",
    loading:"태블릿에 연결하고 있어요"
  }[reason];
  root.render(<main style={{margin:"22vh auto",padding:28,textAlign:"center",color:"#172d50",lineHeight:1.7}}>
    <strong style={{fontSize:20}}>{message}</strong>
    {reason === "staffClosed" ? <p>개인 기기에서 계정관리의 ‘열기’를 이용해 주세요.</p> : reason === "offline" ? <p>인터넷 연결을 확인하고 <button onClick={()=>location.reload()}>다시 열기</button></p> : reason !== "loading" && <p style={{marginTop:10,color:"#526780"}}>휴대폰 학생앱에서 ‘태블릿에서 열기’를 눌러<br/>새 QR을 찍어 주세요.</p>}
  </main>);
}

async function start() {
  const { prepareWindow } = await import("./core/tablet.js");
  if (new URLSearchParams(location.search).has("tablet")) notice("loading");
  const reason = await prepareWindow();
  if (reason) return notice(reason);
  // 인증 모듈은 import할 때 기존 링크를 복원하므로 반드시 연결을 먼저 확정한다.
  const {default:App} = await import("./App");
  root.render(<App />);
  return true;
}
enterStudentWindow(root, start).catch(() => notice("offline"));
