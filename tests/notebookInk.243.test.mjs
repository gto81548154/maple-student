// 본문노트 필기는 이미 받은 번호를 같이 보내고, 그 뒤에 생긴 것만 받는다. 가상 자료만 쓴다.
import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";

const {outputFiles:[file]}=await build({entryPoints:["src/screens/notebook/journal.mjs"],bundle:true,write:false,format:"esm",
  define:{"import.meta.env":"{}"},plugins:[{name:"config",setup(b){
    b.onResolve({filter:/core\/config\.jsx$/},()=>({path:"config",namespace:"mock"}));
    b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:'export const WORKER_ORIGIN="https://virtual.invalid";'}));
  }}]});
const {mergeInk,openJournal}=await import("data:text/javascript;base64,"+Buffer.from(file.text).toString("base64"));

const wait=ms=>new Promise(r=>setTimeout(r,ms));
const auth={student:"s",token:"t"},head={student:"s",material:"m",version:"v"};
const PREFIX="maple:ink:"+JSON.stringify(["s","m","v"])+":";
// old = after를 모르는 앞 판 서버
function server({old=false}={}){
  const rows=[],api={rows,sent:[],old,lose:0,off:false,
    reply(after){
      const since=api.old||after===null?null:Number(after);
      const events=rows.filter(r=>r.seq>(since??0)).map(r=>r.e);
      return {...head,revision:Math.max(since??0,...rows.filter(r=>r.seq>(since??0)).map(r=>r.seq)),events,...(since===null?{}:{after:since})};
    }};
  globalThis.fetch=async(url,init)=>{
    if(api.off)throw new TypeError("offline");
    const after=new URL(url).searchParams.get("after"),events=init.body?JSON.parse(init.body).events:[];
    for(const e of events)if(!rows.some(r=>r.e.id===e.id))rows.push({seq:rows.length*7+3,e});
    const data=api.reply(after);
    api.sent.push({after,posted:events.length,got:data.events.length});
    if(api.lose&&events.length){api.lose--;throw new TypeError("lost");}
    return new Response(JSON.stringify(data));
  };
  return api;
}
function device(){
  const m=new Map();
  globalThis.localStorage=new Proxy({getItem:k=>m.get(k)??null,setItem:(k,v)=>{m.set(k,String(v));},removeItem:k=>{m.delete(k);}},
    {ownKeys:()=>[...m.keys()],getOwnPropertyDescriptor:(t,k)=>m.has(k)?{configurable:true,enumerable:true,value:m.get(k)}:undefined});
  const on={};
  globalThis.window={addEventListener:(k,f)=>{on[k]=f;},removeEventListener:k=>{delete on[k];}};
  return {left:()=>[...m.keys()].filter(k=>k.startsWith(PREFIX)).length,put:e=>m.set(PREFIX+e.id,JSON.stringify(e)),on};
}
function open(api){
  const view={list:[],status:"",denied:""};
  view.journal=openJournal(auth,"a",api.reply(null),(list,status)=>{view.list=list;view.status=status;},m=>{view.denied=m;});
  view.pen=()=>view.journal.append({kind:"pen",page:1,points:[{x:.1,y:.2}]});
  view.saved=async()=>{for(let i=0;i<400&&view.status!=="내 계정에 저장됨";i++)await wait(5);assert.equal(view.status,"내 계정에 저장됨");};
  return view;
}

test("획마다 방금 쓴 것만 받는다",async()=>{
  const api=server(),store=device(),a=open(api);
  for(let i=0;i<20;i++){a.pen();await a.saved();}
  assert.equal(a.list.length,20);
  assert.equal(store.left(),0);
  assert.deepEqual(new Set(api.sent.map(s=>s.got)),new Set([1]));
  a.journal.close();
});
test("다른 기기에서 쓴 것도 받고, 다시 열어도 순서가 같다",async()=>{
  const api=server(),store=device(),a=open(api);
  a.pen();await a.saved();
  api.rows.push({seq:900,e:{id:"other",kind:"pen",page:1}});
  a.pen();await a.saved();
  assert.deepEqual(a.list.map(e=>e.id),api.rows.map(r=>r.e.id));
  assert.equal(api.sent.at(-1).got,2);
  await store.on.focus();
  assert.equal(api.sent.at(-1).got,0);
  assert.equal(a.list.length,3);
  a.journal.close();
});
test("답장을 잃어도 한 획만 남고 확인된다",async()=>{
  const api=server(),store=device(),a=open(api);
  a.pen();await a.saved();
  api.lose=1;a.pen();await wait(20);
  assert.equal(store.left(),1);
  await store.on.online();await a.saved();
  assert.equal(api.rows.length,2);
  assert.equal(a.list.length,2);
  assert.equal(store.left(),0);
  a.journal.close();
});
test("다른 창이 보내고 못 지운 획은 이미 받은 것으로 확인하고 치운다",async()=>{
  const api=server(),store=device(),a=open(api);
  a.pen();await a.saved();
  store.put(a.list[0]);a.status="";
  await store.on.storage({key:PREFIX+a.list[0].id});await a.saved();
  assert.equal(store.left(),0);
  assert.equal(a.list.length,1);
  a.journal.close();
});
test("앞 판 서버(전부 보냄)와도 되고, 중간에 서버가 바뀌어도 이어진다",async()=>{
  const api=server({old:true});device();
  const a=open(api);
  for(let i=0;i<3;i++){a.pen();await a.saved();}
  assert.equal(api.sent.at(-1).got,3);
  api.old=false;a.pen();await a.saved();
  assert.equal(api.sent.at(-1).got,1);
  api.old=true;a.pen();await a.saved();
  assert.deepEqual(a.list.map(e=>e.id),api.rows.map(r=>r.e.id));
  a.journal.close();
});
test("합치기: 겹친 것은 한 번만, 늦게 온 옛 목록은 버린다",()=>{
  const have=[{id:"1"},{id:"2"}];
  assert.deepEqual(mergeInk(have,20,{after:10,revision:30,events:[{id:"2"},{id:"3"}]}),{events:[{id:"1"},{id:"2"},{id:"3"}],revision:30});
  assert.equal(mergeInk(have,20,{after:20,revision:20,events:[]}).events,have);
  assert.deepEqual(mergeInk(have,20,{revision:10,events:[{id:"1"}]}),{events:have,revision:20});
  assert.deepEqual(mergeInk(have,20,{revision:20,events:[]}),{events:[],revision:20});
});
