'use strict';
(() => {
 const storageKey='state128-session-v1', getSaved=()=>{try{return sessionStorage.getItem(storageKey)||''}catch{return ''}}, putSaved=t=>{try{if(t)sessionStorage.setItem(storageKey,t);else sessionStorage.removeItem(storageKey)}catch{}};
 const isToken=t=>typeof t==='string'&&/^[a-f0-9]{64}$/i.test(t);
 const date=v=>new Date(v).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 async function request(name,action,args={},session=token){
  if(!isToken(session))throw Error('Войдите в профиль');
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
  try{const r=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/state128_'+name,{method:'POST',headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json'},body:JSON.stringify({session_token:session,action,args}),cache:'no-store',signal:ctrl.signal});let j;try{j=await r.json()}catch{throw Error('Ошибка сервера '+r.status)}if(!r.ok){const e=Error(j.code==='P0001'?j.message:'Ошибка сервера '+r.status);e.expired=j.code==='P0001'&&/Сессия истекла|Войдите в профиль/.test(j.message);throw e;}return j;}finally{clearTimeout(timer)}
 }
 const call=(action,args={},session=token)=>request('social',action,args,session);
 const community=(action,args={})=>request('community',action,args);
 const playersCall=(action,args={})=>request('players',action,args);
 const dialog=el('dialog',undefined,document.body);dialog.id='socialDialog';dialog.setAttribute('aria-labelledby','socialTitle');
 const header=el('div',undefined,dialog);header.className='social-head';const heading=el('h2','',header);heading.id='socialTitle';const close=btn('×',header,()=>dialog.close());close.className='social-close';close.setAttribute('aria-label','Закрыть');
 const status=el('div','',dialog);status.className='social-status';status.setAttribute('role','status');const body=el('div',undefined,dialog);body.className='social-body';
 const toast=btn('',document.body,()=>show('notifications'));toast.id='socialToast';toast.hidden=true;let toastTimer;
 const bell=btn('',document.querySelector('main>header'),()=>show('notifications'));bell.id='socialBell';bell.setAttribute('aria-label','Уведомления');
 bell.innerHTML='<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="bellGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff5c7"/><stop offset=".35" stop-color="#ffd675"/><stop offset=".65" stop-color="#a96b17"/><stop offset="1" stop-color="#ffe2a0"/></linearGradient></defs><path d="M24 3c-3 0-5 2-5 5v1C9 11 9 23 8 29l-4 5c-1 2 0 4 3 4h34c3 0 4-2 3-4l-4-5c-1-6-1-18-11-20V8c0-3-2-5-5-5Z" fill="url(#bellGold)" stroke="#805016" stroke-width="1.5"/><path d="M19 40h10c0 3-2 5-5 5s-5-2-5-5Z" fill="#ffd379" stroke="#8c561b"/><path d="M13 25c0-8 3-12 8-14" fill="none" stroke="#fff2bd" stroke-width="2.5" stroke-linecap="round"/></svg>';
 const badge=el('span','',bell);badge.className='social-badge';badge.hidden=true;
 const menuButton=btn('', $('menu'),()=>show('dialogs'));el('span','✉',menuButton);const menuLabel=el('span','Личные сообщения',menuButton);el('span','›',menuButton);
 const playersButton=btn('', $('menu'),()=>show('players'));el('span','♟',playersButton);el('span','Игроки',playersButton);el('span','›',playersButton);
 let directoryQuery='',directoryPage=0;
 let mode='',peer='',generation=0,summary=null,lastToken='',lastCount=null,resuming=false,polling=false,threadState=null;
 function setStatus(s='',error=false){status.textContent=s;status.classList.toggle('error',error)}
 function card(parent=body){const c=el('div',undefined,parent);c.className='social-card';return c}
 function row(parent=body){const r=el('div',undefined,parent);r.className='social-actions';return r}
 function link(node,nick){if(!node||typeof nick!=='string'||!nick.trim()||/^(Не назначен|Не указаны|—)$/i.test(nick.trim()))return node;node.classList.add('social-nick');node.dataset.socialNick=nick;node.setAttribute('role','button');node.setAttribute('tabindex','0');node.setAttribute('aria-label','Профиль '+nick);return node;}
 window.State128Social=Object.freeze({link});
 document.addEventListener('click',e=>{const n=e.target.closest?.('[data-social-nick]');if(!n)return;e.preventDefault();e.stopPropagation();show('profile',n.dataset.socialNick==='@president'?n.textContent:n.dataset.socialNick)});
 document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('[data-social-nick]')){e.preventDefault();e.target.click()}});
 function markStructured(){const p=$('president');if(p&&p.textContent.trim()&&!/^(Не назначен|—)$/i.test(p.textContent.trim())){link(p,p.textContent.trim());p.dataset.socialNick='@president';}else if(p){p.removeAttribute('data-social-nick');p.removeAttribute('role');p.removeAttribute('tabindex');p.removeAttribute('aria-label');p.classList.remove('social-nick');}if(current==='violations')for(const h of $('entries').querySelectorAll('article h3'))link(h,h.textContent);}
 new MutationObserver(markStructured).observe($('president'),{childList:true,characterData:true,subtree:true});
 new MutationObserver(markStructured).observe($('entries'),{childList:true,subtree:true});
 const priorProfile=profile;profile=function(p){priorProfile(p);if(account){const h=p.querySelector('h3');if(h?.textContent===account.nick)link(h,account.nick);}};
 function loginNeeded(){if(dialog.open)dialog.close();open('profile');}
 function clearUI(){summary=null;lastCount=null;badge.hidden=true;menuLabel.textContent='Личные сообщения';toast.hidden=true;if(dialog.open)dialog.close();}
 function expired(t){if(token!==t)return;putSaved('');account=null;token='';admin=false;clearUI();render();notice('Сессия истекла. Войдите снова.');}
 const priorHeader=updateProfileButton;
 updateProfileButton=function(){priorHeader();if(account&&isToken(token)){if(lastToken!==token){lastToken=token;lastCount=null;summary=null;void poll();}putSaved(token);}else if(lastToken){lastToken='';putSaved('');clearUI();}};
 async function resume(){if(resuming||account||token||!online)return;const t=getSaved();if(!isToken(t)){if(t)putSaved('');return;}resuming=true;try{const a=await call('self',{},t);if(account||token||getSaved()!==t)return;if(!a||!a.nick||!['creator','admin','player'].includes(a.role))throw Error('Сессия недействительна');account={...a,token:t};token=t;admin=['creator','admin'].includes(a.role);render();notice('Вход восстановлен');}catch(e){if(!account&&!token&&getSaved()===t&&e.expired){putSaved('');notice('Сессия истекла. Войдите снова.');}}finally{resuming=false;}}
 window.addEventListener('pagehide',()=>{if(account&&isToken(token))putSaved(token)});
 function countOf(s){return Number(s?.unread||0)+Number(s?.events||0)+Number(s?.requests||0)}
 async function refreshSummary(){if(!account||!token)return;const t=token;const s=await call('summary');if(t!==token)return;const count=countOf(s);summary=s;badge.textContent=count>99?'99+':String(count);badge.hidden=!count;bell.setAttribute('aria-label',`Уведомления: ${count}`);menuLabel.textContent='Личные сообщения'+(s.unread?` (${s.unread})`:'');if(lastCount!==null&&count>lastCount&&!document.hidden&&!dialog.open){toast.textContent=`Новые уведомления · ${count}`;toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.hidden=true},5500);}lastCount=count;}
 async function poll(){if(polling||document.hidden)return;polling=true;const t=token;try{if(!account||!t){await resume();return;}await refreshSummary();if(dialog.open&&mode==='thread')await refreshThread();}catch(e){if(e.expired&&t)expired(t);}finally{polling=false;}}
 function alive(g,t){return g===generation&&t===token&&dialog.open;}
 function fail(e,g,t){if(e.expired){expired(t);return;}if(alive(g,t))setStatus(e.message,true);}
 dialog.addEventListener('close',()=>{generation++;mode='';peer='';threadState=null;body.replaceChildren();setStatus();});
 function show(which,nick=''){if(!account||!token){loginNeeded();return;}if(which==='profile'&&(!nick.trim()||/^(Не назначен|—)$/i.test(nick.trim())))return;const g=++generation,t=token;mode=which;peer=nick;threadState=null;body.replaceChildren();setStatus();heading.textContent=({notifications:'Уведомления',dialogs:'Личные сообщения',profile:'Профиль игрока',thread:'Личный чат',reports:'Жалобы на личные сообщения',players:'Игроки'})[which];if(!dialog.open)dialog.showModal();toast.hidden=true;const fn={notifications:notifications,dialogs:dialogs,profile:player,thread:thread,reports:reports,players:playersDirectory}[which];Promise.resolve(fn(g,t,nick)).catch(e=>fail(e,g,t));}
 function timeLine(parent,v){const n=el('small',date(v),parent);n.className='social-time';return n;}
 function frame(parent,m){const box=el('div',undefined,parent);box.className='social-avatar';if(window.State128Frames)window.State128Frames.mount(box,m.avatar,m.nick,m.creator||m.role==='creator'?17:m.president?16:m.avatar_frame);else el('span',m.nick?.[0]||'♙',box);return box;}
 async function player(g,t,nick){const m=await call('profile',{nick});if(!alive(g,t))return;const c=card();c.classList.add('social-profile');frame(c,m);el('h3',(m.tag?'['+m.tag+'] ':'')+m.nick,c);el('p',({creator:'Основатель сайта',admin:'Администратор',player:'Игрок'})[m.role]||'Игрок',c);if(m.president)el('p','Президент государства 128',c);if(m.rank)el('p',`R${m.rank} · ${m.name||m.tag}`,c);else el('p','Без альянса',c);if(m.nap)el('p','Участник NAP',c);if(m.nick===account.nick){btn('Мой профиль',c,()=>{dialog.close();open('profile')});return;}const r=row(c);if(!m.rank&&!m.blocked){const slot=el('div',undefined,c);void inviteControl(slot,m,g,t);}const b=btn('Написать сообщение',r,()=>show('thread',m.nick));b.disabled=m.blocked===true;if(!m.can_message&&!m.blocked)el('p','У игрока могут быть ограничения на новые сообщения.',c);btn(m.blocked_by_me?'Разблокировать':'Заблокировать',r,async()=>{if(!m.blocked_by_me&&!confirm('Заблокировать игрока '+m.nick+'?'))return;try{await call(m.blocked_by_me?'unblock':'block',{nick:m.nick});if(alive(g,t)){show('profile',m.nick);void refreshSummary();}}catch(e){fail(e,g,t)}});btn('К диалогам',body,()=>show('dialogs'));btn('К списку игроков',body,()=>show('players'));}
 async function notifications(g,t){const r=row();btn('Обновить',r,()=>show('notifications'));btn('Личные сообщения',r,()=>show('dialogs'));const [requests,events,dialogsList]=await Promise.all([call('requests'),call('events'),call('dialogs')]);if(!alive(g,t))return;for(const m of requests){const c=card();el('h3',m.kind==='invite'?'Приглашение в альянс':'Заявка на вступление',c);el('p',`[${m.tag}] ${m.name}`,c);link(el('strong',m.kind==='invite'?m.sender:m.nick,c),m.kind==='invite'?m.sender:m.nick);timeLine(c,m.created_at);const a=row(c);for(const [accept,label] of [[true,'Принять'],[false,'Отклонить']])btn(label,a,async()=>{if(a.dataset.busy)return;a.dataset.busy='1';try{await community('respond',{alliance_id:m.alliance_id,nick:m.nick,kind:m.kind,accept});if(alive(g,t)){show('notifications');void refreshSummary();}}catch(e){fail(e,g,t)}finally{delete a.dataset.busy}});}
 for(const m of dialogsList.filter(m=>Number(m.unread)>0)){const c=card();link(el('strong',m.peer,c),m.peer);el('p',`Новых сообщений: ${m.unread}`,c);btn('Открыть диалог',c,()=>show('thread',m.peer));}
 for(const e of events){const c=card();if(!e.read_at)c.classList.add('social-new');el('p',e.label,c);timeLine(c,e.created_at);}if(!requests.length&&!events.length&&!dialogsList.some(m=>Number(m.unread)>0))el('p','Нет уведомлений.',body);if(events.some(e=>!e.read_at)&&!document.hidden){await call('events_read',{through:Math.max(...events.map(e=>Number(e.id)))});if(alive(g,t))await refreshSummary();}}
 async function dialogs(g,t){const r=row();btn('Обновить',r,()=>show('dialogs'));btn('Уведомления',r,()=>show('notifications'));if(account.role==='creator')btn('Жалобы',r,()=>show('reports'));const pref=card();const l=el('label',undefined,pref);const check=el('input',undefined,l);check.type='checkbox';el('span','Разрешить новые сообщения от игроков вне моего альянса',l);check.disabled=true;const s=await call('summary');if(!alive(g,t))return;check.checked=s.allow_outside===true;check.disabled=false;check.onchange=async()=>{check.disabled=true;try{await call('preferences',{allow_outside:check.checked});setStatus('Настройка сохранена');}catch(e){check.checked=!check.checked;fail(e,g,t)}finally{check.disabled=false}};
 const f=el('form',undefined,body);f.className='social-search';const q=el('input',undefined,f);q.placeholder='Поиск игрока по нику';q.minLength=2;q.maxLength=24;q.required=true;q.setAttribute('aria-label','Поиск игрока');el('button','Найти',f).type='submit';const found=el('div',undefined,body);f.onsubmit=async e=>{e.preventDefault();try{const rows=await call('search',{q:q.value});if(!alive(g,t))return;found.replaceChildren();if(!rows.length)el('p','Игроки не найдены.',found);for(const m of rows){const c=card(found);link(el('strong',(m.tag?'['+m.tag+'] ':'')+m.nick,c),m.nick);btn('Написать',c,()=>show('thread',m.nick));}}catch(err){fail(err,g,t)}};
 el('h3','Диалоги',body);const rows=await call('dialogs');if(!alive(g,t))return;if(!rows.length)el('p','Пока нет переписки.',body);for(const m of rows){const c=card();link(el('strong',m.peer,c),m.peer);timeLine(c,m.updated);btn('Открыть'+(Number(m.unread)?` (${m.unread})`:''),c,()=>show('thread',m.peer));}}
 async function thread(g,t,nick){const m=await call('profile',{nick});if(!alive(g,t))return;if(m.blocked||m.nick===account.nick){el('p','Диалог недоступен.',body);btn('К диалогам',body,()=>show('dialogs'));return;}peer=m.nick;const r=row();btn('← Диалоги',r,()=>show('dialogs'));btn('Профиль',r,()=>show('profile',m.nick));link(el('strong',m.nick,body),m.nick);el('p','Не отправляйте пароли, адреса и другие личные данные. Жалобы передают основателю только выбранное сообщение.',body).className='social-time';const older=btn('Предыдущие сообщения',body,()=>loadOlder());older.hidden=true;const list=el('div',undefined,body);list.className='social-feed';list.setAttribute('aria-label','Переписка');const f=el('form',undefined,body);f.className='social-compose';const i=el('textarea',undefined,f);i.placeholder='Сообщение…';i.maxLength=500;i.required=true;i.setAttribute('aria-label','Сообщение');const b=el('button','Отправить',f);b.type='submit';threadState={g,t,nick:m.nick,list,older,rows:[],key:'',loading:false,olderLoading:false};f.onsubmit=async e=>{e.preventDefault();if(b.disabled||!i.value.trim())return;b.disabled=true;try{await call('send',{nick:m.nick,body:i.value});if(alive(g,t)){i.value='';setStatus('Отправлено');await refreshThread(true);}}catch(err){fail(err,g,t)}finally{b.disabled=false}};await refreshThread(true);}
 function paintMessages(st,force=false,prepend=false){const key=JSON.stringify(st.rows);if(!force&&key===st.key)return;st.key=key;const atBottom=st.list.scrollHeight-st.list.scrollTop-st.list.clientHeight<70,top=st.list.scrollTop,height=st.list.scrollHeight;st.list.replaceChildren();if(!st.rows.length)el('p','Сообщений пока нет.',st.list);for(const m of st.rows){const c=el('div',undefined,st.list);c.className='social-message'+(m.sender===account.nick?' mine':'');link(el('strong',m.sender,c),m.sender);el('div',m.body,c).className='social-message-text';timeLine(c,m.created_at);if(m.sender!==account.nick)btn('Жалоба',c,async()=>{const reason=prompt('Причина жалобы (до 300 символов)');if(!reason?.trim())return;try{await call('report',{id:m.id,reason:reason.trim().slice(0,300)});setStatus('Жалоба отправлена');}catch(e){fail(e,st.g,st.t)}});}if(prepend)st.list.scrollTop=top+st.list.scrollHeight-height;else st.list.scrollTop=force||atBottom?st.list.scrollHeight:top;}
 async function refreshThread(force=false){const st=threadState;if(!st||st.loading||!alive(st.g,st.t))return;st.loading=true;try{const rows=await call('thread',{nick:st.nick});if(threadState!==st||!alive(st.g,st.t))return;const merged=new Map(st.rows.map(m=>[m.id,m]));for(const m of rows)merged.set(m.id,m);st.rows=[...merged.values()].sort((a,b)=>a.id-b.id);if(st.rows.length>600)st.rows=st.rows.slice(-600);st.older.hidden=st.rows.length<60;paintMessages(st,force);if(rows.length&&!document.hidden){await call('read',{nick:st.nick,through:rows[rows.length-1].id});if(alive(st.g,st.t))await refreshSummary();}}catch(e){fail(e,st.g,st.t)}finally{st.loading=false}}
 async function loadOlder(){const st=threadState;if(!st||st.olderLoading||!st.rows.length)return;st.olderLoading=true;try{const rows=await call('thread',{nick:st.nick,before:st.rows[0].id});if(threadState!==st||!alive(st.g,st.t))return;st.rows=[...rows,...st.rows];st.older.hidden=rows.length<60;paintMessages(st,true,true);}catch(e){fail(e,st.g,st.t)}finally{st.olderLoading=false}}
 async function reports(g,t){btn('← Диалоги',body,()=>show('dialogs'));const rows=await call('reports');if(!alive(g,t))return;if(!rows.length)el('p','Нет открытых жалоб.',body);for(const m of rows){const c=card();link(el('strong',m.sender,c),m.sender);el('p',m.body,c);link(el('p','Жалоба от '+m.reporter,c),m.reporter);el('p',m.reason,c);timeLine(c,m.created_at);btn('Закрыть жалобу',c,async()=>{try{await call('close_report',{id:m.message_id});if(alive(g,t))show('reports');}catch(e){fail(e,g,t)}});}}

 async function inviteControl(slot,m,g,t){
  try{
   const check=await playersCall('invite_status',{nick:m.nick});
   if(!alive(g,t)||!slot.isConnected||!check.eligible)return;
   const b=btn(check.pending?'Приглашение отправлено':'Пригласить в альянс',slot,async()=>{
    if(b.disabled||!alive(g,t))return;
    if(!confirm('Пригласить '+m.nick+' в ваш альянс?'))return;
    b.disabled=true;
    try{await community('invite',{nick:m.nick});if(alive(g,t)){b.textContent='Приглашение отправлено';setStatus('Приглашение отправлено');void refreshSummary().catch(()=>{});}}
    catch(e){if(alive(g,t))b.disabled=false;fail(e,g,t);}
   });b.className='social-invite';b.disabled=check.pending===true;
  }catch(e){if(alive(g,t))setStatus('Не удалось проверить возможность приглашения: '+e.message,true);}
 }
 async function playersDirectory(g,t){
  const f=el('form',undefined,body);f.className='social-search';
  const q=el('input',undefined,f);q.type='search';q.placeholder='Поиск по никнейму…';q.maxLength=24;q.value=directoryQuery;q.setAttribute('aria-label','Поиск игроков');
  el('button','Найти',f).type='submit';
  const count=el('p','Загрузка игроков…',body);count.className='social-directory-count';count.setAttribute('role','status');
  const list=el('div',undefined,body);list.className='social-directory-list';
  const navigation=row();navigation.classList.add('social-directory-pages');
  const prev=btn('← Назад',navigation,()=>load(directoryPage-1));const page=el('span','',navigation);const next=btn('Далее →',navigation,()=>load(directoryPage+1));
  let seq=0,timer;
  async function load(p=0){
   if(!alive(g,t))return;const id=++seq;const search=q.value.trim();prev.disabled=next.disabled=true;count.textContent='Загрузка игроков…';setStatus();
   try{
    const result=await playersCall('list',{q:search,page:Math.max(0,p)});
    if(!alive(g,t)||id!==seq)return;
    directoryQuery=search;directoryPage=result.page;const total=Number(result.total)||0;const pages=Math.max(1,Math.ceil(total/40));
    if(directoryPage>=pages){await load(pages-1);return;}
    count.textContent=(search?'Найдено: ':'Всего игроков: ')+total;list.replaceChildren();
    if(!result.rows.length)el('p','Игроки не найдены.',list);
    for(const m of result.rows){
     const c=card(list);c.classList.add('social-directory-item');
     const emblem=el('span',m.creator?'♛':m.president?'♛':m.rank===5?'♜':m.rank===4?'♜':(m.nick[0]||'♙').toUpperCase(),c);
     emblem.className='social-directory-emblem'+(m.creator?' founder':m.president?' president':'');emblem.setAttribute('aria-hidden','true');
     const info=el('div',undefined,c);info.className='social-directory-info';
     const nick=el('button',(m.tag?'['+m.tag+'] ':'')+m.nick,info);nick.type='button';nick.className='social-directory-nick';nick.onclick=()=>show('profile',m.nick);
     el('small',m.creator?'Основатель сайта':m.president?'Президент государства 128':m.rank?'Ранг R'+m.rank:'Без альянса',info);
    }
    page.textContent=(directoryPage+1)+' / '+pages;prev.disabled=directoryPage===0;next.disabled=directoryPage+1>=pages;
   }catch(e){if(id===seq&&alive(g,t)){count.textContent='Не удалось загрузить список';fail(e,g,t);}}
  }
  f.onsubmit=e=>{e.preventDefault();clearTimeout(timer);void load(0);};
  q.oninput=()=>{clearTimeout(timer);seq++;prev.disabled=next.disabled=true;timer=setTimeout(()=>void load(0),300);};
  await load(directoryPage);
 }

 markStructured();updateProfileButton();void resume();setInterval(poll,12000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void poll()});
})();
