export const penTypes = {
  ball: {label:"볼펜",color:"#185196",width:2.8},
  brush:{label:"붓펜",color:"#18283b",width:5},
  pencil:{label:"연필",color:"#475569",width:2},
  marker:{label:"형광펜",color:"#ffca28",width:22},
};
export const penColors=["#18283b","#185196","#7c4ccc","#d33c45","#e65b13","#ffca28","#169860","#12abb0"];
export const defaultPen={type:"ball",color:"#185196",width:2.8};
export const samePen=(a,b)=>a.type===b.type&&a.color===b.color&&a.width===b.width;
export function validPen(p) {
  return !!p && Object.hasOwn(penTypes,p.type)&&/^#[a-f0-9]{6}$/i.test(p.color)&&
    Number.isFinite(p.width)&&p.width>=1&&p.width<=36;
}

export function readTools(student){
  const key="maple:reader-tools:"+student;
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key));}catch{}
  return {key,direction:saved?.direction==="horizontal"?"horizontal":"vertical",
    pen:validPen(saved?.pen)?saved.pen:defaultPen,
    favorites:Array.isArray(saved?.favorites)?saved.favorites.filter(validPen).slice(0,8):[]};
}

export const clampedZoom=z=>Math.max(25,Math.min(275,z));
export function arrowStep(event){
  if(event.defaultPrevented||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||
    event.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName))return 0;
  if(event.key==="ArrowDown"||event.key==="ArrowRight")return 1;
  if(event.key==="ArrowUp"||event.key==="ArrowLeft")return -1;
  return 0;
}

// 표지의 큰 로고와 이름 칸은 남겨 두고 정규커리 제목부터 보여 준다.
// PDF에 따라 한글이 낱자로 나뉘므로 같은 줄의 글자를 합친다.
export function coverStart(items,view){
  let line="",lastY=-1;
  for(const item of items.slice(0,100)){
    if(!item.str?.trim()||!item.transform)continue;
    const y=view.convertToViewportPoint(item.transform[4],item.transform[5])[1];
    if(Math.abs(y-lastY)>4)line="";
    lastY=y;
    line+=item.str.replace(/[\s·ㆍ]/g,"");
    if((line.includes("마플영어정규커리")||line.includes("정규커리독해"))&&y>view.height*.17&&y<view.height*.65)
      return Math.max(0,(y-Math.abs(item.height||16)-12)/view.height);
  }
  return 0;
}

export async function pageLayout(doc) {
  const first=await doc.getPage(1),view=first.getViewport({scale:1});
  const content=await first.getTextContent().catch(()=>null);
  const start=coverStart(content?.items||[],view);
  const ratio=view.width/view.height;
  const ratios=Array(doc.numPages).fill(ratio);
  if(doc.numPages<=24)await Promise.all(ratios.map(async(_,i)=>{
    if(!i)return;
    const v=(await doc.getPage(i+1)).getViewport({scale:1});
    ratios[i]=v.width/v.height;
  }));
  return {start,ratios};
}
