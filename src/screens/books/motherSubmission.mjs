const validId = value => typeof value==="string" && /^[a-z0-9-]{20,64}$/i.test(value);

// 풀기 시작한 답안 한 장에만 쓰는 임의 값. 정답표는 서버에서만 관리한다.
const hex = bytes => Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
function newSeed(){
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}
export function restoreDraft(value,len){
  if(Array.isArray(value?.answers)&&value.answers.length===len&&
     value.answers.every(x=>Number.isInteger(x)&&x>=0&&x<=5)){
    const answers=value.answers;
    if(validId(value.seed)){
      if(typeof value.legacy==="string"&&value.legacy.length===len&&/^[1-5]+$/.test(value.legacy))
        return {answers,seed:value.seed,legacy:value.legacy};
      return {answers,seed:value.seed};
    }
    // 210차수에서 이미 제출했을 수 있는 완성 답안은 원래의 제출 번호를 보존한다.
    if(validId(value.id))return answers.every(Boolean)
      ? {answers,seed:value.id,legacy:answers.join("")} : {answers,seed:value.id};
  }
  return {answers:Array(len).fill(0),seed:newSeed()};
}
export function markAnswer(draft,index,value){
  const answers=draft.answers.map((old,i)=>i===index?(old===value?0:value):old);
  return {...draft,answers};
}
export async function submissionId(draft){
  const digits=draft.answers.join("");
  if(draft.legacy===digits)return draft.seed;
  // 제출 전 답을 바꿨다가 되돌려도 같은 답안이면 서버의 중복 방지가 적용된다.
  const bytes=new TextEncoder().encode(draft.seed+":"+digits);
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  return hex(new Uint8Array(hash));
}

// 정답은 서버에서만 판정한다. 점수·오답 번호가 현재 풀이 범위와 맞아야 임시 답을 지운다.
export function validGrade(result,first,len){
  const {score,total,wrong}=result||{};
  if(!Number.isInteger(score)||!Number.isInteger(total)||!Array.isArray(wrong))return false;
  const max=first===18&&len===28?63:first===1&&len===45?100:null;
  if(max===null?(first!==1||![8,12].includes(len)):total!==max)return false;
  if(wrong.length>len||new Set(wrong).size!==wrong.length||
     !wrong.every(n=>Number.isInteger(n)&&n>=first&&n<first+len))return false;
  const possible=(points,n)=>points>=2*n&&points<=3*n;
  return possible(score,len-wrong.length)&&possible(total-score,wrong.length);
}
