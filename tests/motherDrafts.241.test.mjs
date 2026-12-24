import assert from "node:assert/strict";
import test from "node:test";
import {count,draftStore,isDirty,merge,readState,reconcile,revive} from "../src/screens/books/motherDrafts.mjs";
import {submissionId} from "../src/screens/books/motherSubmission.mjs";
import {draftsSaved} from "../src/state/autoUpdate.mjs";
// MOTHER_SERVER에 다른 가짜 서버 파일을 주면 그것으로 같은 시험을 돌린다.
const {fakeMother}=await import(process.env.MOTHER_SERVER||"./mother-server.mjs");

function box(){
  const m={};
  Object.defineProperties(m,{getItem:{value:k=>Object.hasOwn(m,k)?m[k]:null},setItem:{value:(k,v)=>{m[k]=String(v);}},removeItem:{value:k=>{delete m[k];}}});
  return m;
}
const book=(n=45,code="r2",rounds=12)=>({bookId:"77",name:"가상 교재",omr:{code,rounds,count:n}});
const slot=(round=1,first=1,homeworkId=null)=>({round,first,homeworkId});
let time=Date.parse("2026-12-24T05:00:00Z");
const now=()=>++time;
// 기기 하나. phone=true 면 폰(저장 자리 있음). boot()는 창을 닫았다 새로 연 것과 같다.
function device(server,{phone=true,studentId="virtual",b=book(),storage=phone?box():null,old=null}={}){
  let wait=null;
  const d={storage,memory:new Map(),
    hold(){let go;wait=new Promise(r=>go=r);return ()=>{wait=null;go();};},
    boot(){
      d.memory=new Map();
      d.store=draftStore({studentId,book:b,memory:d.memory,storage,old,now,
        post:server&&(async(path,body)=>{const r=await server.handle(path,{studentId,...body});const w=wait;if(w)await w;else await null;return r;})});
      return d.store;
    }};
  d.boot();
  return d;
}
const write=(s,sl,from,to,v=3)=>{for(let n=from;n<=to;n++)s.mark(sl,n-sl.first,v);};
const text=(s,sl)=>s.get(sl)?.answers.join("")||"";

{
  test("폰에서 쓰고 닫았다 열기, 태블릿에서 이어 쓰고 다시 폰에서 열기",async()=>{
    const server=fakeMother({clock:now}),phone=device(server),tab=device(server,{phone:false});
    await phone.store.load(true);
    write(phone.store,slot(2),1,18);
    assert.equal(count(phone.boot().get(slot(2))),18);
    await phone.store.load(true);
    assert.equal(isDirty(phone.store.get(slot(2))),false);
    await tab.store.load(true);
    assert.equal(count(tab.store.get(slot(2))),18);assert.equal(tab.store.note(slot(2)),"loaded");assert.equal(tab.store.note(slot(2)),undefined);
    write(tab.store,slot(2),19,30,4);await tab.store.save(slot(2));
    await phone.boot().load(true);
    assert.equal(count(phone.store.get(slot(2))),30);assert.equal(phone.store.get(slot(2)).answers[29],4);
    assert.equal(phone.store.get(slot(2)).seed,tab.store.get(slot(2)).seed);
    assert.equal(await submissionId(phone.store.get(slot(2))),await submissionId(tab.store.get(slot(2))));
  });
  test("서로 모르고 고치면 번호별로 합치고, 같은 번호는 지금 쓰는 기기를 따른다",async()=>{
    const server=fakeMother({clock:now}),a=device(server),b=device(server,{phone:false});
    await a.store.load(true);write(a.store,slot(),1,10);await a.store.save(slot());
    await b.store.load(true);
    write(b.store,slot(),11,20,2);b.store.mark(slot(),0,5);await b.store.save(slot());
    write(a.store,slot(),21,25,1);a.store.mark(slot(),0,4);a.store.mark(slot(),1,3);
    await a.store.save(slot());
    const want="4"+"0"+"3".repeat(8)+"2".repeat(10)+"1".repeat(5)+"0".repeat(20);
    assert.equal(text(a.store,slot()),want);assert.equal(a.store.note(slot()),"merged");
    assert.equal([...server.drafts.values()][0].answers,want);
    assert.equal(isDirty(a.store.get(slot())),false);assert.equal(a.store.box.failed,false);
  });
  test("서버를 다 읽기 전에 쓰기 시작해도 전에 쓴 답과 합쳐진다",async()=>{
    const server=fakeMother({clock:now}),a=device(server);
    write(a.store,slot(),1,18);await a.store.save(slot());
    const tab=device(server,{phone:false}),go=tab.hold(),load=tab.store.load(true);
    write(tab.store,slot(),40,42,5);
    go();await load;
    assert.equal(count(tab.store.get(slot())),21);
    assert.equal([...server.drafts.values()][0].answers,text(tab.store,slot()));
  });
  test("다른 기기에서 모두 지우면 여기서도 비고, 되살아나지 않는다",async()=>{
    const server=fakeMother({clock:now}),a=device(server),b=device(server,{phone:false});
    write(a.store,slot(),1,18);await a.store.save(slot());
    await b.store.load(true);await b.store.clear(slot());
    assert.equal(server.drafts.size,0);assert.equal(b.store.get(slot()),null);
    await a.boot().load(true);
    assert.equal(a.store.get(slot()),null);assert.equal(a.store.note(slot()),"cleared");assert.equal(server.drafts.size,0);
    assert.equal(Object.keys(a.storage).length,0);
  });
  test("다른 기기에서 제출한 회차는 쓰던 답이 남아 있지 않고 다시 저장되지도 않는다",async()=>{
    const server=fakeMother({clock:now}),a=device(server),b=device(server,{phone:false});
    await a.store.load(true);write(a.store,slot(),1,40);await a.store.save(slot());
    await b.store.load(true);write(b.store,slot(),41,45);
    await submit(server,b.store,slot());
    await a.boot().load(true);
    assert.equal(a.store.get(slot()),null);assert.equal(a.store.note(slot()),"sent");
    assert.equal(a.store.tries(slot()).length,1);assert.equal(server.drafts.size,0);
    // 두 번째 응시는 새 답안으로 시작한다.
    write(a.store,slot(),1,3,2);await a.store.save(slot());
    await b.boot().load(true);assert.equal(count(b.store.get(slot())),3);
  });
  test("다른 기기에서 제출한 줄 모르고 열어 둔 화면에서 더 쓰고 저장해도 정리된다",async()=>{
    const server=fakeMother({clock:now}),a=device(server),b=device(server,{phone:false});
    await a.store.load(true);write(a.store,slot(),1,45);await a.store.save(slot());
    await b.store.load(true);await submit(server,b.store,slot());
    a.store.mark(slot(),0,1);await a.store.save(slot());await a.store.load(true);
    assert.equal(a.store.get(slot()),null);assert.equal(a.store.note(slot()),"sent");
    assert.equal(server.attempts.length,1);
    await new Promise(r=>setTimeout(r,5));assert.equal(server.drafts.size,0);
  });
}
async function submit(server,store,sl){
  await store.settle(sl);
  const d=store.get(sl);
  const r=await server.handle("/mother/grade",{studentId:"virtual",bookId:"77",code:"r2",round:sl.round,readingOnly:sl.first===18,
    form:2,answers:d.answers,id:await submissionId(d),homeworkId:sl.homeworkId});
  store.finish(sl,r.data.result);await new Promise(r=>setTimeout(r,5));
}
test("인터넷이 끊겨도 쓰는 것을 막지 않고, 이어지면 밀린 것을 보낸다",async()=>{
  const server=fakeMother({clock:now}),a=device(server);
  await a.store.load(true);
  server.mode="offline";
  write(a.store,slot(3),1,12);await a.store.save(slot(3));
  assert.equal(a.store.box.failed,true);assert.equal(count(a.store.get(slot(3))),12);
  a.boot();await a.store.load(true);
  assert.equal(a.store.box.phase,"error");assert.equal(count(a.store.get(slot(3))),12);
  write(a.store,slot(3),13,14);
  server.mode="ok";await a.store.load(true);
  assert.equal(a.store.box.failed,false);assert.equal([...server.drafts.values()][0].answers.replace(/0/g,"").length,14);
});
test("서버에 새 기능이 없으면 더 묻지 않고 폰에만 남긴다. 본인 확인 실패도 더 묻지 않는다",async()=>{
  for(const mode of ["old","denied"]){
    const server=fakeMother({clock:now}),a=device(server);server.mode=mode;
    await a.store.load(true);
    write(a.store,slot(),1,5);await a.store.save(slot());await a.store.load(true);
    assert.equal(server.calls.length,1);assert.equal(a.store.box.failed,mode==="denied");
    assert.equal(count(a.boot().get(slot())),5);
  }
});
test("누를 때마다 보내지 않고, 바뀐 것이 없으면 안 보낸다",async()=>{
  const server=fakeMother({clock:now}),a=device(server);
  await a.store.load(true);
  write(a.store,slot(),1,12);assert.equal(server.calls.length,1);
  await a.store.save(slot());await a.store.save(slot());await a.store.flush(true);
  assert.equal(server.calls.filter(c=>c.path==="/mother/draft").length,1);
  a.store.mark(slot(),0,3);a.store.mark(slot(),0,3);await a.store.save(slot());
  assert.equal(server.calls.filter(c=>c.path==="/mother/draft").length,1);
});
test("보내는 사이에 더 누른 답은 잃지 않고 다음에 보낸다",async()=>{
  const server=fakeMother({clock:now}),a=device(server);
  await a.store.load(true);write(a.store,slot(),1,5);
  const go=a.hold(),sending=a.store.save(slot());
  write(a.store,slot(),6,9);go();await sending;
  assert.equal(count(a.store.get(slot())),9);assert.ok(isDirty(a.store.get(slot())));
  await a.store.save(slot());
  assert.equal([...server.drafts.values()][0].answers.replace(/0/g,"").length,9);
});
test("목록을 읽는 사이에 저장이 끝나면 옛 답으로 되돌리지 않는다",async()=>{
  const server=fakeMother({clock:now}),a=device(server);
  await a.store.load(true);write(a.store,slot(),1,5);await a.store.save(slot());
  const go=a.hold(),load=a.store.load(true);
  write(a.store,slot(),6,9);const saving=a.store.save(slot());
  go();await saving;await load;
  assert.equal(count(a.store.get(slot())),9);
});
test("목록을 읽는 사이에 제출하면 낸 답안이 되살아나지 않고 점수가 남는다",async()=>{
  const server=fakeMother({clock:now}),a=device(server);
  await a.store.load(true);write(a.store,slot(),1,45);await a.store.save(slot());
  const go=a.hold(),load=a.store.load(true);
  const d=a.store.get(slot()),r=await server.handle("/mother/grade",{studentId:"virtual",bookId:"77",code:"r2",round:1,readingOnly:false,form:2,answers:d.answers,id:await submissionId(d)});
  a.store.finish(slot(),r.data.result);go();await load;
  assert.equal(a.store.get(slot()),null);assert.equal(a.store.tries(slot()).length,1);assert.equal(a.store.box.phase,"ready");
});
test("제출은 됐는데 답장을 못 받은 답안은 다시 열면 이미 낸 것으로 안다",async()=>{
  const server=fakeMother({clock:now}),a=device(server);
  await a.store.load(true);write(a.store,slot(),1,45);await a.store.save(slot());
  const d=a.store.get(slot());
  await server.handle("/mother/grade",{studentId:"virtual",bookId:"77",code:"r2",round:1,readingOnly:false,form:2,answers:d.answers,id:await submissionId(d)});
  await a.boot().load(true);
  assert.equal(a.store.get(slot()),null);assert.equal(a.store.note(slot()),"sent");assert.equal(a.store.tries(slot()).length,1);
});
test("낸 답안의 찌꺼기가 서버에 남아 있으면 지우고, 그 요청이 늦어도 새로 쓰기 시작한 답은 안 지워진다",async()=>{
  const {fakeMother:fake}=await import("./mother-server.mjs");
  const server=fake({clock:now}),real=server.handle,a=device(server);
  await a.store.load(true);write(a.store,slot(),1,45);await a.store.save(slot());
  const d=a.store.get(slot()),[[key,cell]]=server.drafts;
  await server.handle("/mother/grade",{studentId:"virtual",bookId:"77",code:"r2",round:1,readingOnly:false,form:2,answers:d.answers,id:await submissionId(d)});
  server.drafts.set(key,{...cell,answers:"1"+cell.answers.slice(1),rev:now()+1000,at:new Date(now()+1000).toISOString()});
  let go;const late=new Promise(r=>go=r);
  server.handle=async(path,body)=>{if(body.op==="clear")await late;return real(path,body);};
  await a.boot().load(true);
  assert.equal(a.store.get(slot()),null);
  write(a.store,slot(),1,6,2);const saving=a.store.save(slot());
  await new Promise(r=>setTimeout(r,5));go();await saving;
  assert.notEqual(a.store.get(slot()).seed,d.seed);
  assert.equal([...server.drafts.values()][0].answers.replace(/0/g,""),"222222");
  await a.boot().load(true);assert.equal(count(a.store.get(slot())),6);
});
test("한 회차 두 번까지, 빈칸은 틀린 것으로 채점하고 안 쓴 것으로 남는다",async()=>{
  const server=fakeMother({clock:now}),a=device(server),home="0f0f0f0f-1111-4222-8333-444444444444";
  await a.store.load(true);
  write(a.store,slot(),1,43);await submit(server,a.store,slot());
  const [one]=a.store.tries(slot());assert.deepEqual(one.wrong,[44,45]);assert.deepEqual(one.answers.slice(-2),[0,0]);
  write(a.store,slot(),1,45);await submit(server,a.store,slot());
  assert.equal(a.store.tries(slot()).length,2);
  write(a.store,slot(),1,44);const d=a.store.get(slot());
  const third=await server.handle("/mother/grade",{studentId:"virtual",bookId:"77",code:"r2",round:1,readingOnly:false,form:2,answers:d.answers,id:await submissionId(d)});
  assert.equal(third.status,409);
  write(a.store,slot(1,1,home),1,45);await submit(server,a.store,slot(1,1,home));
  await a.boot().load(true);
  assert.equal(a.store.tries(slot()).length,2);assert.equal(a.store.tries(slot(1,1,home)).length,1);
  assert.deepEqual(a.store.tries(slot())[0].answers.slice(-2),[0,0]);
});
test("듣기 포함으로 쓰던 답을 독해만으로 옮기면 18번부터만 새 답안지에 남는다",async()=>{
  const server=fakeMother({clock:now}),a=device(server);
  await a.store.load(true);write(a.store,slot(),18,45,4);await a.store.save(slot());
  const {seed}=a.store.get(slot());
  a.store.toReading(slot());await a.store.flush();
  assert.equal(a.store.get(slot()),null);assert.equal(text(a.store,slot(1,18)),"4".repeat(28));
  assert.notEqual(a.store.get(slot(1,18)).seed,seed);assert.equal(server.drafts.size,1);
  await a.boot().load(true);assert.equal(count(a.store.get(slot(1,18))),28);assert.equal(a.store.get(slot()),null);
});
test("숙제와 연습, 듣기 포함과 독해만, 다른 학생과 다른 교재는 섞이지 않는다",async()=>{
  const server=fakeMother({clock:now}),home="0f0f0f0f-1111-4222-8333-444444444444",a=device(server);
  await a.store.load(true);
  write(a.store,slot(1),1,3);write(a.store,slot(1,18),18,22);write(a.store,slot(1,1,home),1,7);await a.store.flush();
  assert.equal(server.drafts.size,3);
  const b=device(server,{phone:false});await b.store.load(true);
  assert.deepEqual([slot(1),slot(1,18),slot(1,1,home)].map(s=>count(b.store.get(s))),[3,5,7]);
  for(const other of [device(server,{studentId:"virtual2",storage:a.storage}),device(server,{b:book(45,"r1"),storage:a.storage})]){
    await other.store.load(true);assert.equal(other.store.list().length,0);
  }
  assert.equal(a.boot().list().length,3);
});
test("창을 닫으면 사라지던 옛 자리의 답을 옮겨 온다",async()=>{
  const old=box(),key=JSON.stringify(["mother-omr","virtual","77","r2",4,1]);
  old.setItem(key,JSON.stringify({answers:[...Array(9).fill(2),...Array(36).fill(0)],seed:"a".repeat(32)}));
  old.setItem("other","1");
  const a=device(fakeMother({clock:now}),{old});
  assert.equal(count(a.store.get(slot(4))),9);assert.deepEqual(Object.keys(old),["other"]);
  assert.equal(count(a.boot().get(slot(4))),9);
});
test("미니(8·12문항)도 저장하고 불러온다",async()=>{
  for(const n of [8,12]){
    const server=fakeMother({count:n,rounds:24,clock:now}),b=book(n,"b3",24),a=device(server,{b}),c=device(server,{b,phone:false});
    write(a.store,slot(24),1,5);await a.store.save(slot(24));await c.store.load(true);
    assert.equal(count(c.store.get(slot(24))),5);
  }
});
test("깨진 자료는 그 줄만 버리고, 30일 지난 폰 사본은 쓰지 않는다",()=>{
  const good={round:1,first:1,homeworkId:null,answers:"1".repeat(45),seed:"a".repeat(32),rev:1,at:"2026-12-24T00:00:00Z"};
  const try1={round:1,first:18,homeworkId:null,at:"2026-12-24T00:00:00Z",score:63,total:63,wrong:[],answers:"3".repeat(28)};
  const omr={rounds:12,count:45};
  const s=readState({success:true,drafts:[good,{...good,round:13},{...good,answers:"1"},{...good,rev:0},{...good,seed:"x"},null],
    attempts:[try1,{...try1,score:60},{...try1,at:"언제"},{...try1,answers:"9".repeat(28)}]},omr);
  assert.equal(s.drafts.length,1);assert.equal(s.attempts.length,1);
  for(const bad of [null,{},{success:true},{success:true,drafts:[]},{success:false,drafts:[],attempts:[]}])assert.equal(readState(bad,omr),null);
  const d={answers:Array(8).fill(1),seed:"b".repeat(32),rev:2,base:"",n:0,t:1000};
  assert.ok(revive(d,8,2000));assert.equal(revive(d,8,1000+31*86400000),null);
  for(const bad of [null,"x",{...d,answers:[9]},{...d,answers:undefined,base:"1".repeat(8)}])assert.equal(revive(bad,8,2000),null);
});
test("폰 저장이 막혀도 쓸 수 있고, 저장 안 된 답이 있으면 앱을 새로 바꾸지 않는다",async()=>{
  const full={};
  Object.defineProperties(full,{getItem:{value:()=>null},setItem:{value:()=>{throw new Error("full");}},removeItem:{value:()=>{}}});
  const a=device(null,{storage:full});
  write(a.store,slot(),1,4);
  assert.equal(count(a.store.get(slot())),4);assert.equal(a.store.box.kept,false);
  assert.equal(draftsSaved(a.memory,full),false);
  const b=device(null);write(b.store,slot(),1,4);assert.equal(draftsSaved(b.memory,b.storage),true);
  // 같은 폰의 다른 창에서 더 썼으면 그 답을 쓴다.
  const c=device(null,{storage:b.storage});write(c.store,slot(),5,6);
  assert.equal(draftsSaved(b.memory,b.storage),true);assert.equal(count(b.store.get(slot())),6);
});
test("합치기와 맞추기의 끝값",()=>{
  const d=(a,x={})=>({answers:[...a].map(Number),seed:"c".repeat(32),rev:1,base:"1100",n:0,t:5,...x});
  assert.equal(merge(d("1120"),{answers:"1105",seed:"d".repeat(32),rev:4}).answers.join(""),"1125");
  assert.equal(merge(d("0100"),{answers:"1105",seed:"d".repeat(32),rev:4}).answers.join(""),"0105");
  assert.equal(reconcile(d("1100"),null,0),null);
  assert.equal(reconcile(d("1130"),null,0).answers.join(""),"0030");
  assert.equal(reconcile(d("1130",{rev:0,base:""}),null,0).answers.join(""),"1130");
  assert.equal(reconcile(d("1111",{rev:0,base:"",n:null}),null,1,"1111"),null);
  assert.equal(reconcile(d("1112",{rev:0,base:"",n:null}),null,1,"1111").n,1);
  assert.equal(reconcile(null,{answers:"1234",seed:"c".repeat(32),rev:2},1,"1234"),null);
});
