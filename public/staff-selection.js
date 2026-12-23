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

const goal=200;
const gap=n=>n>goal?'-'+(n-goal):n<goal?'+'+(goal-n):'목표 달성';
const guidance=n=>n>goal?(n-goal)+'개 더 빼기':n<goal?(goal-n)+'개 더 넣기':'목표 달성';
const alphabet=(a,b)=>a.word.localeCompare(b.word,'en');

// Compare the decisions for the same original words, even after a move.
function comparison(group,level) {
  const part=group.rows.filter(w=>w.original===level);
  const sections=[
    ['선생님만 뺌',part.filter(w=>!w.aiRemoved && w.status==='뺌')],
    ['AI만 뺌',part.filter(w=>w.aiRemoved && w.status!=='뺌')],
    ['둘 다 뺌',part.filter(w=>w.aiRemoved && w.status==='뺌')]
  ];
  const box=element('div','ss-comparison');
  const teacher=sections[0][1].length+sections[2][1].length;
  const ai=sections[1][1].length+sections[2][1].length;
  box.append(element('p','ss-summary','원래 '+level+'단계 '+part.length+'개 중 선생님 '+teacher+'개 · AI '+ai+'개 제외 · 둘 다 뺌 '+sections[2][1].length+'개'));
  for (const [label,words] of sections){
    const details=element('details','ss-group');
    details.open=words.length>0;
    details.append(element('summary','',label+' '+words.length+'개'));
    for (const w of words){
      const item=element('div','ss-pair');
      const english=element('strong','ss-word',w.word);
      if (w.level!==level) english.append(element('span','ss-tag','현재 '+w.level+'단계'));
      const meaning=element('div','ss-meaning',w.meaning);
      if (w.aiRemoved) meaning.append(element('div','ss-reason','AI 제외 이유 · '+w.reason));
      item.append(english,meaning);
      details.append(item);
    }
    if(!words.length) details.append(element('p','ss-empty','해당 단어가 없습니다.'));
    box.append(details);
  }
  return box;
}

export function mountSelection({shelf,panel,auth,goShelf,open,scrollTop}){
  const css=element('link');
  css.rel='stylesheet';
  css.href='/staff-selection.css?self=2';
  document.head.append(css);
  shelf.className=panel.className='ss';
  const ready='누를 때마다 바로 저장됩니다.';
  let groups=[], active='', level=1, busy=false, notice=ready;
  let view='all';
  let unavailable=[], pending=null, acknowledge=false;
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
    url.searchParams.set('mode','self');
    const headers={};
    if (new URLSearchParams(location.search).has('tablet')) url.searchParams.set('t',auth.t);
    else headers.Authorization='Bearer '+auth.t;
    if (change) headers['Content-Type']='application/json';
    const r=await fetch(url.href,{headers,method:change?'PUT':'GET',
      body:change ? JSON.stringify(change) : undefined,
      cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      signal});
    if (!r.ok) {
      const detail=await r.json().catch(()=>null);
      throw Object.assign(Error('단어 선별'),{status:r.status,login:detail?.loginRequired===true,
        unavailable:r.status===503 && Array.isArray(detail?.unavailable)?detail.unavailable:[]});
    }
    const data=await r.json();
    if (data?.feature!=='staff-selection/self-v2') throw Object.assign(Error('선별 서버 확인 필요'),{status:404});
    return data;
  }
  function showFailure(err,message,initial=false){
    // A transient network failure must not replace a loaded list or its scroll position.
    if (![401,403,404].includes(err.status) && !err.unavailable?.length && !initial){
      if (!active) return;
      notice=message;
      panel.querySelector('.ss-status').textContent=notice;
      return;
    }
    const login=err.status===401 || (err.status===403 && (err.login || groups.length>0));
    if (active) goShelf();
    leave();
    groups=[];
    pending=null;
    acknowledge=false;
    unavailable=[];
    shelf.replaceChildren();
    shelf.hidden=err.status===403 && !login;
    if (shelf.hidden) return;
    const alert=element('div','ss-error');
    alert.setAttribute('role','alert');
    alert.append(element('p','',login?'다시 로그인해 주세요. 계속 보이지 않으면 담당 권한을 확인해 주세요.':
      err.unavailable?.length?err.unavailable.map(x=>x.title).join(', ')+' 기록 확인 필요. 원장님께 알려 주세요.':
      err.status===404?
      '시험용 단어장 기능을 찾을 수 없습니다. 원장님께 서버 버전 확인을 요청해 주세요.':
      '시험용 단어장을 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.'),
      button('다시 불러오기','ss-plain',refresh));
    shelf.append(alert);
  }
  function applyBooks(data){
    if (!data.groups?.length) throw Error('목록 없음');
    groups=data.groups;
    unavailable=data.unavailable||[];
    renderShelf();
    if (active && !current()) goShelf();
  }
  function resolved(edit){
    const now=groups.find(g=>g.key===edit.key)?.rows.find(w=>w.id===edit.id);
    if (!now) return '기록을 확인할 수 없습니다. 책장을 확인해 주세요.';
    if (now.rev===edit.rev) return edit.word+' · 아직 저장되지 않았습니다. 현재 상태를 확인해 주세요.';
    if (now.status===edit.status && now.level===edit.level)
      return edit.word+' · 이미 저장되었습니다. 다시 누르지 마세요.';
    return edit.word+' · 다른 변경이 있습니다. 최신 상태를 확인해 주세요.';
  }
  // The write might already have committed. Reconcile by immutable ID, never by row position.
  async function reloadBooks(){
    const data=await request();
    const edit=pending;
    applyBooks(data);
    pending=null;
    acknowledge=Boolean(active && edit);
    notice=edit ? (edit.conflict?'다른 변경이 있어 최신 내용을 불러왔습니다. ':'')+resolved(edit) : ready;
    if (active) draw(panel.querySelector('.ss-list')?.scrollTop);
  }
  async function refresh(){
    if (busy) return;
    const initial=!active;
    lock(true);
    try {
      await reloadBooks();
    } catch(err){
      showFailure(err,pending ?
        '저장 여부 미확인. 연결 후 새로 읽기를 눌러 주세요.' :
        '새로 읽지 못했습니다. 연결 후 다시 시도해 주세요.',initial);
    } finally { lock(false); }
  }
  function lock(locked){
    busy=locked;
    if (locked) clearExport();
    for (const node of [shelf,panel]) {
      node.querySelectorAll('button,select').forEach(b=>{
        b.disabled=locked || (!!pending && b.matches('.ss-export')) ||
          ((!!pending || acknowledge) && b.matches('.ss-action'));
      });
      node.setAttribute('aria-busy',String(locked));
    }
  }
  async function change(w,action,to){
    if (busy || !active || pending || acknowledge) return;
    const group=current();
    const edit={key:group.key,id:w.id,word:w.word,rev:w.rev,level:to??w.level,
      status:action==='move'?w.status:action==='remove'?'뺌':'남김'};
    const y=panel.querySelector('.ss-list').scrollTop;
    lock(true);
    panel.querySelector('.ss-status').textContent='저장 중…';
    try {
      const {changes}=await request({id:w.id,rev:w.rev,action,to});
      const updates=new Map(changes.map(x=>[x.id,x]));
      if (!updates.has(w.id)) throw Error('저장 결과 없음');
      let others=0;
      for (const item of group.rows){
        const update=updates.get(item.id);
        if (!update || update.rev<=item.rev) continue;
        if (item.id!==edit.id) others++;
        Object.assign(item,update);
      }
      notice=w.word+(action==='move'?' · '+to+'단계로 옮겼습니다.':' · 저장됨');
      if (others) notice+=' 다른 분이 바꾼 '+others+'개도 반영했습니다.';
      renderShelf();
      if (active) draw(y,w.id);
    } catch(e){
      if ([401,403,404].includes(e.status)) return showFailure(e,'');
      pending={...edit,conflict:e.status===409};
      if (active) panel.querySelector('.ss-status').textContent=edit.word+' · 저장 여부를 확인하고 있습니다…';
      try { await reloadBooks(); }
      catch(error){
        showFailure(error,'저장 여부 미확인. 연결 후 새로 읽기를 눌러 주세요.');
      }
    } finally { lock(false); }
  }
  async function exportLatest(){
    if (busy || !active || pending) return;
    lock(true);
    const y=panel.querySelector('.ss-list').scrollTop;
    panel.querySelector('.ss-status').textContent='최신 기록을 확인하고 있습니다…';
    try {
      const [data,{prepareExport}]=await Promise.all([request(),import('/staff-export.js?self=2')]);
      if (!active) return;
      applyBooks(data);
      if (!active) return;
      acknowledge=false;
      if (unavailable.length){
        notice='일부 기록을 읽을 수 없어 엑셀을 만들지 않았습니다. 새로 읽기를 눌러 주세요.';
        draw(y);
        return;
      }
      const file=prepareExport(groups);
      notice=file.manual?'엑셀 파일을 준비했습니다. 아래에서 저장 방법을 선택해 주세요.':
        '최신 기록으로 엑셀 파일을 만들었습니다.';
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
    if (!pending && !acknowledge) notice=ready;
    view='all';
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
      head.append(element('small','',hint),element('small','ss-goal','목표 '+goal+'개'));
      block.append(head);
      const grid=element('div','ss-levels');
      for (const n of levels) {
        const count=kept(group,n);
        const b=button(n+'단계','ss-level',()=>select(group.key,n));
        const tally=element('span','ss-tally',count+'개');
        tally.append(element('b',count===goal?'ss-met':'ss-gap',gap(count)));
        b.append(tally);
        b.setAttribute('aria-label',title(group,n)+' · 남은 단어 '+count+'개 · '+guidance(count));
        if (side && active===group.key && level===n) b.setAttribute('aria-current','true');
        grid.append(b);
      }
      block.append(grid);
      nav.append(block);
    }
    if (unavailable.length){
      const warning=element('div','ss-error');
      warning.setAttribute('role','alert');
      warning.append(element('p','',unavailable.map(g=>g.title).join(', ')+' · 기록 확인 필요'),
        button('다시 불러오기','ss-plain',refresh));
      nav.append(warning);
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
      if (busy || pending || acknowledge || !row?.isConnected) return;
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
  // A click may be synthesized after the menu has disappeared. Consume that
  // gesture until the next real press, even if its final target has changed.
  let closing=false;
  function consume(e){
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  document.addEventListener('pointerdown',e=>{
    if (!e.isPrimary) return;
    closing=!!(active && !e.target.closest('.ss-menu') && dismissMenu());
    if (closing) consume(e);
  },true);
  for (const type of ['click','contextmenu','auxclick']){
    document.addEventListener(type,e=>{
      if (closing || (type==='click' && active && !e.target.closest('.ss-menu') && dismissMenu())) consume(e);
    },true);
  }
  document.addEventListener('keydown',e=>{
    closing=false;
    if (active && e.key==='Escape') dismissMenu();
  });
  function changedAt(time){
    const d=new Date(Date.parse(time)+32400000);
    return (d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일 '+d.getUTCHours()+':'+String(d.getUTCMinutes()).padStart(2,'0');
  }
  function line(w,number){
    const row=element('div','ss-row');
    row.dataset.word=w.id;
    const english=element('strong','ss-word',w.word);
    if (w.original!==w.level) english.append(element('span','ss-tag',w.original+'단계에서 옴'));
    const meaning=element('div','ss-meaning',w.meaning);
    if (w.check) meaning.append(element('span','ss-tag','뜻 확인'));
    // 한 번이라도 바꾼 단어에만 마지막으로 바꾼 사람과 한국 시각을 보여 준다.
    // .ss-editor는 inline-block이어야 뺀 단어의 취소선이 사람 이름까지 내려오지 않는다.
    if (w.editor && w.time) meaning.append(element('div','ss-editor',w.editor+' · '+changedAt(w.time)+'에 바꿈'));
    row.append(element('span','ss-number',number),english,meaning);
    const out=w.status==='뺌';
    row.classList.toggle('ss-out',out);
    const action=button(out?'되돌리기':'빼기','ss-plain ss-action',e=>{
      // A restored row leaves the removed list. Ignore a second tap at the same position.
      if (view==='removed' && e.detail && lastPick && e.timeStamp-lastPick.t<380 &&
        Math.hypot(e.clientX-lastPick.x,e.clientY-lastPick.y)<16) return;
      lastPick=view==='removed' && e.detail ? {t:e.timeStamp,x:e.clientX,y:e.clientY} : null;
      change(w,out?'restore':'remove');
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
    const part=group.rows.filter(w=>w.level===level).sort(alphabet);
    const removed=part.filter(w=>w.status==='뺌').length;
    const count=part.length-removed;
    const tally=element('div','ss-progress');
    tally.append(element('b','ss-count','남은 단어 '+count+'개'),
      element('span','ss-guide','목표 '+goal+'개 · '+guidance(count)));
    head.append(element('h2','',title(group,level)),tally);
    const tools=element('div','ss-tools');
    const tabs=element('div','ss-tabs');
    const modes=[['all','전체 '+part.length],['removed','뺀 단어 '+removed]];
    if (typeof group.rows[0]?.aiRemoved==='boolean') modes.push(['compare','AI 비교']);
    if (!modes.some(([key])=>key===view)) view='all';
    for (const [key,label] of modes){
      const tab=button(label,'ss-tab',()=>{
        if (busy || view===key) return;
        view=key;
        if (!pending && !acknowledge) notice=ready;
        draw();
      });
      tab.setAttribute('aria-pressed',String(view===key));
      tabs.append(tab);
    }
    tools.append(tabs);
    const list=element('div','ss-list');
    list.setAttribute('aria-label',title(group,level));
    list.tabIndex=0;
    if (view==='compare'){
      tools.append(element('small','ss-help','원래 단계 기준 · 새로 읽기로 최신 결과 확인'));
      list.append(comparison(group,level));
    } else {
      tools.append(element('small','ss-help','단계 옮기기 · 오른쪽 클릭 또는 길게 누르기'));
      const labels=element('div','ss-row ss-labels');
      for (const label of ['번호','단어','뜻','']) labels.append(element('span','',label));
      list.append(labels);
      part.forEach((word,i)=>{
        if (view==='all' || word.status==='뺌') list.append(line(word,i+1));
      });
      attachMoves(list,part);
      if ((view==='removed' && !removed) || !part.length)
        list.append(element('p','ss-empty',view==='removed'?'아직 뺀 단어가 없습니다.':'이 단계에는 단어가 없습니다.'));
    }
    const foot=element('div','ss-foot');
    const status=element('span','ss-status',view==='compare' && notice===ready?
      '비교는 보기 전용입니다. 엑셀에는 선생님 선별 결과가 담깁니다.':notice);
    status.setAttribute('role','status');
    foot.append(status);
    if (acknowledge) foot.append(button('확인','ss-plain ss-ack',()=>{
      acknowledge=false;
      notice=ready;
      draw(list.scrollTop);
    }));
    foot.append(button('새로 읽기','ss-plain',refresh),
      button('엑셀로 내려받기','ss-export',exportLatest));
    main.append(head,tools,list,foot);
    const picker=element('select','ss-select');
    picker.setAttribute('aria-label','시험용 단어장 선택');
    for (const item of groups) for (const n of levels){
      const option=element('option','',title(item,n)+' · '+kept(item,n)+'개 ('+gap(kept(item,n))+')');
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
    if (pending || acknowledge) lock(busy);
    list.scrollTop=y;
    if (focus) list.querySelector('[data-word="'+focus+'"] .ss-action')?.focus({preventScroll:true});
  }
  return {back,leave,refresh};
}
