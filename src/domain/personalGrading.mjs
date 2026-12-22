// public/voca.html의 한글 뜻 채점 규칙. tests/personalWords.test.mjs에서 같은지 확인한다.
const ENDINGS = ['하다','되다','스러운','스럽다','적인','있는','시키다','하게','히','한','된','함','됨'];
function norm(s){
  return (s||'').normalize('NFC').toLowerCase()
    .replace(/\([^)]*\)/g,'').replace(/\[[^\]]*\]/g,'')
    .replace(/[()\[\]]/g,'')          // 잔여 낱개 괄호 문자도 제거 (M0 §4.4)
    .replace(/[\s~·ㆍ,.…'’"-]/g,'').replace(/^[을를]+/,'');
}
function stems(s){
  const n = norm(s), out = new Set([n]);
  for (const e of ENDINGS)
    if (n.endsWith(e) && n.length - e.length >= 2) out.add(n.slice(0, -e.length));
  return out;
}
/* [173차수] 정답 글에 괄호·대괄호가 있을 때, 그 부분을 풀어 쓴 답도 정답으로 본다.
 *   "(영화를) 상영하다" → "영화를 상영하다"도 정답   (전에는 괄호 안을 지운 "상영하다"만 정답)
 *   "허락[허가]하다"    → "허가하다"도 정답          (대괄호 = 바로 앞 낱말을 바꿔 끼운 말)
 *   "~에 대한"          → "대한"도 정답              (맨 앞 "~에" 같은 자리 표시는 안 써도 된다) */
function keyForms(m){
  const out = new Set([m]);
  const s = String(m || '');
  if (/[()]/.test(s)) out.add(s.replace(/[()]/g, ' '));
  let cur = [s];
  for (let n = 0; n < 3; n++){
    const next = [];
    for (const t of cur){
      const x = /^(.*?)([^\s\[\]()]+)\[([^\[\]]+)\](.*)$/.exec(t);
      if (x){ next.push(x[1] + x[2] + x[4], x[1] + x[3] + x[4]); }
    }
    if (!next.length) break;
    next.forEach(t => out.add(t));
    cur = next;
  }
  const lead = /^\s*~\s*(?:을|를|에게|에서|에|의|으로|로|와|과|이|가)\s+(\S.*)$/.exec(s);
  if (lead) out.add(lead[1]);
  return [...out];
}
function matchSense(input, sense){
  const iv = stems(input);
  for (const m of sense.m){
    for (const f of keyForms(m)){
      const mv = stems(f);
      for (const a of iv) if (a && mv.has(a)) return true;
    }
  }
  return false;
}
export {matchSense};
