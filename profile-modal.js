'use strict';
(() => {
 const css=document.createElement('style');
 css.textContent=`#profileDialog{box-sizing:border-box;width:min(92vw,440px);max-height:85dvh;margin:auto;padding:20px;color:#e5f6ff;background:linear-gradient(145deg,#173b58,#081827);border:2px solid #a6d9f5;border-radius:12px;box-shadow:0 0 24px #48bfff88;overflow:auto}#profileDialog::backdrop{background:rgba(0,8,18,.78);backdrop-filter:blur(3px)}#profileDialog header{padding:0 40px 10px;text-align:center}#profileDialog h2{margin:0}#profileClose{position:absolute;right:10px;top:10px;padding:5px 12px}#profileDialog form{margin-top:12px}#profileDialog button{margin:4px}#profileStatus{min-height:1.4em;text-align:center;overflow-wrap:anywhere;color:#ffb4a9}#profileStatus.success{color:#8effb4;font-weight:700}#profileDialog .avatar{display:block;margin:auto}body.profile-open{overflow:hidden}`;
 document.head.append(css);
 const d=document.createElement('dialog');d.id='profileDialog';d.setAttribute('aria-labelledby','profileModalTitle');
 d.innerHTML='<header><h2 id="profileModalTitle">Профиль</h2></header><button type="button" id="profileClose" aria-label="Закрыть">×</button><div id="profileStatus" role="status" aria-live="polite"></div><div id="profileFields"></div>';
 document.body.append(d);
 const status=d.querySelector('#profileStatus'), fields=d.querySelector('#profileFields');
 const oldOpen=open,oldRender=render,oldNotice=notice;
 function refresh(){updateProfileButton();fields.replaceChildren();profile(fields);}
 function close(){if(d.open)d.close();}
 d.querySelector('#profileClose').onclick=close;
 d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
 d.addEventListener('close',()=>{document.body.classList.remove('profile-open');if(current==='admin'&&!admin)home();else if(current)oldRender();$('profileButton').focus({preventScroll:true});});
 open=function(k){if(k!=='profile'){close();return oldOpen(k);}status.textContent='';status.className='';refresh();if(!d.open){d.showModal();document.body.classList.add('profile-open');}};
 render=function(){if(d.open){refresh();return;}updateProfileButton();if(current==='admin'&&!admin){home();return;}if(current)oldRender();};
 notice=function(t){if(d.open){status.textContent=t==='Вход выполнен'?'✓ Успешный вход':t;status.className=/^(Вход выполнен|Выход выполнен|Пароль изменён|Роль изменена|Сохранено)/.test(t)?'success':'';}else oldNotice(t);};
})();
