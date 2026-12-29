import {penColors} from "./readerTools.mjs";

const icons={
  home:"M3 11l9-8 9 8v10h-6v-7H9v7H3z",
  up:"m5 15 7-7 7 7",down:"m5 9 7 7 7-7",back:"m14 5-7 7 7 7",next:"m9 5 7 7-7 7",
  settings:"M4 7h4m5 0h7M4 17h8m5 0h3M8 7a2.4 2.4 0 1 0 4.8 0A2.4 2.4 0 1 0 8 7m4 10a2.4 2.4 0 1 0 4.8 0 2.4 2.4 0 1 0-4.8 0",
  word:"M4 14v-3a8 8 0 0 1 16 0v3M4 12h3v7H5a1 1 0 0 1-1-1Zm16 0h-3v7h2a1 1 0 0 0 1-1Z",
  book:"M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14",
  cloud:"M6 18a4.5 4.5 0 0 1-1-8.9A7 7 0 0 1 18.4 8 5 5 0 0 1 18 18H6ZM8.7 12.3l2.3 2.1 4.4-4.7",
  expand:"M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5",
  shrink:"M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5",
  erase:"M10.5 20h-4l-4-4a2 2 0 0 1 0-2.7L13.2 2.6a1.8 1.8 0 0 1 2.5 0l5.7 5.7a1.8 1.8 0 0 1 0 2.5L12 20H9M7 9l8 8m-4 3h10",
  undo:"M4 10h10c5 0 7 3 7 6 0 1.1-.3 2.3-1 3M10 4l-6 6 6 6",
  vertical:"M7 20V4L3 8m4-4 4 4m6-4v16l-4-4m4 4 4-4",
};
export function FingerIcon({on}){
  return <svg className="nb-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 13.5v-2.2c0-1.9-1.4-2.6-3-2.2-.5-1.6-2-2-3.3-1.3V4a1.7 1.7 0 0 0-3.4 0v9L8 10.8a1.5 1.5 0 0 0-2.2 2l4.1 5.4q1 1.3 3.1 1.3"/>
    <path d="M2 21q2-3 4-1t2.5.7"/>
    {on?<path d="m15 18 2.3 2.3 5-6" strokeWidth="2.4"/>:<path d="M2 2l20 20" strokeWidth="2.2"/>}
  </svg>;
}

export function ReaderIcon({name}) {
  return <svg className="nb-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]}/>
  </svg>;
}

function Nib({marker,color}) {
  return <svg className="nb-nib" aria-hidden="true" viewBox="0 0 26 36" strokeLinejoin="round" strokeLinecap="round" stroke="currentColor" strokeWidth="1.4">
    <path d={marker?"M6 34V16l3-5h8l3 5v18M6 16h14":"M8 34V15L13 4l5 11v19"} fill="white"/>
    <path d={marker?"M9 11V6l8-3v8ZM6 19h14v8H6z":"M8 16h10v5H8zM11 9l2-6 2 6Z"} fill={color}/>
  </svg>;
}

export const toolNames={move:"화면 이동",word:"단어 뜻",remove:"획 지우기",mask:"부분 지우기"};
const quickColors=[[0,"검정"],[1,"파랑"],[3,"빨강"],[6,"초록"]];

export function ReaderBar({tool,pen,choose,apply,eraser,tray,setTray,undo,compact,restore,regular,marker}) {
  const erasing=tool==="remove"||tool==="mask";
  const writing=tool==="pen",highlight=pen.type==="marker";
  function pick(p) { apply(p); setTray(false); }
  function settings() {
    apply(pen);
    setTray(tray==="pen"?false:"pen");
  }
  function switchPen(isMarker) {
    if(writing && isMarker===highlight)settings();
    else pick(isMarker?marker:regular);
  }
  return <nav className="nb-tools" aria-label="필기 도구" data-compact={compact}>
    {compact&&<button aria-label="제목 표시" onClick={restore}><ReaderIcon name="shrink"/></button>}
    <button aria-label="단어 뜻" aria-pressed={tool==="word"} onClick={()=>choose("word")}><ReaderIcon name="word"/><span>단어 뜻</span></button>
    <i className="nb-split"/>
    <button aria-label="펜" title="한 번 더 누르면 펜 설정" aria-pressed={writing&&!highlight} onClick={()=>switchPen(false)}>
      <Nib color={regular.color}/><span>펜</span><ReaderIcon name="down"/></button>
    <button aria-label="형광펜" aria-pressed={writing&&highlight} onClick={()=>switchPen(true)}>
      <Nib marker color={marker.color}/><span>형광펜</span></button>
    <div className="nb-erasers">
      <button aria-label={"지우개 · "+toolNames[eraser]} title={toolNames[eraser]} aria-pressed={erasing}
        onClick={()=>erasing?setTray(tray==="erase"?false:"erase"):choose(eraser)}>
        <ReaderIcon name="erase"/><span>{erasing?toolNames[eraser]:"지우개"}</span></button>
      <button aria-label="지우개 종류" aria-expanded={tray==="erase"} onClick={()=>setTray(tray==="erase"?false:"erase")}><ReaderIcon name="down"/></button>
    </div>
    <div className="nb-swatches">
      <i className="nb-split"/>
      {quickColors.map(([i,name])=><button key={name} aria-label={name+" 바로 쓰기"} aria-pressed={writing&&pen.color===penColors[i]}
        onClick={()=>pick({...pen,color:penColors[i]})}><i style={{"--color":penColors[i]}}/></button>)}
      <button className="nb-weight" aria-label="펜 굵기" title={"펜 굵기 "+pen.width} onClick={settings}>
        <i style={{height:Math.max(2,Math.min(12,pen.width))}}/><ReaderIcon name="down"/></button>
    </div>
    <i className="nb-split"/>
    <button disabled={!undo} aria-label="되돌리기" onClick={undo}><ReaderIcon name="undo"/><span>되돌리기</span></button>
    <button className="nb-settings" aria-label="펜 설정" title="펜 설정" aria-expanded={tray==="pen"} onClick={settings}><ReaderIcon name="settings"/></button>
  </nav>;
}

export function EraserTray({eraser,select,close}){
  return <section className="nb-tray nb-erase-tray" aria-label="지우개 선택">
    <div className="nb-tray-head"><strong>지우개</strong><button onClick={close}>닫기</button></div>
    {["remove","mask"].map(id=><button className="nb-erase-option" key={id} aria-label={toolNames[id]}
      aria-describedby={"nb-"+id+"-hint"} aria-pressed={id===eraser} onClick={()=>select(id)}>
      <b>{toolNames[id]}</b><span id={"nb-"+id+"-hint"}>{id==="remove"?"원이 닿은 선을 통째로 지워요.":"원이 지나간 부분만 지워요."}</span>
    </button>)}
  </section>;
}
