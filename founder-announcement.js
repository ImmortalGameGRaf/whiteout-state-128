'use strict';
(() => {
  // Separate composer: deliberately independent of the admin page's render hooks.
  const d = el('dialog', undefined, document.body);
  d.id = 'founderAnnouncementDialog';
  d.setAttribute('aria-labelledby', 'founderAnnouncementTitle');
  const head = el('div', undefined, d); head.className = 'fa-head';
  const title = el('h2', '♛ Объявления основателя', head); title.id = 'founderAnnouncementTitle';
  const close = btn('×', head, () => d.close()); close.setAttribute('aria-label', 'Закрыть');
  el('p', 'Объявление увидят все зарегистрированные игроки. После завершения бегущей строки оно останется в уведомлениях.', d).className = 'fa-description';
  const f = el('form', undefined, d);
  const label = el('label', 'Текст бегущей строки', f); label.htmlFor = 'founderAnnouncementText';
  const input = el('textarea', undefined, f);
  input.id = 'founderAnnouncementText'; input.rows = 5; input.required = true; input.maxLength = 2000; input.placeholder = 'Введите текст объявления…';
  const counter = el('small', '0 / 2000', f); counter.className = 'fa-counter';
  const publish = el('button', 'Опубликовать объявление', f); publish.type = 'submit'; publish.className = 'fa-gold';
  const status = el('p', '', d); status.className = 'fa-status'; status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
  const back = btn('На главную', d, () => { d.close(); const p = $('profileDialog'); if (p?.open) p.close(); home(); });
  back.hidden = true;
  let session = '', busy = false, opening = false, draft = '';
  const valid = t => typeof t === 'string' && /^[a-f0-9]{64}$/i.test(t);
  function updateCount(){counter.textContent = `${input.value.length} / 2000`;}
  input.addEventListener('input', () => { draft = input.value; updateCount(); });
  async function request(name, action, args, t){
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(cfg.url.replace(/\/$/,'') + '/rest/v1/rpc/state128_' + name, {
        method:'POST', headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json'},
        body:JSON.stringify({session_token:t,action,args}),cache:'no-store',signal:controller.signal
      });
      const data = await response.json();
      if(!response.ok) throw Error(data?.code === 'P0001' ? data.message : `Ошибка сервера ${response.status}`);
      return data;
    } finally {clearTimeout(timer);}
  }
  async function showComposer(t, button){
    if(opening || busy || t !== token || !account || !valid(t)) return;
    opening = true; button.disabled = true;
    try {
      const self = await request('social','self',{},t);
      if(t !== token || !account || !button.isConnected) return;
      if(self?.role !== 'creator') {notice('Только основатель может публиковать объявления'); return;}
      if(session !== t){draft='';session=t;}
      input.value=draft; updateCount(); status.textContent=''; back.hidden=true;
      if(!d.open)d.showModal(); input.focus();
    } catch(e){if(t===token)notice(e.name==='AbortError'?'Сервер не ответил. Повторите попытку.':e.message);}
    finally {opening=false;button.disabled=false;}
  }
  f.addEventListener('submit',async e=>{
    e.preventDefault(); const t=session, msg=input.value.trim();
    if(busy || !d.open || t!==token || !account || !valid(t))return;
    if(!msg || msg.length>2000){status.textContent='Введите от 1 до 2000 символов.';return;}
    if(!confirm('Опубликовать объявление для всех зарегистрированных игроков?'))return;
    busy=true; publish.disabled=true;close.disabled=true;input.disabled=true;back.hidden=true;status.textContent='Публикация…';
    try{
      const result=await request('notice','publish',{body:msg},t);
      if(t!==token || session!==t)return;
      if(result?.id==null)throw Error('Сервер не подтвердил публикацию. Проверьте уведомления.');
      draft='';input.value='';updateCount();status.textContent='✓ Объявление опубликовано. Выйдите на главную, чтобы увидеть бегущую строку.';back.hidden=false;
    }catch(err){if(t===token && session===t)status.textContent=err.name==='AbortError'?'Ответ сервера не получен. Проверьте уведомления перед повторной публикацией.':err.message;}
    finally{busy=false;publish.disabled=false;close.disabled=false;input.disabled=false;}
  });
  d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  const previousProfile=profile;
  profile=function(p){
    previousProfile(p);
    const t=token;
    if(!account || !valid(t))return;
    // Confirm non-creator admin accounts against the authoritative role as well.
    const add=()=>{
      if(t!==token || !account || p.querySelector('.fa-profile-button'))return;
      const b=btn('📢 Объявления основателя',p,()=>void showComposer(t,b));b.className='fa-profile-button fa-gold';
      const adminButton=[...p.querySelectorAll('button')].find(x=>x.textContent.trim()==='Панель управления');
      if(adminButton)adminButton.after(b);
    };
    if(account.role==='creator'){add();return;}
    if(account.role==='admin'){
      const marker=el('span',undefined,p);marker.hidden=true;
      request('social','self',{},t).then(self=>{if(marker.isConnected && self?.role==='creator')add();}).catch(()=>{}).finally(()=>marker.remove());
    }
  };
})();
