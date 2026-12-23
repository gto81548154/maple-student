// Mounted only at /voca/staff-selection. Source rows never enter the public book shelf.
export function createSelection(books, accounts, auth) {
  const keys=Object.keys(books);
  const levels=[1,2,3,4,5];
  // Only the server keeps the source IDs. Their x-prefix and blank numbers reveal the AI selection.
  // The source enforces unique headwords within each group, including lie¹ and lie².
  const publicId=(key,row)=>key+'-'+encodeURIComponent(row.word);
  const byId=new Map(), bySource=new Map();
  const ordered={};
  for (const key of keys) {
    ordered[key]=[...books[key].rows].sort((a,b)=>a.original-b.original ||
      a.word.localeCompare(b.word,'en'));
    for (const row of ordered[key]) {
      const id=publicId(key,row);
      if (byId.has(id) || bySource.has(row.id)) throw Error('중복 단어');
      byId.set(id,{key,row});
      bySource.set(row.id,{key,id});
    }
  }
  const stateOf=(row,edits)=>edits[row.id] || {
    level:row.original,status:'남김',rev:0,editor:'',time:''
  };

  async function read(bucket,key) {
    // Outside voca/ and all teacher proxy prefixes. Keep only overrides by immutable ID.
    const path='staff-selection/self-v2/'+key+'.json';
    const object=await bucket.get(path);
    const edits=object ? await object.json() : {};
    if (!edits || Array.isArray(edits) || typeof edits!=='object') throw Error('잘못된 기록');
    for (const [id,x] of Object.entries(edits)) {
      if (bySource.get(id)?.key!==key || !levels.includes(x?.level) ||
          !['남김','뺌'].includes(x.status) || !Number.isSafeInteger(x.rev) || x.rev<1 ||
          typeof x.editor!=='string' || typeof x.actor!=='string' || !Number.isFinite(Date.parse(x.time)))
        throw Error('기존 기록을 확인하세요');
    }
    return {path,edits,etag:object?.etag};
  }

  function present(key,row,edits,owner) {
    const {level,status,rev,editor,time}=stateOf(row,edits);
    const {word,meaning,original,check}=row;
    const item={id:publicId(key,row),word,meaning,original,check,level,status,rev,editor,time};
    // Do not send the AI answers or the original numbering to a teacher, including exports.
    if (owner) {
      item.sourceId=row.id;
      item.aiRemoved=row.initial==='예비';
      if (item.aiRemoved) item.reason=row.reason;
    }
    return item;
  }

  return async function handle(request,env,url,cors) {
    const reply=(status,data={})=>new Response(JSON.stringify(data),{status,headers:{
      ...cors,'Content-Type':'application/json;charset=UTF-8','Cache-Control':'private, no-store'
    }});
    const id=url.searchParams.get('id')||'';
    const tid=id===auth.MASTER_ID ? auth.TEACHER_OWNER_ID :
      id.startsWith(auth.TEACHER_VOCA_PREFIX) ? id.slice(auth.TEACHER_VOCA_PREFIX.length) : '';
    if (!tid || tid.trim()!==tid) return reply(403);
    const token=request.headers.get('X-Mapl-Tablet') ||
      (request.headers.get('Authorization')||'').match(/^Bearer (.+)$/)?.[1];
    if (!token) return reply(403,{loginRequired:true});
    let user;
    try { user=await auth.assertTeacherAccess(env,tid,token); }
    catch(err){ return [401,403].includes(err?.status) ? reply(403,{loginRequired:true}) : reply(503); }
    if (!user || String(user.id)!==tid) return reply(403,{loginRequired:true});
    const owner=tid===auth.TEACHER_OWNER_ID;
    const allowed=keys.filter(k=>owner || accounts[k]===tid);
    if (!allowed.length) return reply(403);
    // A tab running the previous editor must never write its 200-word draft into this selection.
    if (url.searchParams.get('mode')!=='self') return reply(426);
    try {
      if (request.method==='GET') {
        // A corrupt record cannot be treated as an empty book or block another kind.
        const results=await Promise.allSettled(allowed.map(async key=>{
          const {edits}=await read(env.PRINT_FILES,key);
          return {key,title:books[key].title,rows:ordered[key].map(row=>present(key,row,edits,owner))};
        }));
        const groups=[], unavailable=[];
        results.forEach((result,i)=>{
          const key=allowed[i];
          if(result.status==='fulfilled') groups.push(result.value);
          else unavailable.push({key,title:books[key].title});
        });
        return groups.length ? reply(200,{feature:'staff-selection/self-v2',groups,unavailable})
          : reply(503,{unavailable});
      }
      if (request.method!=='PUT') return reply(405);
      if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415);
      const input=await request.json().catch(()=>null);
      const match=byId.get(input?.id);
      if (!match || !allowed.includes(match.key)) return reply(403);
      const {key,row}=match;
      const {path,edits,etag}=await read(env.PRINT_FILES,key);
      const old=stateOf(row,edits);
      if (old.rev!==input.rev) return reply(409);
      let {level,status}=old;
      if (input.action==='remove' && status==='남김') status='뺌';
      else if (input.action==='restore' && status==='뺌') status='남김';
      else if (input.action==='move' && levels.includes(input.to) && input.to!==level)
        level=input.to;
      else return reply(400);
      edits[row.id]={level,status,rev:old.rev+1,actor:tid,
        editor:owner?'원장':String(user.name || '담당 선생님'),time:new Date().toISOString()};
      // One conditional write per kind. Never overwrite a newer snapshot, even on first save.
      const saved=await env.PRINT_FILES.put(path,JSON.stringify(edits),{
        onlyIf:etag ? {etagMatches:etag} : {etagDoesNotMatch:'*'},
        httpMetadata:{contentType:'application/json; charset=utf-8',cacheControl:'private, no-store'}
      });
      if (!saved) return reply(409);
      const changes=Object.keys(edits).map(id=>{
        const {actor,...edit}=edits[id];
        return {id:bySource.get(id).id,...edit};
      });
      return reply(200,{feature:'staff-selection/self-v2',changes});
    } catch { return reply(503); }
  };
}
