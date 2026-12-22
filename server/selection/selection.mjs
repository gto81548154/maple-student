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
    if (!token) return reply(403);
    let user;
    try { user=await auth.assertTeacherAccess(env,tid,token); }
    catch(err){ return reply(err?.status===403 ? 403 : 503); }
    if (!user || String(user.id)!==tid) return reply(403);
    const owner=tid===auth.TEACHER_OWNER_ID;
    const allowed=keys.filter(k=>owner || accounts[k]===tid);
    if (!allowed.length) return reply(403);
    try {
      if (request.method==='GET') {
        const groups=await Promise.all(allowed.map(async key=>{
          const {edits}=await read(env.PRINT_FILES,key);
          return {key,title:books[key].title,rows:books[key].rows.map(row=>present(row,edits))};
        }));
        return reply(200,{groups});
      }
      return reply(405);
    } catch { return reply(503); }
  };
}
