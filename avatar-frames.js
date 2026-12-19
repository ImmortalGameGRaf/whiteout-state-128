'use strict';
(() => {
 const names=['Без рамки','Ледяная королевская','Императорская золотая','Сапфировая','Платиновая','Кристальная','Боевая стальная','Огненно-ледяная','Тёмно-королевская','Гербовая','Праздничная элитная','Ледяная роза','Рубиновая принцесса','Снежная лилия','Сапфировая королева','Жемчужная','Президент государства 128','Рубиновый владыка драконов'];
 const norm=n=>Number.isInteger(n)&&n>=0&&n<=15?n:0;
 const shown=n=>n===17?17:n===16?16:norm(n);
 const effective=a=>a?.role==='creator'?17:a?.president===true?16:norm(a?.avatar_frame);
 function mount(parent,src,nick,frame){
  const box=el('div',undefined,parent);box.className='af-avatar';box.dataset.frame=String(shown(frame));
  const photo=el('div',undefined,box);photo.className='af-photo';
  const fallback=()=>{photo.replaceChildren();el('span',(String(nick||'').trim()[0]||'♙').toUpperCase(),photo)};
  if(typeof src==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src)){
   const image=el('img',undefined,photo);image.alt='';image.onerror=fallback;image.src=src;
  }else fallback();
  return box;
 }
 window.State128Frames=Object.freeze({mount});
 async function request(t,action,args={}){
  const r=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/state128_community',{method:'POST',headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json'},body:JSON.stringify({session_token:t,action,args})});
  let j;try{j=await r.json()}catch{throw Error('Ошибка сервера '+r.status)}
  if(!r.ok)throw Error(j.code==='P0001'?j.message:'Ошибка сервера '+r.status);return j;
 }
 const originalHeader=updateProfileButton;
 let revision=0,pending=null,lastIdentityAccount=null,lastIdentityAt=0;
 function paintHeader(){
  const b=$('profileButton');
  if(!account||!token){b.classList.remove('af-header-avatar','af-header-framed');originalHeader();return;}
  const f=effective(account);b.classList.add('af-header-avatar');b.classList.toggle('af-header-framed',f>0);
  b.style.removeProperty('overflow');b.style.padding='0';b.replaceChildren();mount(b,account.avatar,account.nick,f);
 }
 async function getFrame(force=false){
  const a=account,t=token,stamp=revision;
  if(!a||!t)throw Error('Войдите в профиль');
  if(pending&&pending.t===t&&pending.a===a&&pending.stamp===stamp)return pending.promise;
  if(!force&&lastIdentityAccount===a&&Date.now()-lastIdentityAt<10000)return norm(a.avatar_frame);
  const job={a,t,stamp};
  job.promise=(async()=>{
   const m=await request(t,'identity');
   if(!m||!Object.prototype.hasOwnProperty.call(m,'avatar_frame'))throw Error('Сначала установите SQL-обновление рамок');
   if(account!==a||token!==t)throw Error('Сессия изменилась. Откройте профиль снова.');
   if(revision===stamp){
    const previousRole=a.role, previousPresident=a.president,previousFrame=a.avatar_frame;
    if(!['creator','admin','player'].includes(m.effective_role))throw Error('Сначала установите SQL-обновление президента');
    a.avatar_frame=norm(m.avatar_frame);a.president=m.president===true;a.role=m.effective_role;admin=['creator','admin'].includes(a.role);
    lastIdentityAccount=a;lastIdentityAt=Date.now();paintHeader();
    if(typeof m.president_nick==='string'&&data.president!==m.president_nick){
     data.president=m.president_nick;showHead();
     if(current==='admin'&&a.role!=='creator'){
      const input=$('entries')?.querySelector('form input[type="text"]');if(input)input.value=m.president_nick;
     }
    }
    if(previousRole!==a.role||previousPresident!==a.president){
     if($('profileDialog')?.open&&!activeDialog?.open)render();
     else if(current==='admin'&&!admin)home();
     else if(current&&current!=='profile'&&current!=='admin'&&!$('editor')?.hidden){/* Keep in-progress form; server rechecks rights. */}
     else if(current&&current!=='profile')render();
    }else if(previousFrame!==a.avatar_frame&&$('profileDialog')?.open&&!activeDialog?.open)render();
   }
   return norm(a.avatar_frame);
  })().finally(()=>{if(pending===job)pending=null});pending=job;
  return job.promise;
 }
 updateProfileButton=function(){paintHeader();if(account&&token&&lastIdentityAccount!==account)getFrame().catch(()=>{});};
 let activeDialog=null;
 function catalog(a,t,paint){
  if(activeDialog?.open)return;
  const d=el('dialog',undefined,document.body);d.id='avatarFrameDialog';d.setAttribute('aria-labelledby','avatarFrameTitle');activeDialog=d;
  const top=el('div',undefined,d);top.className='af-dialog-head';const h=el('h2','Рамки для аватарки',top);h.id='avatarFrameTitle';
  const x=btn('×',top,()=>d.close());x.className='af-close';x.setAttribute('aria-label','Закрыть');
  const preview=el('div',undefined,d);preview.className='af-catalog-preview';
  const previewImage=el('div',undefined,preview);previewImage.className='af-preview-photo';
  const selectedLabel=el('div','',preview);selectedLabel.className='af-selected-name';if(a.role==='creator'){const note=el('p','Эксклюзивная рамка основателя активна. Выбранная личная рамка сохраняется отдельно.',preview);note.className='af-founder-note';}else if(a.president){const note=el('p','Президентская рамка активна. Здесь можно изменить личную рамку, которая вернётся после президентства.',preview);note.className='af-president-note';}
  const tabs=el('div',undefined,d);tabs.className='af-tabs';
  const scroll=el('div',undefined,d);scroll.className='af-catalog-scroll';
  const grid=el('div',undefined,scroll);grid.className='af-catalog-grid';
  const status=el('div','',d);status.className='af-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const controls=el('div',undefined,d);controls.className='af-controls';
  let selected=norm(a.avatar_frame),category=selected>10?1:0,saving=false;
  const general=btn('Общие (10)',tabs,()=>changeCategory(0));const floral=btn('Для девушек (5)',tabs,()=>changeCategory(1));
  const remove=btn('Снять рамку',controls,()=>save(0));const apply=btn('Установить рамку',controls,()=>save(selected));apply.className='af-apply';
  function updateSelection(){
   previewImage.replaceChildren();mount(previewImage,a.avatar,a.nick,selected);selectedLabel.textContent=names[selected];
   general.setAttribute('aria-pressed',String(category===0));floral.setAttribute('aria-pressed',String(category===1));
   for(const b of grid.querySelectorAll('button'))b.setAttribute('aria-pressed',String(Number(b.dataset.frame)===selected));
   apply.disabled=saving||selected===0||selected===norm(a.avatar_frame);remove.disabled=saving||norm(a.avatar_frame)===0;
   general.disabled=floral.disabled=saving;for(const b of grid.querySelectorAll('button'))b.disabled=saving;
  }
  function changeCategory(c){
   category=c;grid.replaceChildren();for(let i=c?11:1;i<=(c?15:10);i++){
    const b=btn('',grid,()=>{selected=i;status.textContent='';updateSelection()});b.dataset.frame=String(i);b.className='af-frame-choice';
    const picture=el('div',undefined,b);picture.className='af-choice-image';mount(picture,a.avatar,a.nick,i);el('span',names[i],b);
   }
   scroll.scrollTop=0;updateSelection();
  }
  async function save(frame){
   if(saving||account!==a||token!==t)return;
   saving=true;revision++;status.classList.remove('error');status.textContent='Сохранение…';updateSelection();
   try{
    await request(t,'frame_set',{frame});
    if(account!==a||token!==t)return;
    revision++;a.avatar_frame=frame;paintHeader();paint();d.close();notice(a.role==='creator'?'Личная рамка сохранена. Рамка основателя остаётся активной.':a.president?'Личная рамка сохранена. Она вернётся после президентства.':frame?'Рамка сохранена':'Рамка снята');
   }catch(e){if(d.open){status.textContent=e.message;status.classList.add('error')}}finally{saving=false;if(d.open)updateSelection()}
  }
  d.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
  d.addEventListener('click',e=>{if(e.target!==d||saving)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()});
  d.addEventListener('close',()=>{activeDialog=null;d.remove()},{once:true});
  x.onclick=()=>{if(!saving)d.close()};changeCategory(category);d.showModal();
 }
 const originalProfile=profile;
 profile=function(p){
  originalProfile(p);if(!account||!token)return;
  const a=account,t=token;const oldPhoto=p.querySelector('img.avatar');
  const section=el('div');section.className='af-profile';
  if(oldPhoto)oldPhoto.replaceWith(section);else p.prepend(section);
  const image=el('div',undefined,section);image.className='af-profile-photo';
  const label=el('div','',section);label.className='af-profile-name';
  const status=el('div','',section);status.className='af-profile-status';status.setAttribute('role','status');
  function paint(){if(!section.isConnected||account!==a||token!==t)return;image.replaceChildren();mount(image,a.avatar,a.nick,effective(a));label.textContent=names[effective(a)];label.classList.toggle('af-president-note',a.president===true&&a.role!=='creator');label.classList.toggle('af-founder-note',a.role==='creator');}
  const button=btn('✦ Выбрать рамку',section,async()=>{
   if(button.disabled)return;button.disabled=true;status.textContent='Загрузка…';
   try{await getFrame(true);if(section.isConnected&&account===a&&token===t){paint();status.textContent='';catalog(a,t,paint)}}catch(e){if(section.isConnected)status.textContent=e.message}finally{button.disabled=false}
  });
  paint();getFrame(true).then(()=>{paint();status.textContent=''}).catch(e=>{if(section.isConnected&&account===a&&token===t)status.textContent=e.message});
 };
 // Refresh effective identity after assignment or removal, even during an existing session.
 let identityPolling=false;
 async function syncPresident(){
  if(!account||!token||document.hidden||identityPolling)return;
  identityPolling=true;try{await getFrame(true)}catch(e){/* An expired session or network error cannot grant server rights. */}finally{identityPolling=false;}
 }
 setInterval(syncPresident,12000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncPresident()});
 // A previously signed-in account may exist when this script runs.
 const priorSave=save;
 save=async function(next){await priorSave(next);if(account&&token){try{await getFrame(true)}catch{}}};
 const priorRender=render;
 render=function(){priorRender();if(current==='admin'&&!$('profileDialog')?.open){const input=$('entries')?.querySelector('form input[type="text"]');if(input){if(account?.role!=='creator'){input.readOnly=true;input.title='Только основатель может назначать президента';}else input.title='Введите точный ник зарегистрированного игрока или Не назначен';}}};
 const priorOpen=open;
 open=function(k){if(k==='admin'&&account&&token){syncPresident();}return priorOpen(k);};
 updateProfileButton();
})();
