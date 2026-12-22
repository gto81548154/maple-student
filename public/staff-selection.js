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
  let groups=[], active='', level=1, busy=false;
  const current=()=>groups.find(g=>g.key===active);
  const layout=on=>{
    document.documentElement.classList.toggle('ss-open',on);
    window.frameElement?.toggleAttribute('data-staff-selection',on);
    panel.hidden=!on;
  };
  function leave(){
    if (!active) return;
    active='';
    layout(false);
    panel.replaceChildren();
  }
  function back(){
    if (!active) return false;
    goShelf();
    return true;
  }
  async function request(change){
    const url=new URL(auth.api+'/voca/staff-selection');
    url.searchParams.set('id',auth.id);
    const headers={};
    if (new URLSearchParams(location.search).has('tablet')) url.searchParams.set('t',auth.t);
    else headers.Authorization='Bearer '+auth.t;
    if (change) headers['Content-Type']='application/json';
    const r=await fetch(url.href,{headers,method:change?'PUT':'GET',
      body:change ? JSON.stringify(change) : undefined,
      cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      signal:AbortSignal.timeout(15000)});
    if (!r.ok) throw Object.assign(Error('단어 선별'),{status:r.status});
    return r.json();
  }
  function fallback(err){
    leave();
    groups=[];
    shelf.replaceChildren();
    shelf.hidden=err.status===403 || err.status===404;
    if (!shelf.hidden) shelf.append(button('시험용 단어장 다시 불러오기','ss-plain',refresh));
  }
  async function refresh(){
    if (busy) return;
    busy=true;
    try {
      const data=await request();
      if (!data.groups?.length) throw Error('목록 없음');
      groups=data.groups;
      renderShelf();
      if (active && !current()) goShelf();
      if (active) draw();
    } catch(err){
      if (active) goShelf();
      fallback(err);
    } finally { busy=false; }
  }
  function select(key,n){
    if (busy) return;
    const first=!active;
    active=key;
    level=n;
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
  function line(w){
    const row=element('div','ss-row');
    row.dataset.word=w.id;
    const english=element('strong','ss-word',w.word);
    const meaning=element('div','ss-meaning',w.meaning);
    if (w.check) meaning.append(element('span','ss-tag','뜻 확인'));
    row.append(element('span','ss-number',w.num??'—'),english,meaning);
    return row;
  }
  function draw(){
    const group=current();
    const layout=element('div','ss-layout');
    const main=element('div','ss-main');
    const head=element('div','ss-head');
    head.append(element('h2','',title(group,level)),element('b','ss-count','남은 단어 '+kept(group,level)+' / 200'));
    const rows=group.rows.filter(w=>w.level===level && w.status!=='예비');
    const list=element('div','ss-list');
    list.setAttribute('aria-label',title(group,level));
    list.tabIndex=0;
    const labels=element('div','ss-row ss-labels');
    for (const label of ['번호','단어','뜻','']) labels.append(element('span','',label));
    list.append(labels,...rows.map(line));
    main.append(head,list);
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
  }
  return {back,leave,refresh};
}
