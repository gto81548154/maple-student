import {readFileSync} from 'node:fs';
import {readBooks} from '../server/selection/prepare.mjs';
import {createSelection} from '../server/selection/selection.mjs';

export const books=readBooks(readFileSync(process.env.SELECTION_SOURCE,'utf8'));
export const accounts={jigak:'staff-A',sukje:'staff-B'};
export const users={admin:'원장','staff-A':'담당 가','staff-B':'담당 나','staff-C':'다른 교직원'};
export function fixture(){
  const records=new Map();
  const env={PRINT_FILES:{
    async get(key){
      const item=records.get(key);
      return item ? {etag:item.etag,json:async()=>JSON.parse(item.body)} : null;
    },
    async put(key,body,{onlyIf}){
      const prev=records.get(key);
      if (onlyIf.etagMatches ? prev?.etag!==onlyIf.etagMatches :
        onlyIf.etagDoesNotMatch!=='*' || prev) return null;
      const item={etag:crypto.randomUUID(),body};
      records.set(key,item);
      return item;
    }
  }};
  const auth={MASTER_ID:'__master__',TEACHER_OWNER_ID:'admin',TEACHER_VOCA_PREFIX:'__teacher__',
    async assertTeacherAccess(_,tid,token){
      if (!users[tid] || ![tid+'-key',tid+'-tablet'].includes(token)) throw {status:403};
      return {id:tid,name:users[tid]};
    }};
  const create=()=>createSelection(books,accounts,auth);
  let handle=create();
  const send=req=>handle(req,env,new URL(req.url),{});
  const call=(user,change,as=user)=>send(new Request('https://local.test/voca/staff-selection?mode=self&id='+
    (user==='admin'?'__master__':'__teacher__'+user),{method:change?'PUT':'GET',
    headers:{Authorization:'Bearer '+as+'-key','Content-Type':'application/json'},
    body:change?JSON.stringify(change):undefined}));
  return {records,env,send,call,reset(){handle=create();}};
}
