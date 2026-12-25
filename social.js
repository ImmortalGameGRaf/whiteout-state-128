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
 const photoCall=(action,args={})=>['thread','reports'].includes(action)?request('voice_view',action==='reports'?'direct_reports':action,args):request('direct_photo',action,args);
 async function compressDirectPhoto(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10000000)throw Error('Выберите JPEG, PNG или WebP до 10 МБ');
  const bm=await createImageBitmap(file);try{const c=document.createElement('canvas');for(const size of [1000,800,600,400,250]){const scale=Math.min(1,size/Math.max(bm.width,bm.height));c.width=Math.max(1,Math.round(bm.width*scale));c.height=Math.max(1,Math.round(bm.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bm,0,0,c.width,c.height);for(const quality of [.78,.62,.45]){const out=c.toDataURL('image/jpeg',quality);if(out.length<=160000)return out;}}throw Error('Не удалось сжать фотографию');}finally{bm.close();}
 }
 function directPhotoButton(parent,id,g,t,reported=false){
  const b=btn(reported?'📷 Проверить фото из жалобы':'📷 Открыть фотографию',parent,async()=>{
   b.disabled=true;try{const src=await photoCall(reported?'report_image':'image',{id});if(!alive(g,t)||!b.isConnected)return;if(typeof src!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(src))throw Error('Неверное изображение');
    const d=el('dialog',undefined,document.body);d.className='social-photo-dialog';const img=el('img',undefined,d);img.alt='Фотография в личном сообщении';img.src=src;btn('Закрыть',d,()=>d.close());d.addEventListener('close',()=>{img.removeAttribute('src');d.remove();},{once:true});dialog.addEventListener('close',()=>{if(d.open)d.close();},{once:true});d.showModal();
   }catch(e){fail(e,g,t)}finally{b.disabled=false;}
  });return b;
 }

 const noticeCall=(action,args={},session=token)=>request('notice',action,args,session);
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
 function clearUI(){stopTicker();summary=null;lastCount=null;badge.hidden=true;menuLabel.textContent='Личные сообщения';toast.hidden=true;if(dialog.open)dialog.close();}
 function expired(t){if(token!==t)return;putSaved('');account=null;token='';admin=false;clearUI();render();notice('Сессия истекла. Войдите снова.');}
 const priorHeader=updateProfileButton;
 updateProfileButton=function(){priorHeader();if(account&&isToken(token)){if(lastToken!==token){lastToken=token;lastCount=null;summary=null;void poll();}putSaved(token);}else if(lastToken){lastToken='';putSaved('');clearUI();}};
 async function resume(){if(resuming||account||token||!online)return;const t=getSaved();if(!isToken(t)){if(t)putSaved('');return;}resuming=true;try{const a=await call('self',{},t);if(account||token||getSaved()!==t)return;if(!a||!a.nick||!['creator','admin','player'].includes(a.role))throw Error('Сессия недействительна');account={...a,token:t};token=t;admin=['creator','admin'].includes(a.role);render();notice('Вход восстановлен');}catch(e){if(!account&&!token&&getSaved()===t&&e.expired){putSaved('');notice('Сессия истекла. Войдите снова.');}}finally{resuming=false;}}
 window.addEventListener('pagehide',()=>{if(account&&isToken(token))putSaved(token)});
 function countOf(s){return Number(s?.bell_count||0)}
 async function refreshSummary(){if(!account||!token)return;const t=token;const s=await noticeCall('summary');if(t!==token)return;const count=countOf(s);summary=s;badge.textContent=count>99?'99+':String(count);badge.hidden=!count;bell.setAttribute('aria-label',`Уведомления: ${count}`);menuLabel.textContent='Личные сообщения'+(s.unread?` (${s.unread})`:'');if(lastCount!==null&&count>lastCount&&!document.hidden&&!dialog.open){toast.textContent=`Новые уведомления · ${count}`;toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.hidden=true},5500);}lastCount=count;}
 async function poll(){if(polling||document.hidden)return;polling=true;const t=token;try{if(!account||!t){await resume();return;}await refreshSummary();await tickerPoll();if(dialog.open&&mode==='thread')await refreshThread();}catch(e){if(e.expired&&t)expired(t);}finally{polling=false;}}
 function alive(g,t){return g===generation&&t===token&&dialog.open;}
 function fail(e,g,t){if(e.expired){expired(t);return;}if(alive(g,t))setStatus(e.message,true);}
 dialog.addEventListener('close',()=>{generation++;mode='';peer='';threadState=null;body.replaceChildren();setStatus();});
 function show(which,nick=''){if(!account||!token){loginNeeded();return;}if(which==='profile'&&(!nick.trim()||/^(Не назначен|—)$/i.test(nick.trim())))return;const g=++generation,t=token;mode=which;peer=nick;threadState=null;body.replaceChildren();setStatus();heading.textContent=({notifications:'Уведомления',dialogs:'Личные сообщения',profile:'Профиль игрока',thread:'Личный чат',reports:'Жалобы на личные сообщения',players:'Игроки'})[which];if(!dialog.open)dialog.showModal();toast.hidden=true;const fn={notifications:notifications,dialogs:dialogs,profile:player,thread:thread,reports:reports,players:playersDirectory}[which];Promise.resolve(fn(g,t,nick)).catch(e=>fail(e,g,t));}
 function timeLine(parent,v){const n=el('small',date(v),parent);n.className='social-time';return n;}
 function frame(parent,m){const box=el('div',undefined,parent);box.className='social-avatar';if(window.State128Frames)window.State128Frames.mount(box,m.avatar,m.nick,m.creator||m.role==='creator'?17:m.president?16:m.avatar_frame);else el('span',m.nick?.[0]||'♙',box);return box;}
 function accountAdmin(parent,m,g,t){
  if(account?.role!=='creator'||m.nick===account.nick||m.role==='creator')return;
  const c=card(parent);el('h3','Управление аккаунтом',c);el('p','Только для основателя. Игроку потребуется повторно войти после изменений.',c);
  const newNick=field(c,'Новый логин','text',m.nick);newNick.maxLength=24;newNick.autocomplete='off';
  const proof=field(c,'Ваш пароль основателя','password');proof.autocomplete='current-password';proof.maxLength=64;
  const controls=row(c), rename=btn('Изменить логин',controls,()=>void change('rename')), reset=btn('Сбросить пароль',controls,()=>void change('reset_password'));
  const output=el('div',undefined,c);output.setAttribute('aria-live','polite');
  async function change(action){
   if(!alive(g,t)||account?.role!=='creator'||rename.disabled)return;
   const dest=newNick.value.trim();
   if(action==='rename'&&(dest.length<3||dest.length>24||dest===m.nick)){setStatus('Укажите новый логин длиной 3–24 символа.',true);return;}
   if(!proof.value){setStatus('Введите пароль основателя для подтверждения.',true);return;}
   const question=action==='rename'?'Изменить логин игрока '+m.nick+' на '+dest+'? Пароль сохранится.':'Сбросить пароль игрока '+m.nick+'? Старый пароль и сеансы перестанут действовать.';
   if(!confirm(question)){proof.value='';return;}
   rename.disabled=reset.disabled=true;output.replaceChildren();let founderPassword=proof.value;proof.value='';
   try{
    const j=await request('account_admin',action,{nick:m.nick,founder_password:founderPassword,confirmed:true,...(action==='rename'?{new_nick:dest}:{})},t);
    if(!alive(g,t))return;
    if(j?.ok===false)throw Error(j.error||'Действие отклонено');
    if(action==='rename'){
     if(!j?.ok||typeof j.nick!=='string')throw Error('Не удалось подтвердить смену логина');
     try{await load();markStructured();}catch{}
     if(alive(g,t)){show('profile',j.nick);setStatus('Логин изменён. Пароль сохранён.');}
    }else{
     if(!j?.ok||typeof j.temporary_password!=='string')throw Error('Сброс не подтверждён');
     el('p','Временный пароль для '+m.nick+'. Передайте только этому игроку безопасным способом. После входа он установит собственный пароль.',output);
     const value=field(output,'Временный пароль','text',j.temporary_password);value.readOnly=true;value.autocomplete='off';
     btn('Скопировать',output,async()=>{try{await navigator.clipboard.writeText(value.value);setStatus('Временный пароль скопирован');}catch{value.select();setStatus('Выделите и скопируйте пароль вручную');}});
     btn('Скрыть пароль',output,()=>output.replaceChildren());setStatus('Пароль сброшен. Старые сеансы отозваны.');
    }
   }catch(e){fail(e,g,t)}finally{founderPassword='';rename.disabled=reset.disabled=false;}
  }
 }
 async function player(g,t,nick){const m=await call('profile',{nick});if(!alive(g,t))return;const c=card();c.classList.add('social-profile');frame(c,m);el('h3',(m.tag?'['+m.tag+'] ':'')+m.nick,c);el('p',({creator:'Основатель сайта',admin:'Администратор',player:'Игрок'})[m.role]||'Игрок',c);if(m.president)el('p','Президент государства 128',c);if(m.rank)el('p',`R${m.rank} · ${m.name||m.tag}`,c);else el('p','Без альянса',c);if(m.nap)el('p','Участник совета',c);if(m.nick===account.nick){btn('Мой профиль',c,()=>{dialog.close();open('profile')});return;}accountAdmin(c,m,g,t);const r=row(c);if(!m.rank&&!m.blocked){const slot=el('div',undefined,c);void inviteControl(slot,m,g,t);}const b=btn('Написать сообщение',r,()=>show('thread',m.nick));b.disabled=m.blocked===true;if(!m.can_message&&!m.blocked)el('p','У игрока могут быть ограничения на новые сообщения.',c);btn(m.blocked_by_me?'Разблокировать':'Заблокировать',r,async()=>{if(!m.blocked_by_me&&!confirm('Заблокировать игрока '+m.nick+'?'))return;try{await call(m.blocked_by_me?'unblock':'block',{nick:m.nick});if(alive(g,t)){show('profile',m.nick);void refreshSummary();}}catch(e){fail(e,g,t)}});btn('К диалогам',body,()=>show('dialogs'));btn('К списку игроков',body,()=>show('players'));}
 async function notifications(g,t){
  const r=row();btn('Обновить',r,()=>show('notifications'));btn('Личные сообщения',r,()=>show('dialogs'));
  const tools=row();tools.classList.add('notice-tools');const selected=[];
  const choose=btn('Выбрать все',tools,()=>{for(const x of selected)x.check.checked=true;sync();});
  const unchoose=btn('Снять выделение',tools,()=>{for(const x of selected)x.check.checked=false;sync();});
  const remove=btn('Очистить выбранные',tools,()=>clear(false));const all=btn('Очистить все',tools,()=>clear(true));
  const counter=el('small','',body);counter.className='social-time';
  choose.disabled=unchoose.disabled=remove.disabled=all.disabled=true;
  let busy=false,total=0;
  function sync(){const n=selected.filter(x=>x.check.checked).length;counter.textContent=`Выбрано: ${n} из ${selected.length}`+(total>selected.length?` · Всего уведомлений: ${total}`:'');choose.disabled=busy||!selected.length||n===selected.length;unchoose.disabled=remove.disabled=busy||!n;all.disabled=busy||!total;for(const x of selected)x.check.disabled=busy;}
  function item(ref){const c=card();const l=el('label',undefined,c);l.className='notice-select';const check=el('input',undefined,l);check.type='checkbox';el('span','Выбрать уведомление',l);check.onchange=sync;selected.push({check,ref});return c;}
  async function clear(everything){if(busy||!alive(g,t))return;const items=selected.filter(x=>x.check.checked).map(x=>x.ref);if(!everything&&!items.length)return;if(!confirm(everything?'Очистить все уведомления? Переписка и заявки сохранятся.':'Очистить выбранные уведомления?'))return;busy=true;sync();try{await noticeCall(everything?'clear_all':'clear',everything?{}:{items},t);if(t===token&&(everything||items.some(x=>x.kind==='announcement'&&String(x.id)===String(tickerState?.id))))stopTicker();if(alive(g,t)){show('notifications');void refreshSummary().catch(()=>{});}}catch(e){fail(e,g,t)}finally{busy=false;if(alive(g,t))sync();}}
  const data=await noticeCall('inbox',{},t);if(!alive(g,t))return;
  total=Number(data.total_cards)||0;
  for(const a of data.announcements){const c=item({kind:'announcement',id:a.id});c.classList.add('founder-notice');if(!a.read_at)c.classList.add('social-new');el('h3','♛ Объявление основателя',c);link(el('strong',a.author,c),a.author);el('p',a.body,c).className='notice-full-text';timeLine(c,a.created_at);}
  for(const m of data.requests){const c=item({kind:'request',key:m.notice_key});el('h3',m.kind==='invite'?'Приглашение в альянс':'Заявка на вступление',c);el('p',`[${m.tag}] ${m.name}`,c);link(el('strong',m.kind==='invite'?m.sender:m.nick,c),m.kind==='invite'?m.sender:m.nick);timeLine(c,m.created_at);const a=row(c);for(const [accept,label] of [[true,'Принять'],[false,'Отклонить']])btn(label,a,async()=>{if(a.dataset.busy)return;a.dataset.busy='1';try{await community('respond',{alliance_id:m.alliance_id,nick:m.nick,kind:m.kind,accept});if(alive(g,t)){show('notifications');void refreshSummary().catch(()=>{});}}catch(e){fail(e,g,t)}finally{delete a.dataset.busy}});}
  for(const m of data.direct){const c=item({kind:'direct',peer:m.peer,through:m.last_id});link(el('strong',m.peer,c),m.peer);el('p',`Новых сообщений: ${m.unread}`,c);btn('Открыть диалог',c,()=>show('thread',m.peer));}
  for(const e of data.events){const c=item({kind:'event',id:e.id});if(!e.read_at)c.classList.add('social-new');el('p',e.label,c);timeLine(c,e.created_at);}
  if(!selected.length)el('p','Нет уведомлений.',body);sync();
  const read=[...data.events.filter(e=>!e.read_at).map(e=>({kind:'event',id:e.id})),...data.announcements.filter(e=>!e.read_at).map(e=>({kind:'announcement',id:e.id}))];
  if(read.length&&!document.hidden){await noticeCall('mark_read',{items:read},t);if(alive(g,t))await refreshSummary();}
 }
 async function dialogs(g,t){const r=row();btn('Обновить',r,()=>show('dialogs'));btn('Уведомления',r,()=>show('notifications'));if(account.role==='creator')btn('Жалобы',r,()=>show('reports'));const pref=card();const l=el('label',undefined,pref);const check=el('input',undefined,l);check.type='checkbox';el('span','Разрешить новые сообщения от игроков вне моего альянса',l);check.disabled=true;const s=await call('summary');if(!alive(g,t))return;check.checked=s.allow_outside===true;check.disabled=false;check.onchange=async()=>{check.disabled=true;try{await call('preferences',{allow_outside:check.checked});setStatus('Настройка сохранена');}catch(e){check.checked=!check.checked;fail(e,g,t)}finally{check.disabled=false}};
 const f=el('form',undefined,body);f.className='social-search';const q=el('input',undefined,f);q.placeholder='Поиск игрока по нику';q.minLength=2;q.maxLength=24;q.required=true;q.setAttribute('aria-label','Поиск игрока');el('button','Найти',f).type='submit';const found=el('div',undefined,body);f.onsubmit=async e=>{e.preventDefault();try{const rows=await call('search',{q:q.value});if(!alive(g,t))return;found.replaceChildren();if(!rows.length)el('p','Игроки не найдены.',found);for(const m of rows){const c=card(found);link(el('strong',(m.tag?'['+m.tag+'] ':'')+m.nick,c),m.nick);btn('Написать',c,()=>show('thread',m.nick));}}catch(err){fail(err,g,t)}};
 el('h3','Диалоги',body);const rows=await call('dialogs');if(!alive(g,t))return;if(!rows.length)el('p','Пока нет переписки.',body);for(const m of rows){const c=card();link(el('strong',m.peer,c),m.peer);timeLine(c,m.updated);btn('Открыть'+(Number(m.unread)?` (${m.unread})`:''),c,()=>show('thread',m.peer));}}
 async function thread(g,t,nick){const m=await call('profile',{nick});if(!alive(g,t))return;if(m.blocked||m.nick===account.nick){el('p','Диалог недоступен.',body);btn('К диалогам',body,()=>show('dialogs'));return;}peer=m.nick;const r=row();btn('← Диалоги',r,()=>show('dialogs'));btn('Профиль',r,()=>show('profile',m.nick));link(el('strong',m.nick,body),m.nick);el('p','Не отправляйте пароли, адреса и другие личные данные. Жалобы передают основателю только выбранное сообщение.',body).className='social-time';const older=btn('Предыдущие сообщения',body,()=>loadOlder());older.hidden=true;const list=el('div',undefined,body);list.className='social-feed';list.setAttribute('aria-label','Переписка');const f=el('form',undefined,body);f.className='social-compose';const i=el('textarea',undefined,f);i.placeholder='Сообщение…';i.maxLength=500;i.required=false;i.setAttribute('aria-label','Сообщение');const tools=el('div',undefined,f);tools.className='direct-photo-tools';const input=el('input',undefined,tools);input.type='file';input.accept='image/jpeg,image/png,image/webp';input.hidden=true;let image=null,processing=false;const preview=el('img',undefined,f);preview.className='direct-photo-preview';preview.alt='Предпросмотр фотографии';preview.hidden=true;const attach=btn('📎 Фото',tools,()=>input.click());const clear=btn('Убрать',tools,()=>{image=null;preview.hidden=true;preview.removeAttribute('src');clear.hidden=true;input.value='';});clear.hidden=true;window.State128Voice.mountRecorder(tools,{kind:'direct',target:m.nick,valid:()=>alive(g,t)&&f.isConnected,sent:async()=>{setStatus('Голосовое отправлено');await refreshThread(true);}});const b=el('button','Отправить',tools);input.onchange=async()=>{if(!input.files[0]||processing||b.disabled)return;processing=true;attach.disabled=true;clear.disabled=true;b.disabled=true;try{const next=await compressDirectPhoto(input.files[0]);if(alive(g,t)&&f.isConnected){image=next;preview.src=next;preview.hidden=false;clear.hidden=false;}}catch(e){fail(e,g,t)}finally{processing=false;attach.disabled=false;clear.disabled=false;b.disabled=false;input.value='';}};b.type='submit';threadState={g,t,nick:m.nick,list,older,rows:[],key:'',loading:false,olderLoading:false};f.onsubmit=async e=>{e.preventDefault();if(b.disabled||processing||(!i.value.trim()&&!image))return;b.disabled=true;attach.disabled=true;clear.disabled=true;try{if(image)await photoCall('send',{nick:m.nick,body:i.value,image});else await call('send',{nick:m.nick,body:i.value});if(alive(g,t)){i.value='';image=null;preview.hidden=true;preview.removeAttribute('src');clear.hidden=true;setStatus('Отправлено');await refreshThread(true);}}catch(err){fail(err,g,t)}finally{b.disabled=false;attach.disabled=false;clear.disabled=false}};await refreshThread(true);}
 function paintMessages(st,force=false,prepend=false){const key=JSON.stringify(st.rows);if(!force&&key===st.key)return;st.key=key;const atBottom=st.list.scrollHeight-st.list.scrollTop-st.list.clientHeight<70,top=st.list.scrollTop,height=st.list.scrollHeight;st.list.replaceChildren();if(!st.rows.length)el('p','Сообщений пока нет.',st.list);for(const m of st.rows){const c=el('div',undefined,st.list);c.className='social-message'+(m.sender===account.nick?' mine':'');link(el('strong',m.sender,c),m.sender);if((!m.has_image||m.body!=='[Фотография]')&&(!m.has_voice||m.body!=='[Голосовое сообщение]'))el('div',m.body,c).className='social-message-text';if(m.has_image)directPhotoButton(c,m.id,st.g,st.t);if(m.has_voice)window.State128Voice.mountPlayer(c,m,'direct',()=>alive(st.g,st.t)&&threadState===st);timeLine(c,m.created_at);if(m.sender!==account.nick)btn('Жалоба',c,async()=>{const reason=prompt('Причина жалобы (до 300 символов)');if(!reason?.trim())return;try{await call('report',{id:m.id,reason:reason.trim().slice(0,300)});setStatus('Жалоба отправлена');}catch(e){fail(e,st.g,st.t)}});}if(prepend)st.list.scrollTop=top+st.list.scrollHeight-height;else st.list.scrollTop=force||atBottom?st.list.scrollHeight:top;}
 async function refreshThread(force=false){const st=threadState;if(!st||st.loading||!alive(st.g,st.t))return;st.loading=true;try{const rows=await photoCall('thread',{nick:st.nick});if(threadState!==st||!alive(st.g,st.t))return;const merged=new Map(st.rows.map(m=>[m.id,m]));for(const m of rows)merged.set(m.id,m);st.rows=[...merged.values()].sort((a,b)=>a.id-b.id);if(st.rows.length>600)st.rows=st.rows.slice(-600);st.older.hidden=st.rows.length<60;paintMessages(st,force);if(rows.length&&!document.hidden){await call('read',{nick:st.nick,through:rows[rows.length-1].id});if(alive(st.g,st.t))await refreshSummary();}}catch(e){fail(e,st.g,st.t)}finally{st.loading=false}}
 async function loadOlder(){const st=threadState;if(!st||st.olderLoading||!st.rows.length)return;st.olderLoading=true;try{const rows=await photoCall('thread',{nick:st.nick,before:st.rows[0].id});if(threadState!==st||!alive(st.g,st.t))return;st.rows=[...rows,...st.rows];st.older.hidden=rows.length<60;paintMessages(st,true,true);}catch(e){fail(e,st.g,st.t)}finally{st.olderLoading=false}}
 async function reports(g,t){btn('← Диалоги',body,()=>show('dialogs'));const rows=await photoCall('reports');if(!alive(g,t))return;if(!rows.length)el('p','Нет открытых жалоб.',body);for(const m of rows){const c=card();link(el('strong',m.sender,c),m.sender);if(!m.has_voice||m.body!=='[Голосовое сообщение]')el('p',m.body,c);if(m.has_image)directPhotoButton(c,m.message_id,g,t,true);if(m.has_voice)window.State128Voice.mountPlayer(c,m,'direct_report',()=>alive(g,t));link(el('p','Жалоба от '+m.reporter,c),m.reporter);el('p',m.reason,c);timeLine(c,m.created_at);btn('Закрыть жалобу',c,async()=>{try{await call('close_report',{id:m.message_id});if(alive(g,t))show('reports');}catch(e){fail(e,g,t)}});}}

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

 const strip=el('div');strip.id='founderTicker';strip.hidden=true;strip.setAttribute('aria-label','Объявление основателя');$('notice').after(strip);
 const stripIcon=el('span','♛',strip);stripIcon.className='founder-ticker-icon';stripIcon.setAttribute('aria-hidden','true');
 const lane=el('div',undefined,strip);lane.className='founder-ticker-lane';
 const moving=el('span','',lane);moving.className='founder-ticker-text';
 const readButton=btn('Читать',strip,()=>{const st=tickerState;if(st)void finishTicker(st);show('notifications');});readButton.className='founder-ticker-read';readButton.setAttribute('aria-label','Открыть полный текст объявления');
 let tickerState=null,tickerLoading=false;
 function stopTicker(){const st=tickerState;tickerState=null;if(st?.animation){st.animation.onfinish=null;st.animation.cancel();}if(st?.timer)clearTimeout(st.timer);strip.hidden=true;moving.textContent='';}
 function tickerVisible(){return !document.hidden&&!document.querySelector('dialog[open]');}
 async function finishTicker(st){if(tickerState!==st||st.t!==token||st.marking)return;st.finished=true;st.marking=true;strip.hidden=true;try{await noticeCall('finish',{id:st.id},st.t);if(tickerState===st){stopTicker();void refreshSummary().catch(()=>{});void tickerPoll();}}catch(e){if(e.expired)expired(st.t);}finally{st.marking=false;}}
 async function tickerPoll(){
  if(tickerState&&tickerState.t!==token)stopTicker();
  if(!account||!token){stopTicker();return;}
  if(tickerState){if(tickerState.finished)await finishTicker(tickerState);return;}
  if(tickerLoading||!tickerVisible())return;tickerLoading=true;const t=token;
  try{const a=await noticeCall('next',{},t);if(t!==token||!account||tickerState||!a||!tickerVisible())return;
   const st={t,id:a.id,animation:null,timer:null,finished:false,marking:false};tickerState=st;
   moving.textContent=`${a.author}: ${a.body.replace(/\s+/g,' ')}`;strip.hidden=false;
   if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||!moving.animate){strip.classList.add('founder-static');st.timer=setTimeout(()=>void finishTicker(st),12000);return;}
   strip.classList.remove('founder-static');const w=lane.clientWidth+8,end=-(moving.scrollWidth+8),duration=Math.max(5000,((w-end)/50)*1000);
   st.animation=moving.animate([{transform:`translateX(${w}px)`},{transform:`translateX(${end}px)`}],{duration,iterations:1,easing:'linear',fill:'forwards'});
   st.animation.onfinish=()=>void finishTicker(st);
  }catch(e){if(e.expired)expired(t);}finally{tickerLoading=false;}
 }
 setInterval(()=>{const st=tickerState;if(st&&st.t!==token){stopTicker();return;}if(st?.animation&&!st.finished){if(tickerVisible()&&st.animation.playState==='paused')st.animation.play();else if(!tickerVisible()&&st.animation.playState==='running')st.animation.pause();}},350);
 const prevRender=render;
 render=function(){prevRender();if(current!=='admin'||account?.role!=='creator')return;const root=$('entries');if(!root||root.querySelector('#founderNoticeEditor'))return;
  const box=el('section',undefined,root);box.id='founderNoticeEditor';el('h3','♛ Объявление основателя',box);
  const form=el('form',undefined,box);const input=el('textarea',undefined,form);input.required=true;input.maxLength=2000;input.rows=4;input.placeholder='Текст бегущей строки…';input.setAttribute('aria-label','Объявление основателя');
  const counter=el('small','0 / 2000',form);counter.className='notice-counter';input.oninput=()=>{counter.textContent=`${input.value.length} / 2000`;};
  const publish=el('button','Опубликовать объявление',form);publish.type='submit';const hint=el('p','',form);hint.className='notice-publish-status';hint.setAttribute('role','status');
  form.onsubmit=async e=>{e.preventDefault();const msg=input.value.trim(),t=token;if(publish.disabled||!msg||msg.length>2000||!confirm('Опубликовать объявление для всех зарегистрированных игроков?'))return;publish.disabled=true;hint.textContent='Публикация…';try{await noticeCall('publish',{body:msg},t);if(t!==token)return;input.value='';counter.textContent='0 / 2000';hint.textContent='Объявление опубликовано';void refreshSummary().catch(()=>{});void tickerPoll();}catch(err){if(t===token)hint.textContent=err.message;}finally{publish.disabled=false;}};
 };
 markStructured();updateProfileButton();void resume();setInterval(poll,12000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void poll()});
})();
