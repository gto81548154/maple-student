import {penTypes,penColors,samePen} from "./readerTools.mjs";

export function StrokeSample({pen}){
  const width=pen.width*(pen.type==="marker" ? .49 : 1);
  return <svg width="38" height="22" viewBox="0 0 38 22" aria-hidden="true">
    <path d="M4 14Q12 4 18 10T34 8" stroke={pen.color} strokeWidth={Math.min(13,width)}
      strokeLinecap="round" opacity={pen.type==="pencil" ? .68 : 1} fill="none"/>
  </svg>;
}
export function PenTray({pen,apply,favorites,keep,close}){
  const saved=favorites.some(p=>samePen(pen,p)),marker=pen.type==="marker";
  return <section className="nb-tray" aria-label="펜 설정">
    <div className="nb-tray-head"><strong>펜 설정</strong>
      <button type="button" disabled={!saved&&favorites.length>=8} aria-pressed={saved}
        onClick={()=>keep(saved?favorites.filter(p=>!samePen(pen,p)):[...favorites,pen])}>
        {saved?"★ 즐겨찾기 해제":favorites.length>=8?"즐겨찾기 8개":"☆ 즐겨찾기 추가"}
      </button>
      <button type="button" className="nb-primary" onClick={close}>완료</button></div>
    <div className="nb-presets">{Object.entries(penTypes).map(([type,s])=>
      <button key={type} aria-pressed={pen.type===type} type="button" onClick={()=>apply({type,color:s.color,width:s.width})}>
        <StrokeSample pen={{type,...s}}/>{s.label}</button>)}</div>
    <div className="nb-colors">{penColors.map((color,i)=><button key={color} aria-label={["검정","파랑","보라","빨강","주황","노랑","초록","청록"][i]}
      aria-pressed={pen.color===color} style={{"--swatch":color}} onClick={()=>apply({...pen,color})}/>)}</div>
    <label className="nb-width">굵기
      <input type="range" min={marker?6:1} max={marker?36:10} step={marker?1:.2} value={pen.width}
        onChange={e=>apply({...pen,width:Number(e.target.value)})}/>
      <output>{pen.width}</output><StrokeSample pen={pen}/>
    </label>
    {!!favorites.length&&<div className="nb-quick"><b>즐겨찾기</b>{favorites.map((p,i)=>
      <button type="button" key={i} aria-label={`즐겨찾기 ${i+1} ${penTypes[p.type].label}`} aria-pressed={samePen(p,pen)}
        onClick={()=>apply(p)}><StrokeSample pen={p}/></button>)}</div>}
  </section>;
}
