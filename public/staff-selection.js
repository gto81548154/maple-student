// The server supplies only the groups assigned to this login. No local persistence.
function element(tag,cls='',text=''){
  const node=document.createElement(tag);
  if (cls) node.className=cls;
  node.textContent=text;
  return node;
}
function button(text,cls,run){
  const b=element('button',cls,text);
  b.type='button';
  b.onclick=run;
  return b;
}
const levels=[1,2,3,4,5];
const title=(group,level)=>group.title+' '+level+'단계';
const kept=(group,level)=>group.rows.filter(w=>w.level===level && w.status==='남김').length;

export function mountSelection({shelf,panel,auth,goShelf,open,scrollTop}){
  const css=element('link');
  css.rel='stylesheet';
  css.href='/staff-selection.css';
  document.head.append(css);
  shelf.className=panel.className='ss';
  const ready='누를 때마다 바로 저장됩니다.';
  let groups=[], active='', level=1, busy=false, notice=ready;
  let spare=false;
  let lastPick=null;
  let clearExport=()=>{};
  const current=()=>groups.find(g=>g.key===active);
  const layout=on=>{
    document.documentElement.classList.toggle('ss-open',on);
    window.frameElement?.toggleAttribute('data-staff-selection',on);
    panel.hidden=!on;
  };
  function leave(){
    if (!active) return;
    clearExport();
    active='';
    layout(false);
    panel.replaceChildren();
  }
  function back(){
    if (!active) return false;
    if (dismissMenu()) return true;
    goShelf();
    return true;
  }
  async function request(change){
    // Older WebKit lacks AbortSignal.timeout. Include response parsing in the same deadline.
    const controller=typeof AbortController==='function'?new AbortController():null;
    let timer;
    const deadline=new Promise((_,reject)=>{
      timer=setTimeout(()=>{
        reject(Error('응답 시간 초과'));
        controller?.abort();
      },15000);
    });
    try {
      return await Promise.race([send(change,controller?.signal),deadline]);
    } finally { clearTimeout(timer); }
  }
  async function send(change,signal){
    const url=new URL(auth.api+'/voca/staff-selection');
    url.searchParams.set('id',auth.id);
    const headers={};
    if (new URLSearchParams(location.search).has('tablet')) url.searchParams.set('t',auth.t);
    else headers.Authorization='Bearer '+auth.t;
    if (change) headers['Content-Type']='application/json';
    const r=await fetch(url.href,{headers,method:change?'PUT':'GET',
      body:change ? JSON.stringify(change) : undefined,
      cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      signal});
    if (!r.ok) throw Object.assign(Error('단어 선별'),{status:r.status});
    const data=await r.json();
    if (data?.feature!=='staff-selection/v1') throw Object.assign(Error('선별 서버 확인 필요'),{status:404});
    return data;
  }
  function showFailure(err,message,initial=false){
    // A transient network failure must not replace a loaded list or its scroll position.
    if (![401,403,404].includes(err.status) && !initial){
      if (!active) return;
      notice=message;
      panel.querySelector('.ss-status').textContent=notice;
      return;
    }
    if (active) goShelf();
    leave();
    groups=[];
    shelf.replaceChildren();
    shelf.hidden=err.status===401 || err.status===403;
    if (shelf.hidden) return;
    const alert=element('div','ss-error');
    alert.setAttribute('role','alert');
    alert.append(element('p','',err.status===404?
      '시험용 단어장 기능을 찾을 수 없습니다. 원장님께 서버 버전 확인을 요청해 주세요.':
      '시험용 단어장을 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.'),
      button('다시 불러오기','ss-plain',refresh));
    shelf.append(alert);
  }
  async function refresh(message){
    if (busy) return;
    const initial=!active;
    lock(true);
    try {
      const data=await request();
      if (!data.groups?.length) throw Error('목록 없음');
      groups=data.groups;
      notice=typeof message==='string'?message:ready;
      renderShelf();
      if (active && !current()) goShelf();
      if (active) draw(panel.querySelector('.ss-list')?.scrollTop);
    } catch(err){
      showFailure(err,typeof message==='string' ?
        '다른 변경이 있습니다. 연결 후 새로 읽기를 눌러 주세요.' :
        '새로 읽지 못했습니다. 연결 후 다시 시도해 주세요.',initial);
    } finally { lock(false); }
  }
  function lock(locked){
    busy=locked;
    if (locked) clearExport();
    for (const node of [shelf,panel]) {
      node.querySelectorAll('button,select').forEach(b=>b.disabled=locked);
      node.setAttribute('aria-busy',String(locked));
    }
  }
  async function change(w,action,to){
    if (busy || !active) return;
    const group=current();
    const y=panel.querySelector('.ss-list').scrollTop;
    lock(true);
    panel.querySelector('.ss-status').textContent='저장 중…';
    try {
      const {changes}=await request({id:w.id,rev:w.rev,action,to});
      const updates=new Map(changes.map(x=>[x.id,x]));
      if (!updates.has(w.id)) throw Error('저장 결과 없음');
      for (const item of group.rows) if (updates.has(item.id)) Object.assign(item,updates.get(item.id));
      notice=w.word+(action==='include'?' · 단어에 넣었습니다.':
        action==='move'?' · '+to+'단계로 옮겼습니다.':' · 저장됨');
      renderShelf();
      if (active) draw(y,w.id);
      lock(false);
    } catch(e){
      lock(false);
      if (e.status===409)
        await refresh('다른 변경이 있어 최신 내용을 불러왔습니다. 확인 후 다시 선택해 주세요.');
      else showFailure(e,'저장 확인 실패. 연결 후 다시 눌러 주세요.');
    }
  }
  async function exportLatest(){
    if (busy || !active) return;
    lock(true);
    const y=panel.querySelector('.ss-list').scrollTop;
    panel.querySelector('.ss-status').textContent='최신 기록을 확인하고 있습니다…';
    try {
      const [data,{prepareExport}]=await Promise.all([request(),import('/staff-export.js')]);
      if (!active) return;
      groups=data.groups;
      if (!current()) throw Object.assign(Error('권한 확인'),{status:403});
      const file=prepareExport(groups);
      notice=file.manual?'엑셀 파일을 준비했습니다. 아래에서 저장 방법을 선택해 주세요.':
        '최신 기록으로 엑셀 파일을 만들었습니다.';
      renderShelf();
      draw(y);
      if (file.manual) {
        const area=element('div','ss-save');
        const link=element('a','ss-plain','파일 내려받기');
        link.href=URL.createObjectURL(file.blob);
        link.download=file.name;
        area.append(link);
        if (file.share) area.append(button('공유 · 파일에 저장','ss-export',async()=>{
          try { await file.share(); }
          catch(error){
            if (error.name!=='AbortError' && area.isConnected)
              panel.querySelector('.ss-status').textContent='공유할 수 없습니다. 파일 내려받기를 눌러 주세요.';
          }
        }));
        panel.querySelector('.ss-main').append(area);
        clearExport=()=>{
          URL.revokeObjectURL(link.href);
          area.remove();
          clearExport=()=>{};
        };
        area.scrollIntoView({block:'nearest'});
      } else file.save();
    } catch(e){
      showFailure(e,'내려받지 못했습니다. 다시 시도해 주세요.');
    } finally { lock(false); }
  }
  function select(key,n){
    if (busy) return;
    const first=!active;
    active=key;
    level=n;
    notice=ready;
    spare=false;
    layout(true);
    draw();
    if (first) open();
    else scrollTop();
  }
  function choices(side){
    const nav=element('div','ss-nav');
    for (const group of groups) {
      const block=element('div','ss-block');
      const hint=group.key==='jigak' ? '동사' : '형부전접';
      const head=element('h3','',group.title);
      head.append(element('small','',hint));
      block.append(head);
      const grid=element('div','ss-levels');
      for (const n of levels) {
        const count=kept(group,n);
        const b=button(n+'단계','ss-level',()=>select(group.key,n));
        b.append(element('span','',count+' / 200'));
        b.setAttribute('aria-label',title(group,n)+' · 남은 단어 '+count+' / 200');
        if (side && active===group.key && level===n) b.setAttribute('aria-current','true');
        grid.append(b);
      }
      block.append(grid);
      nav.append(block);
    }
    return nav;
  }
  function renderShelf(){
    shelf.hidden=false;
    shelf.replaceChildren(choices(false));
  }
  function dismissMenu(){
    const menu=panel.querySelector('.ss-menu');
    if (!menu) return false;
    menu.remove();
    return true;
  }
  function attachMoves(list,rows){
    const words=new Map(rows.map(w=>[w.id,w]));
    const find=e=>e.target.closest('[data-word]');
    let press=null;
    let held=null;
    function cancel(){
      clearTimeout(press?.timer);
      press=null;
    }
    function showMenu(row,x,y,fromHold=false){
      cancel();
      if (busy || !row?.isConnected) return;
      dismissMenu();
      const w=words.get(row.dataset.word);
      const menu=element('div','ss-menu');
      // A touch that opened the menu can never choose a destination. A later
      // click must come from a new press and release on the same button.
      let selected=null;
      if (fromHold) menu.dataset.holding='true';
      menu.onpointerdown=e=>{
        if (menu.dataset.holding || !e.isPrimary || e.button!==0) return;
        selected={id:e.pointerId,target:e.target,up:false};
      };
      menu.onpointerup=e=>{
        if (selected?.id===e.pointerId && selected.target===e.target)
          selected.up=document.elementFromPoint(e.clientX,e.clientY)===selected.target;
      };
      menu.onpointercancel=()=>{selected=null;};
      menu.onkeydown=e=>{
        if (!menu.dataset.holding && (e.key==='Enter' || e.key===' ')) selected={target:e.target,up:true};
      };
      menu.setAttribute('role','group');
      menu.setAttribute('aria-label',w.word+' 단계 옮기기');
      menu.append(element('div','ss-menu-title',w.word+' · 단계 옮기기'));
      for (const n of levels) {
        const b=button(n===level?n+'단계 (지금)':n+'단계로','ss-destination',e=>{
          if (busy || menu.dataset.holding || !selected?.up || selected.target!==b){
            e.preventDefault();
            return;
          }
          dismissMenu();
          change(w,'move',n);
        });
        b.disabled=n===level;
        menu.append(b);
      }
      list.append(menu);
      const bounds=list.getBoundingClientRect();
      const clamp=(v,max)=>Math.max(2,Math.min(v,max-3));
      menu.style.left=clamp(x-bounds.left,list.clientWidth-menu.offsetWidth)+'px';
      menu.style.top=(list.scrollTop+clamp(y-bounds.top-24,list.clientHeight-menu.offsetHeight))+'px';
      if (!fromHold) menu.querySelector('button:not(:disabled)').focus({preventScroll:true});
    }
    list.oncontextmenu=e=>{
      const row=find(e);
      if (!row) return;
      e.preventDefault();
      if (list.querySelector('.ss-menu') && e.pointerType!=='mouse') return;
      if (e.pointerType==='touch' || e.pointerType==='pen' || press) return;
      showMenu(row,e.clientX,e.clientY);
    };
    list.onkeydown=e=>{
      const row=find(e);
      if (row && (e.key==='ContextMenu' || (e.shiftKey && e.key==='F10'))){
        const r=row.getBoundingClientRect();
        e.preventDefault();
        showMenu(row,r.left+35,r.top+20);
      }
    };
    list.onpointerdown=e=>{
      cancel();
      const row=find(e);
      if (!e.isPrimary || !row || e.pointerType==='mouse' || e.target.closest('button')) return;
      const {clientX:x,clientY:y}=e;
      const id=e.pointerId;
      press={x,y,timer:setTimeout(()=>{
        if (!row.isConnected || busy) return;
        held=id;
        if (list.hasPointerCapture?.(id)===false) {
          try{list.setPointerCapture(id);}catch{ /* Some pens do not support capture. */ }
        }
        showMenu(row,x,y,true);
      },520)};
    };
    list.onpointermove=e=>{
      if (press && Math.hypot(e.clientX-press.x,e.clientY-press.y)>10) cancel();
    };
    function release(e){
      if (e.type==='lostpointercapture' && e.target!==list) return;
      cancel();
      if (held!==e.pointerId) return;
      held=null;
      const menu=list.querySelector('.ss-menu');
      if (menu) delete menu.dataset.holding;
      if (e.type==='pointerup' && e.cancelable) e.preventDefault();
    }
    list.onpointerup=list.onpointercancel=list.onlostpointercapture=release;
    list.onpointerleave=cancel;
    list.addEventListener('click',e=>{
      if (list.querySelector('.ss-menu') && !e.target.closest('.ss-menu')){
        e.preventDefault();
        e.stopPropagation();
      }
    },true);
    list.onscroll=()=>{cancel();dismissMenu();};
  }
  document.addEventListener('pointerdown',e=>{
    if (active && !e.target.closest('.ss-menu')) dismissMenu();
  },true);
  document.addEventListener('keydown',e=>{
    if (active && e.key==='Escape') dismissMenu();
  });
  function line(w){
    const row=element('div','ss-row');
    row.dataset.word=w.id;
    const english=element('strong','ss-word',w.word);
    if (w.original!==w.level) english.append(element('span','ss-tag',w.original+'단계에서 옴'));
    const meaning=element('div','ss-meaning',w.meaning);
    if (w.check) meaning.append(element('span','ss-tag','뜻 확인'));
    if (spare) meaning.append(element('div','ss-reason',w.reason));
    if (!spare && w.initial==='예비') english.append(element('span','ss-tag','예비에서 추가'));
    row.append(element('span','ss-number',w.num??'—'),english,meaning);
    const out=w.status==='뺌';
    row.classList.toggle('ss-out',out);
    const action=button(spare?'넣기':out?'되돌리기':'빼기','ss-plain ss-action',e=>{
      // 예비 단어가 사라져 같은 자리에 다음 줄이 올라와도 두 번째 탭으로 처리하지 않는다.
      if (spare && e.detail && lastPick && e.timeStamp-lastPick.t<380 &&
        Math.hypot(e.clientX-lastPick.x,e.clientY-lastPick.y)<16) return;
      lastPick=spare && e.detail ? {t:e.timeStamp,x:e.clientX,y:e.clientY} : null;
      change(w,spare?'include':out?'restore':'remove');
    });
    action.setAttribute('aria-label',w.word+' '+action.textContent);
    row.append(action);
    return row;
  }
  function draw(y=0,focus=''){
    clearExport();
    const group=current();
    const layout=element('div','ss-layout');
    const main=element('div','ss-main');
    const head=element('div','ss-head');
    head.append(element('h2','',title(group,level)),element('b','ss-count','남은 단어 '+kept(group,level)+' / 200'));
    const part=group.rows.filter(w=>w.level===level);
    const rows=part.filter(w=>(w.status==='예비')===spare);
    const tools=element('div','ss-tools');
    const tabs=element('div','ss-tabs');
    for (const s of [false,true]){
      const label=(s?'예비 단어 ':'단어 ')+part.filter(w=>(w.status==='예비')===s).length;
      const tab=button(label,'ss-tab',()=>{ if (!busy && spare!==s){ spare=s; notice=ready; draw(); } });
      tab.setAttribute('aria-pressed',String(spare===s));
      tabs.append(tab);
    }
    tools.append(tabs);
    if (!spare) tools.append(element('small','ss-help','단계 옮기기 · 오른쪽 클릭 또는 길게 누르기'));
    const list=element('div','ss-list');
    list.setAttribute('aria-label',title(group,level));
    list.tabIndex=0;
    const labels=element('div','ss-row ss-labels');
    for (const label of ['번호','단어','뜻','']) labels.append(element('span','',label));
    list.append(labels,...rows.map(line));
    if (!spare) attachMoves(list,rows);
    if (!rows.length) list.append(element('p','ss-empty',spare?'예비 단어를 모두 넣었습니다.':'이 단계에는 단어가 없습니다.'));
    const foot=element('div','ss-foot');
    const status=element('span','ss-status',notice);
    status.setAttribute('role','status');
    foot.append(status,button('새로 읽기','ss-plain',refresh),
      button('엑셀로 내려받기','ss-export',exportLatest));
    main.append(head,tools,list,foot);
    const picker=element('select','ss-select');
    picker.setAttribute('aria-label','시험용 단어장 선택');
    for (const item of groups) for (const n of levels){
      const option=element('option','',title(item,n)+' · '+kept(item,n)+' / 200');
      option.value=item.key+'-'+n;
      option.selected=item.key===active && n===level;
      picker.append(option);
    }
    picker.onchange=()=>{
      const [key,n]=picker.value.split('-');
      select(key,Number(n));
    };
    try { panel.style.setProperty('--ss-height',(window.parent.innerHeight-390)+'px'); } catch {}
    layout.append(choices(true),picker,main);
    panel.replaceChildren(layout);
    list.scrollTop=y;
    if (focus) list.querySelector('[data-word="'+focus+'"] .ss-action')?.focus({preventScroll:true});
  }
  return {back,leave,refresh};
}
