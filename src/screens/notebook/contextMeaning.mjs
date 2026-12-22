// Use only the text already present on this PDF page. Positions are PDF points
// in a scale-1, top-left viewport. A matching spelling alone isn't a gloss.
const korean = /[가-힣]/;
const near = (a,b) => Math.abs(a-b)<1;
const right = r => r.x+r.w;
const middle = r => r.x+r.w/2;

function joinLine(parts) {
  return parts.map((r,i)=>(i && r.x-right(parts[i-1])>r.h*.21 ? " " : "")+r.text).join("").trim();
}

// Some lessons store Korean syllables in separate PDF text runs. Require the
// note to be directly above, centred on, and emitted with its own English run.
function glossAfter(rows,i) {
  const word=rows[i], first=rows[i+1];
  if(!first || first.h<word.h*.52 || first.h>word.h*.68 ||
     word.y-first.y<word.h || word.y-first.y>word.h*1.32)return "";
  const parts=[first];
  for(let j=i+2;j<rows.length;j++){
    const r=rows[j], gap=r.x-right(parts.at(-1));
    if(!near(first.y,r.y)||!near(first.h,r.h)||gap<-.6||gap>first.h*.65)break;
    parts.push(r);
  }
  if(Math.abs((first.x+right(parts.at(-1)))/2-middle(word))>2.3)return "";
  const label=joinLine(parts);
  if(/^(?:=|[①-⑳]|\d+번의\s)/.test(label))return "";
  if(!korean.test(label)||label.length>60||/→|가리키|관계대명사|동명사|선행사|주격|목적격|분사구문|수식어|^(주어|목적어|보어|동사|전치사|동격|접속사|관계사)$/.test(label))return "";
  return label;
}

// Some groups have a vocabulary list above them, e.g. "assets 자산" over
// "one of its greatest assets". Only the named word inherits that definition.
function glossHint(gloss,phrase,key) {
  if(!gloss)return null;
  const tags=[...gloss.matchAll(/\b([a-z]{2,})\b/gi)];
  if(!tags.length)return {gloss,phrase};
  const start=gloss.slice(0,tags[0].index).replace(/[·,; ]+$/,"");
  if(phrase&&korean.test(start))return {gloss:start,phrase};
  const idx=tags.findIndex(t=>t[1].toLowerCase()===key);
  if(idx<0)return null;
  const tag=tags[idx];
  const definition=gloss.slice(tag.index+tag[0].length,tags[idx+1]?.index).trim().replace(/[·,; ]+$/,"");
  return korean.test(definition)?{gloss:definition,phrase:""}:null;
}

function translation(block,last) {
  const below=block.filter(r=>r.h>=last.h*.685&&r.h<=last.h*.81&&r.x>=last.h*6.25&&r.y>last.y+last.h*1.8);
  const start=below.find(r=>r.x<=last.h*6.85&&r.y<last.y+last.h*2.45&&korean.test(r.text));
  if(!start)return "";
  const lines=[];
  let y=start.y;
  for(let i=0;i<4;i++){
    const line=below.filter(r=>near(r.y,y)&&near(r.h,start.h)).sort((a,b)=>a.x-b.x);
    lines.push(joinLine(line));
    const next=below.find(r=>r.x<=last.h*6.85&&Math.abs(r.h-start.h)<.3&&r.y-y>=start.h*1.3&&r.y-y<start.h*1.85&&korean.test(r.text));
    if(!next)break;
    y=next.y;
  }
  return lines.join(" ");
}

// An explicit expression such as "share A in common의 뜻" explains the
// expression, not every word in the space occupied by A.
function expressionFor(block,words) {
  const found=new Map();
  for(const r of block){
    if(!/의\s*뜻/.test(r.text)||r.h>10)continue;
    const row=block.filter(p=>near(p.y,r.y)&&p.x>=90).sort((a,b)=>a.x-b.x);
    const match=joinLine(row).match(/^([a-zA-Z' -]{2,55}?)\s*의\s*뜻\s*[:：]?\s*\(\s*([^()]{1,60})\s*\)/);
    if(!match||!korean.test(match[2]))continue;
    const phrase=match[1].trim(), terms=phrase.split(/\s+/);
    const head=terms[0].toLowerCase();
    if(terms.length<2||words.filter(w=>w===head).length!==1)continue;
    let pos=words.indexOf(head)+1, gap=false;
    for(const term of terms.slice(1)){
      if(/^[AB]$/.test(term)){gap=true;continue;}
      const j=words.indexOf(term.toLowerCase(),pos);
      if(j<0||j-pos>(gap?6:0)){pos=-1;break;}
      pos=j+1;gap=false;
    }
    if(pos>0)found.set(head,{phrase,gloss:match[2].trim()});
  }
  return found;
}

export function attachContext(boxes,rows,width,height) {
  const numbers=rows.filter(r=>r.x>=35&&r.x<66&&r.h>=14&&r.h<=18&&/^\d{1,3}$/.test(r.text)).sort((a,b)=>a.y-b.y);
  if(!numbers.length)return;
  const hits=boxes.map(box=>({box,x:middle(box)*width,y:(box.y+box.h*.9/1.15)*height}));
  for(const [i,num] of numbers.entries()){
    const stop=(numbers[i+1]?.y??height+20)-20;
    const block=rows.filter(r=>r.y>=num.y-20&&r.y<stop);
    // The compact editions scale the whole layout, including the number.
    const body=r=>Math.abs(r.h/num.h-.685)<.035&&/[A-Za-z]/.test(r.text);
    const english=block.filter(body).sort((a,b)=>a.y-b.y||a.x-b.x);
    if(!english.length||Math.abs(english[0].y-num.y)>6)continue;
    const text=translation(block,english.at(-1));
    const words=english.flatMap(r=>r.text.toLowerCase().match(/[a-z'-]+/g)||[]);
    const expressions=expressionFor(block,words);
    const seen=new Set(), repeated=new Set();
    for(const w of words){
      if(seen.has(w))repeated.add(w);
      seen.add(w);
    }
    for(const [j,r] of block.entries()){
      if(!body(r))continue;
      const gloss=glossAfter(block,j);
      const phrase=gloss&&/[a-z].*\s+[a-z]/i.test(r.text)?r.text.trim().replace(/[.,;!?]+$/,""):"";
      for(const hit of hits){
        if(!near(hit.y,r.y)||hit.x<r.x||hit.x>right(r))continue;
        const key=hit.box.text.toLowerCase();
        const hint=glossHint(gloss,phrase,key)||expressions.get(key);
        // Repeated words without their own annotation may have different senses.
        hit.box.context={...hint,translation:repeated.has(key)?"":text};
      }
    }
  }
}

function senses(meaning) {
  const out=[];
  let depth=0,part="";
  for(const c of meaning||""){
    if(c==="("||c==="[")depth++;
    if(c===")"||c==="]")depth=Math.max(0,depth-1);
    if(!depth&&/[,;，/]/.test(c)){if(part.trim())out.push(part.trim());part="";}
    else part+=c;
  }
  if(part.trim())out.push(part.trim());
  return [...new Set(out)];
}

function inTranslation(sense,text) {
  // Literal Korean roots only, with boundaries and a small set of endings.
  // Do not match short fragments inside unrelated words.
  const word=sense.replace(/^[~∼～]\s*/,"");
  if(!/^[가-힣]{2,12}$/.test(word))return false;
  const verb=word.endsWith("다"), stem=verb?word.slice(0,-1):word;
  if(stem.length===1&&!/^[끼입쓰먹읽듣찾잡신벗]$/.test(stem))return false;
  const tail=verb?"(?:다|고|는|게|면|며|지|어|었|은|을|기|도록|려|면서|거나|느|자|던)[가-힣]*":
    "(?:이|가|은|는|을|를|과|와|의|에|에서|에게|로|으로|만|도|들|들이|들을|이다|인|처럼|보다)?";
  return new RegExp("(^|[^가-힣])"+stem+tail+"(?=$|[^가-힣])").test(text);
}

export function contextMeaning(context,meaning,material) {
  if(!context||/(?:^|[-/])test(?:$|[-/])/i.test(material))return null;
  const options=senses(meaning);
  let first=context.gloss;
  if(!first&&context.translation&&options.length>1){
    const matched=options.filter(s=>inTranslation(s,context.translation));
    if(matched.length===1)first=matched[0];
  }
  if(!first)return null;
  return {first,phrase:context.phrase||"",other:options.filter(s=>s!==first).join(", "),
    save:context.phrase?meaning||"":first,fromNote:!!context.gloss};
}
