import { useState, useEffect } from "react";
import { isTablet, endTablet, tabletTimeLeft } from "../core/tablet.js";
import { IS_STAFF_VIEW } from "../core/auth.jsx";
import { MAX_W, TAB_BAR_H, TAP, UI } from "../theme/tokens.jsx";

// ═══ [103차수 09-08 디자인 개편 · 140차수 토스 스타일 1단계 · 141차수 탭 줄 아래로] 학생 화면 공통 틀 — 머리글 · 아래 탭 5개 · 더보기 ═══
// 계획서(01_IMPLEMENTATION_PLAN.md) 4·5·10절. 마스터 홈(MasterHome)은 이 틀을 쓰지 않는다. [178차수] 선생님 홈(TeacherHome)은 아래 탭 줄(StudentTabBar)을 같이 쓰고 머리글은 같은 모양으로 따로 그린다.
// 머리글(시안 D 모양): 왼쪽 = MP 로고 + 이름 + 학교학년 / 오른쪽 한 줄 = 흰색 둥근 [↻ 새로고침] 버튼 + 남색 둥근 [출석 QR] 버튼. 폭 390px에서도 꺾이지 않게 배치.
// [148차수] updateReady 가 켜지면 새로고침 단추가 빨간 점 달린 "업데이트!"로 바뀌고, 누르면 onUpdate(새 판 적용).
function TabletLeft(){
  const [remaining,show]=useState(tabletTimeLeft);
  useEffect(()=>{
    const timer=setInterval(()=>show(tabletTimeLeft()),1000);
    return ()=>clearInterval(timer);
  },[]);
  if(!remaining)return null;
  const secs=Math.ceil(remaining.sessionMs/1000);
  return <span style={{display:"block",fontSize:11,color:secs<=300?"#ffc5ad":"white",fontVariantNumeric:"tabular-nums"}}>
    남은 {Math.floor(secs/60)}:{String(secs%60).padStart(2,"0")}
  </span>;
}
export function StudentHeader({ home, staff, chatEntry, innerRef, student, attToken, onQr, refreshing, onRefresh, updateReady, onUpdate }) {
  const schoolLine = staff ? staff.detail : [student?.school, student?.grade].filter(Boolean).join(" ");
  return (
    <div ref={innerRef} data-student-header="" className={home ? "mh-header" : undefined} style={{
      position: "sticky", top: 0, zIndex: 9, background: home ? UI.card : UI.bg, color: UI.text,
      paddingTop: "calc(12px + env(safe-area-inset-top, 0px))", paddingBottom: 10,
      paddingLeft: "calc(16px + env(safe-area-inset-left, 0px))",
      paddingRight: "calc(16px + env(safe-area-inset-right, 0px))",
      boxShadow: "0 1px 0 rgba(15,23,42,.06)"
    }}>
      <style>{`@media(max-width:430px){[data-student-header] .mp-mark{display:none!important}}@media(max-width:370px){[data-student-header] .mp-refresh{display:none}[data-student-header] button[aria-label="새로고침"]{min-width:44px;justify-content:center}}`}</style>
      <div style={{ maxWidth: MAX_W, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>
          <span className="mp-mark" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 24, height: 20, borderRadius: 5, background: UI.navy, color: "#fff", fontSize: 12, fontWeight: 900, letterSpacing: -0.5, flexShrink: 0 }}>{home ? <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg> : "MP"}</span>
          <div style={{ minWidth: 0, lineHeight: 1.35 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: UI.navy, letterSpacing: -0.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{staff?.name || student?.name || ""}</div>
            {schoolLine && <div style={{ fontSize: 12, fontWeight: 600, color: UI.sub, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{schoolLine}</div>}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {chatEntry}
          {updateReady ? (
            <button type="button" onClick={onUpdate} aria-label="앱 업데이트 적용"
              style={{ position: "relative", flexShrink: 0, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 4, padding: "0 10px", minHeight: TAP, borderRadius: 12, border: `1.5px solid ${UI.blue}`, background: UI.blueBg, color: UI.blue, cursor: "pointer", fontSize: 12, fontWeight: 800, fontFamily: "inherit", animation: "mapleUpdPulse 1.6s ease-in-out infinite" }}>
              <style>{`@keyframes mapleUpdPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(36,102,217,0.35); } 50% { box-shadow: 0 0 0 6px rgba(36,102,217,0); } }`}</style>
              <span aria-hidden="true" style={{ fontSize: 13, lineHeight: 1 }}>🆕</span>
              <span>업데이트!</span>
              <span aria-hidden="true" style={{ position: "absolute", top: -4, right: -4, width: 10, height: 10, borderRadius: 5, background: "#E53935", border: "2px solid #fff" }} />
            </button>
          ) : (
          <button type="button" onClick={onRefresh} disabled={refreshing} aria-label="새로고침"
            style={{ flexShrink: 0, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 4, padding: "0 10px", minHeight: TAP, borderRadius: 12, border: `1px solid ${UI.line}`, background: "#fff", color: UI.sub, cursor: refreshing ? "default" : "pointer", fontSize: 12, fontWeight: 700, opacity: refreshing ? 0.65 : 1, fontFamily: "inherit" }}>
            <span aria-hidden="true" style={{ fontSize: 14, fontWeight: 800, color: UI.text, lineHeight: 1 }}>{refreshing ? "…" : "↻"}</span>
            <span className="mp-refresh">새로고침</span>
          </button>
          )}
          {/* [마스터·교사] 남의 화면에서 출석 QR을 띄워 잘못 찍히는 일이 없도록 숨긴다(원본 규칙 그대로). */}
          {staff ? staff.action : isTablet() ? (
            <button type="button" aria-label="사용 종료" onClick={endTablet} style={{minHeight:TAP,border:0,borderRadius:12,fontSize:14,fontWeight:800,padding:"0 14px",background:UI.navy,color:"#fff",cursor:"pointer"}}><span>사용 종료</span><TabletLeft/></button>
          ) : IS_STAFF_VIEW ? (
            <span style={{ flexShrink: 0, whiteSpace: "nowrap", fontSize: 12, fontWeight: 700, color: UI.dim, padding: "0 4px" }}>QR 숨김</span>
          ) : !attToken ? (
            <span style={{ flexShrink: 0, whiteSpace: "nowrap", fontSize: 12, fontWeight: 700, color: UI.warnFg, padding: "0 4px" }}>QR 없음·선생님께 문의</span>
          ) : (
            <button type="button" onClick={onQr} aria-label="출석 QR 열기"
              style={{ flexShrink: 0, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 5, padding: "0 11px", minHeight: TAP, borderRadius: 12, border: "none", background: UI.navy, color: "#fff", fontSize: 12, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}><path d="M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm8-2h3v3h-3v-3zm5 0h3v3h-3v-3zm-5 5h3v3h-3v-3zm5 0h3v3h-3v-3z"/></svg>
              <span>출석 QR</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
// [141차수] 탭 5개(홈·숙제·단어·강의·더보기) — 토스처럼 **화면 아래** 붙박이(position: fixed; bottom: 0). 아이폰 홈바 여백(safe-area-inset-bottom)만큼 아래를 더 띄운다.
//   본문이 탭 줄에 가리지 않게 App 본문 아래 여백도 TAB_BAR_H + safe-area 만큼 준다. 같은 폭, 옆으로 미는 방식 없음(계획서 4절).
//   [140차수] alert = 단어 숙제가 남아 있을 때 칸 전체를 칠하지 않고 글자 오른쪽 위에 작은 빨간 점(8px)만 찍는다. 선택된 탭은 남색 글씨 + 위쪽 짧은 남색 줄.
const tabIcons = {
  cal: "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1M7 17h1m3 0h1",
  voca: "M4 5h14v14H4zM7 3h14v13M7 15l3-7 3 7m-5-2h4M15 9h1m-1 3h1",
  students: "M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 21v-1a7 6 0 0 1 14 0v1M18 5a4 4 0 0 1 0 7m1 3q3 1 3 5",
  toeic: "M3 16v-5a9 9 0 0 1 18 0v5M3 12h4v8H5q-2 0-2-2Zm18 0h-4v8h2q2 0 2-2Z",
  home: "M3 10 12 3l9 7v10h-6v-6H9v6H3Z", tasks: "M16 5h3v16H5V5h3M9 3h6v4H9zM8 13l3 3 5-6",
  books: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  videos: "M3 5h18v14H3zM10 9l5 3-5 3Z", more: "M4 12h1m6.5 0h1M19 12h1"
};
export function TabIcon({name}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    aria-hidden="true" strokeLinecap="round" strokeLinejoin="round"><path d={tabIcons[name]}/></svg>;
}

export function StudentTabBar({ tabs, activeKey, onPick, alwaysShowIcons = false }) {
  const showIcons=alwaysShowIcons || activeKey==="home" || activeKey==="tasks";
  return (
    <div style={{ background: "#fff", borderTop: `1px solid ${UI.line}`, position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 10, paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className={showIcons?"mh-tabs":undefined} role="tablist" aria-label="메뉴" style={{ maxWidth: MAX_W, margin: "0 auto", display: "flex", height: TAB_BAR_H, boxSizing: "border-box" }}>
        {tabs.map((t) => {
          const on = activeKey === t.key;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => onPick(t.key)}
              style={{
                flex: "1 1 0", minWidth: 0, whiteSpace: "nowrap", textAlign: "center", padding: "0 2px", border: "none", cursor: "pointer", fontFamily: "inherit",
                background: "transparent", fontSize: 15,
                fontWeight: on ? 800 : 600,
                color: on ? UI.navy : UI.dim,
                borderTop: on ? `2.5px solid ${UI.navy}` : "2.5px solid transparent",
                boxSizing: "border-box", lineHeight: 1,
                display: "inline-flex", alignItems: "center", justifyContent: "center",
              }}>
              <span style={{ position: "relative", display: "inline-block" }}>
                {showIcons && <TabIcon name={t.key}/>}
                {t.label}
                {t.alert && (
                  <span aria-label="할 일 있음" style={{ position: "absolute", top: -3, right: -9, width: 8, height: 8, borderRadius: "50%", background: UI.warnFg }} />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
// 더보기 목록 — 작은 아이콘 + 제목 + 짧은 설명 + 오른쪽 화살표 (계획서 10절). 항목 내용은 App이 실제 데이터로 만들어 넘긴다.
export function MoreMenu({ chatEntry, groups, onPick }) {
  return (
    <div>
      <div style={{ fontSize: 20, fontWeight: 800, color: UI.text, margin: "2px 0 8px" }}>더보기</div>
      {chatEntry}
      {groups.map((g) => (
        <div key={g.title}>
          <div style={{ fontSize: 12, fontWeight: 800, color: UI.sub, margin: "14px 2px 6px" }}>{g.title}</div>
          <div style={{ background: UI.card, border: `1px solid ${UI.line}`, borderRadius: 14, overflow: "hidden" }}>
            {g.items.map((it, i) => (
              <button key={it.key} type="button" onClick={() => onPick(it.key)}
                style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", minHeight: 52, boxSizing: "border-box", border: "none", borderTop: i ? "1px solid #EEF1F5" : "none", background: "transparent", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
                <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 10, background: UI.blueBg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, flexShrink: 0 }}>{it.icon}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: UI.text }}>{it.title}</span>
                  {it.sub && <span style={{ display: "block", fontSize: 12.5, marginTop: 2, color: it.subTone === "warn" ? UI.warnFg : it.subTone === "ok" ? UI.okFg : UI.sub, fontWeight: it.subTone ? 700 : 500, lineHeight: 1.4 }}>{it.sub}</span>}
                </span>
                <span aria-hidden="true" style={{ color: "#B4BCC9", fontSize: 18, flexShrink: 0 }}>›</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
// 더보기 하위 화면의 공용 틀 — 위에 "‹ 더보기" 되돌아가기 + 제목. 안에는 기존 화면(달력·오답·모의고사·진도 등)을 그대로 넣는다.
export function MoreSubFrame({ title, onBack, children }) {
  return (
    <div>
      <button type="button" onClick={onBack} style={{ display: "inline-flex", alignItems: "center", gap: 3, border: "none", background: "transparent", padding: "4px 6px 4px 2px", minHeight: TAP, fontSize: 14, fontWeight: 700, color: UI.blue, cursor: "pointer", fontFamily: "inherit" }}>
        <span aria-hidden="true" style={{ fontSize: 17, lineHeight: 1 }}>‹</span> 더보기
      </button>
      {title && <div style={{ fontSize: 20, fontWeight: 800, color: UI.text, margin: "2px 0 12px" }}>{title}</div>}
      {children}
    </div>
  );
}
