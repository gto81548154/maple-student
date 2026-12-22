// Mounted only at /voca/staff-selection. Source rows never enter the public book shelf.
export function createSelection(books, accounts, auth) {
  const keys=Object.keys(books);
  const levels=[1,2,3,4,5];
  const index=new Map(keys.flatMap(key=>books[key].rows.map(row=>[row.id,{key,row}])));
  const stateOf=(row,edits)=>edits[row.id] || {
    level:row.original,status:row.initial,rev:0,editor:'',time:''
  };

  async function read(bucket,key) {
    // Outside voca/ and all teacher proxy prefixes. Keep only overrides by immutable ID.
    const path='staff-selection/v1/'+key+'.json';
    const object=await bucket.get(path);
    const edits=object ? await object.json() : {};
    if (!edits || Array.isArray(edits) || typeof edits!=='object') throw Error('잘못된 기록');
    for (const [id,x] of Object.entries(edits)) {
      if (index.get(id)?.key!==key || !levels.includes(x?.level) ||
          !['남김','뺌'].includes(x.status) || !Number.isSafeInteger(x.rev) || x.rev<1 ||
          typeof x.editor!=='string' || typeof x.actor!=='string' || !Number.isFinite(Date.parse(x.time)))
        throw Error('기존 기록을 확인하세요');
    }
    return {path,edits,etag:object?.etag};
  }

  function present(row,edits) {
    const {level,status,rev,editor,time}=stateOf(row,edits);
    return {...row,level,status,rev,editor,time};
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
    try {
      if (request.method==='GET') {
        // A corrupt record cannot be treated as an empty book or block another kind.
        const results=await Promise.allSettled(allowed.map(async key=>{
          const {edits}=await read(env.PRINT_FILES,key);
          return {key,title:books[key].title,rows:books[key].rows.map(row=>present(row,edits))};
        }));
        const groups=[], unavailable=[];
        results.forEach((result,i)=>{
          const key=allowed[i];
          if(result.status==='fulfilled') groups.push(result.value);
          else unavailable.push({key,title:books[key].title});
        });
        return groups.length ? reply(200,{feature:'staff-selection/v1',groups,unavailable})
          : reply(503,{unavailable});
      }
      if (request.method!=='PUT') return reply(405);
      if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415);
      const input=await request.json().catch(()=>null);
      const match=index.get(input?.id);
      if (!match || !allowed.includes(match.key)) return reply(403);
      const {key,row}=match;
      const {path,edits,etag}=await read(env.PRINT_FILES,key);
      const old=stateOf(row,edits);
      if (old.rev!==input.rev) return reply(409);
      let {level,status}=old;
      if (input.action==='remove' && status==='남김') status='뺌';
      else if (input.action==='restore' && status==='뺌') status='남김';
      else if (input.action==='include' && status==='예비') status='남김';
      else if (input.action==='move' && status!=='예비' && levels.includes(input.to) && input.to!==level)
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
        return {id,...edit};
      });
      return reply(200,{feature:'staff-selection/v1',changes});
    } catch { return reply(503); }
  };
}
