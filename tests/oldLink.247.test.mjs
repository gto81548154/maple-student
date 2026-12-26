// 옛 링크(열쇠가 빠졌거나 죽은 링크)는 이름·번호 화면으로, 그만둔 학생과 서버 고장은 예전 화면으로 보낸다.
import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";

const box=new Map();
globalThis.localStorage={getItem:k=>box.has(k)?box.get(k):null,setItem:(k,v)=>box.set(k,String(v)),removeItem:k=>box.delete(k)};
globalThis.sessionStorage=globalThis.localStorage;
const target={addEventListener(){},removeEventListener(){}};
globalThis.window=Object.assign(globalThis,target,{location:{search:"?id=777",href:"https://school.invalid/?id=777",pathname:"/",hash:"",origin:"https://school.invalid"},history:{replaceState(){},state:null}});
globalThis.document={...target,hidden:false,referrer:"",documentElement:{style:{}},querySelector:()=>null};
const {outputFiles:[file]}=await build({stdin:{contents:'export {useBundleLoader} from "./src/state/useBundleLoader.jsx";',resolveDir:process.cwd(),loader:"js"},
  bundle:true,write:false,format:"esm",jsx:"automatic",define:{"import.meta.env":JSON.stringify({VITE_STUDENT_SYNC_API_URL:"https://virtual.invalid/student-bundle"})},
  plugins:[{name:"react",setup(b){b.onResolve({filter:/^react(\/.*)?$/},()=>({path:"react",namespace:"mock"}));b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:'export const useEffect=()=>{},useRef=v=>({current:v}),useState=v=>[v,()=>{}],useMemo=f=>f(),useCallback=f=>f,memo=f=>f,lazy=f=>f,Suspense=null,Fragment=null,jsx=()=>null,jsxs=()=>null,createContext=()=>({}),useContext=()=>({}),useLayoutEffect=()=>{},useId=()=>"i",createElement=()=>null;export default {}'}))}}]});
const load=async tag=>(await import("data:text/javascript;base64,"+Buffer.from(file.text+"\n//"+tag).toString("base64"))).useBundleLoader;
let useBundleLoader=await load("phone");
console.error=()=>{};

// 학생앱을 새로 켠 것처럼: 보여 줄 화면(error)과 서버를 부른 횟수를 돌려준다.
function open(t,answers,shown=false){box.clear();globalThis.location.search="?id=777"+(t?"&t="+t:"");const s={error:null,calls:0};
  globalThis.fetch=async()=>{const status=answers[Math.min(s.calls++,answers.length-1)];return new Response('{"success":false}',{status})};
  const r=v=>({current:v}),D=new Proxy({studentId:"777",setError:v=>{s.error=v},withdrawnRef:r(false),viewingVideoRef:r(null),displayedBundleRef:r(shown?{studentId:"777",bundle:{source:"worker"}}:null)},{get:(o,k)=>k in o?o[k]:()=>{}});
  s.load=useBundleLoader(D).loadData;return s}

test("열쇠가 빠진 링크는 첫 거절에 이름·번호 화면으로 가고, 서버를 더 부르지 않는다",async()=>{const s=open("",[403]);await s.load();assert.equal(s.error,"old_link");await s.load();await s.load();assert.equal(s.calls,1)});
test("죽은 열쇠는 보여 줄 것이 없으면 바로, 세 번째에도 그 화면",async()=>{const s=open("dead",[403]);await s.load();assert.equal(s.error,"old_link");await s.load();await s.load();assert.equal(s.error,"old_link");await s.load();assert.equal(s.calls,3)});
test("보고 있던 화면은 세 번 거절될 때까지 지킨다",async()=>{for(const t of ["","dead"]){const s=open(t,[403],true);await s.load();assert.equal(s.error,null);await s.load();assert.equal(s.error,null);await s.load();assert.equal(s.error,"old_link")}});
test("명단에 없는 학생(404)은 예전처럼 연결 오류 뒤에 수업 멈춤",async()=>{for(const t of ["","tok"]){const s=open(t,[404]);await s.load();assert.equal(s.error,"load_error");await s.load();await s.load();assert.equal(s.error,"withdrawn")}});
test("서버 고장은 열쇠가 없어도 연결 오류",async()=>{for(const t of ["","tok"]){const s=open(t,[500,503]);for(let i=0;i<4;i++)await s.load();assert.equal(s.error,"load_error")}});
test("공용 태블릿에서는 학생 찾기 화면을 띄우지 않는다",async()=>{const l=globalThis.location;l.search="?tablet="+"a".repeat(64);l.href="https://school.invalid/"+l.search;const phone=useBundleLoader;
  useBundleLoader=await load("tablet");const s=open("",[403]);await s.load();assert.equal(s.error,"load_error");await s.load();await s.load();assert.equal(s.error,"withdrawn");useBundleLoader=phone});
