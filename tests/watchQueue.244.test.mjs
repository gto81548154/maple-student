// 다시 보낼 시청 기록·단어 시험 결과: 보내는 사이에 새로 쌓인 것이 사라지지 않고, 명단에 없는 학생의 오래된 기록은 끝없이 다시 보내지 않는다. 가상 자료만 쓴다.
import {test,after} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";

const box=new Map(),listeners={},timers=[];
globalThis.localStorage={getItem:k=>box.has(k)?box.get(k):null,setItem:(k,v)=>box.set(k,String(v)),removeItem:k=>box.delete(k)};
globalThis.sessionStorage=globalThis.localStorage;
const target={addEventListener:(n,f)=>{(listeners[n]??=[]).push(f)},removeEventListener(){}};
globalThis.window=Object.assign(globalThis,target,{location:{search:"?id=777&t=tok",href:"https://school.invalid/?id=777&t=tok",pathname:"/",hash:"",origin:"https://school.invalid"},history:{replaceState(){}},matchMedia:()=>({matches:false,addEventListener(){}})});
globalThis.document={...target,hidden:false,referrer:"",documentElement:{style:{}},querySelector:()=>null};
const realSet=globalThis.setInterval;globalThis.setInterval=(...a)=>{const t=realSet(...a);t.unref?.();timers.push(t);return t};
after(()=>timers.forEach(clearInterval));

const {outputFiles:[file]}=await build({stdin:{contents:'export * from "./src/core/videoWatch.jsx";export {flushPendingVocabTests,postVocabTestResult} from "./src/domain/vocabTest.jsx";export {useVideoSession} from "./src/state/useVideoSession.jsx";',resolveDir:process.cwd(),loader:"js"},
  bundle:true,write:false,format:"esm",jsx:"automatic",define:{"import.meta.env":JSON.stringify({VITE_VIDEO_WATCH_API_URL:"https://virtual.invalid/video-watch",VITE_VIDEO_WATCH_API_KEY:"k",VITE_VOCAB_TEST_RESULT_API_URL:"https://virtual.invalid/vocab-test-result"})},
  plugins:[{name:"react",setup(b){b.onResolve({filter:/^react(\/.*)?$/},()=>({path:"react",namespace:"mock"}));b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:'export const useEffect=f=>globalThis.effects.push(f);export const useState=v=>[typeof v==="function"?v():v,()=>{}];export const useRef=v=>({current:v});export const useMemo=f=>f();export const useCallback=f=>f;export const createContext=()=>({});export const useContext=()=>({});export const jsx=()=>null,jsxs=jsx,Fragment=null;export default {useEffect,useState,useRef,createContext};'}))}}]});
globalThis.effects=[];
const M=await import("data:text/javascript;base64,"+Buffer.from(file.text).toString("base64"));

const wait=ms=>new Promise(r=>setTimeout(r,ms));
const day=86400000,GONE='{"success":false,"error":"학생 정보를 찾을 수 없습니다"}';
const rec=(id,sid="777",ago=0)=>({eventType:"session",sessionId:id,studentId:sid,videoId:"v1",seconds:10,timestamp:new Date(Date.now()-ago).toISOString()});
const queue=()=>M.getPendingVideoWatch().map(x=>x.sessionId);
// 서버: gone = 명단에 없는 학생, off = 인터넷 끊김, during = 첫 요청을 받은 순간 할 일
function server(o={}){const s={got:[],...o};globalThis.fetch=async(u,i)=>{const b=JSON.parse(i.body);s.got.push(b.sessionId||b.attemptId);const f=s.during;s.during=null;if(f)f();await wait(3);if(s.off)throw new TypeError("offline");
  const reply=(status,text)=>new Response(text,{status});if((s.gone||[]).includes(b.studentId))return reply(404,GONE);if(s.status)return reply(s.status,s.text||'{"error":"x"}');return reply(200,'{"success":true}')};return s}
// 학생앱을 켠 것처럼 — 화면을 켤 때 도는 "다시 보내기"를 한 번 돌리고 끝날 때까지 기다린다
async function open(){globalThis.effects=[];const last={};const r=v=>({current:v});M.useVideoSession({flushingRef:last.flag=r(false),withdrawnRef:r(false),setPendingVideoCount:n=>last.count=n,setLastVideoSaveStatus:t=>last.status=t,setVideoWatch(){},studentId:"777"});
  const f=globalThis.effects.find(x=>String(x).includes("pending_vtime"));f();for(let i=0;i<200&&(last.flag.current||i<2);i++)await wait(5);return last}
const reset=(...items)=>{box.clear();items.forEach(M.queuePendingVideoWatch)};

test("보내는 사이에 새로 쌓인 시청 기록이 남는다",async()=>{reset(rec("a"),rec("b"));const s=server({during:()=>M.queuePendingVideoWatch(rec("new"))});const r=await open();
  assert.deepEqual(s.got,["a","b"]);assert.deepEqual(queue(),["new"]);assert.equal(r.count,1);await open();assert.deepEqual(queue(),[]);assert.equal(s.got.at(-1),"new")});
test("다 보내면 비고, 인터넷이 끊기면 하나도 안 버린다",async()=>{reset(rec("a"),rec("b"));server({off:true});let r=await open();assert.deepEqual(queue(),["a","b"]);assert.equal(r.status,"저장 대기 2개");server();r=await open();assert.deepEqual(queue(),[]);assert.equal(r.status,"대기 기록 전송 완료")});
test("명단에 없는 학생의 7일 지난 기록은 한 번만 보내고 버린다",async()=>{reset(rec("old","900",8*day),rec("mine"));const s=server({gone:["900"]});await open();assert.deepEqual(queue(),[]);await open();await open();assert.deepEqual(s.got,["old","mine"])});
test("명단에 없어도 7일 안 지난 기록은 들고 있다가, 학생이 되살아나면 보낸다",async()=>{reset(rec("fresh","900",6*day));const s=server({gone:["900"]});await open();assert.deepEqual(queue(),["fresh"]);s.gone=[];await open();assert.deepEqual(queue(),[])});
test("다른 까닭으로 실패한 것은 아무리 오래돼도 안 버린다",async()=>{for(const [status,text] of [[403,'{"error":"학생 링크가 유효하지 않습니다"}'],[404,'{"message":"지원하지 않는 경로입니다"}'],[500,GONE],[503,'{"error":"db_timeout"}']]){reset(rec("keep","777",90*day));server({status,text});await open();assert.deepEqual(queue(),["keep"],String(status))}});
test("이름표가 없는 옛 기록도 보낸 것만 빠진다",async()=>{box.clear();const old=n=>({studentId:"777",videoId:"v"+n,seconds:5});M.setPendingVideoWatch([old(1),old(2)]);let n=0;globalThis.fetch=async()=>new Response("{}",{status:n++?500:200});await open();assert.deepEqual(M.getPendingVideoWatch(),[old(2)])});
test("단어 시험 결과도 보내는 사이에 새로 낸 것이 남는다",async()=>{box.clear();const t=id=>({attemptId:id,studentId:"777",monthKey:"2026-12"});server({off:true});await M.postVocabTestResult(t("a"));await M.postVocabTestResult(t("b"));let again;const s=server({during:()=>{again=()=>{const k=[...box.keys()].find(k=>box.get(k).includes('"a"'));box.set(k,JSON.stringify([...JSON.parse(box.get(k)),t("new")]))};again()}});
  assert.equal(await M.flushPendingVocabTests(),2);assert.equal(await M.flushPendingVocabTests(),1);assert.deepEqual(s.got,["a","b","new"]);assert.equal(await M.flushPendingVocabTests(),0)});
