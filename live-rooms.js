'use strict';
(()=>{
 const make=(tag,cls,parent,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;if(parent)parent.append(x);return x};
 const b=(parent,label,fn)=>{const x=make('button','',parent,label);x.type='button';x.onclick=fn;return x};
 const menu=document.getElementById('menu');const entry=b(menu,'',()=>show());make('span','',entry,'🎧');make('span','',entry,'Голосовые комнаты');make('span','',entry,'›');
 const d=make('dialog','lr-dialog',document.body);d.setAttribute('aria-label','Голосовые комнаты');const head=make('div','lr-head',d);make('h2','',head,'♛ Голосовые комнаты');b(head,'×',()=>d.close()).setAttribute('aria-label','Закрыть');const status=make('p','lr-status',d,'');status.setAttribute('role','status');const contents=make('div','',d);const dock=make('div','lr-dock',document.body);dock.hidden=true;const dockText=make('span','',dock);b(dock,'Открыть',()=>show());b(dock,'Выйти',()=>void leave());
 let conn=null,selected=null,session='',moderator=false,joining=false,timer=null,beatBusy=false,version=0,muted=false,deaf=false,localVolumes=new Map(),reports=new Set();
 let checkedAt=0,recovery=null,retryTimer=null,leaving=false,connectionLabel='',attempt=0;
 const audioHost=make('div','lr-audio',document.body);audioHost.hidden=true;
 const say=s=>{status.textContent=s};
 const transient=e=>!e?.httpStatus||e.httpStatus>=500||e.httpStatus===408||e.httpStatus===429;
 const retryable=e=>transient(e)||(e.httpStatus===403&&e.message==='Подключитесь заново');
 function label(s){connectionLabel=s;updateDock();say(s);}
 async function edge(action,args={},s=token){const r=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/state128-live-rooms',{method:'POST',headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json'},body:JSON.stringify({session_token:s,action,args}),cache:'no-store',signal:AbortSignal.timeout(10000)});const j=await r.json();if(!r.ok){const e=Error(j.error||'Ошибка сервера '+r.status);e.httpStatus=r.status;throw e;}return j}
 function sdk(){if(!window.LivekitClient)throw Error('Не удалось загрузить библиотеку LiveKit');return window.LivekitClient}
 function updateDock(){dock.hidden=!conn&&!recovery&&!joining;const r=selected||recovery?.room;dockText.textContent=r?'🎧 '+r.title+' · '+(connectionLabel||'Подключение'):'🎧 Подключение';}
 function detachAudio(track){try{for(const n of track.detach())n.remove()}catch{}}
 function setVolumes(){for(const a of audioHost.querySelectorAll('audio'))a.volume=deaf?0:(localVolumes.get(a.dataset.nick)??1)}
 function drawParticipants(){if(!d.open||!conn)return;const box=contents.querySelector('.lr-people');if(!box)return;box.replaceChildren();const all=[conn.localParticipant,...conn.remoteParticipants.values()];make('h3','',box,`Участники ${all.length}/${selected.limit}`);for(const p of all){const row=make('div','lr-person',box);row.classList.toggle('speaking',!!p.isSpeaking);make('strong','',row,(p.isSpeaking?'● ':'')+(p.name||p.identity));make('small','',row,p.isMicrophoneEnabled?'🎙':'🔇');if(p===conn.localParticipant)continue;const slider=make('input','',row);slider.type='range';slider.min='0';slider.max='1';slider.step='.05';slider.value=String(localVolumes.get(p.identity)??1);slider.setAttribute('aria-label','Громкость '+p.identity);slider.oninput=()=>{localVolumes.set(p.identity,Number(slider.value));setVolumes()};b(row,'Заглушить',()=>{localVolumes.set(p.identity,0);setVolumes();drawParticipants()});b(row,'Жалоба',async()=>{const reason=prompt('Причина жалобы (до 300 символов)');if(!reason?.trim()||!conn)return;try{await edge('report',{room:selected.room,target:p.identity,reason:reason.trim().slice(0,300)},session);say('Жалоба отправлена');reports.add(p.identity)}catch(e){say(e.message)}});if(moderator)b(row,'Отключить',async()=>{if(!confirm('Отключить игрока на 10 минут?'))return;try{await edge('kick',{room:selected.room,target:p.identity},session);say('Игрок отключён')}catch(e){say(e.message)}})}}
 function drawConnected(){contents.replaceChildren();make('h3','',contents,selected.title);make('p','',contents,'Разговор не записывается сайтом. Не сообщайте личные данные. Микрофон включается только по вашему выбору.');const controls=make('div','lr-controls',contents);const mic=b(controls,muted?'🎙 Включить микрофон':'🔇 Выключить микрофон',async()=>{if(!conn)return;const c=conn;mic.disabled=true;try{await c.localParticipant.setMicrophoneEnabled(muted);if(conn===c){muted=!muted;drawConnected()}}catch(e){say('Микрофон: '+e.message)}finally{mic.disabled=false}});b(controls,deaf?'Включить звук':'Выключить звук',()=>{deaf=!deaf;setVolumes();drawConnected()});b(controls,'Включить воспроизведение',async()=>{try{await conn?.startAudio()}catch(e){say(e.message)}});b(controls,'Покинуть комнату',()=>void leave());make('div','lr-people',contents);drawParticipants()}
 function stopRetry(){clearTimeout(retryTimer);retryTimer=null;}
 async function leave(reason='',notify=true){
  const c=conn,r=selected||recovery?.room,s=session||recovery?.session;
  version++;conn=null;selected=null;session='';recovery=null;moderator=false;joining=false;attempt=0;checkedAt=0;connectionLabel='';stopRetry();clearInterval(timer);timer=null;audioHost.replaceChildren();updateDock();
  leaving=true;try{if(c)try{await c.disconnect(true)}catch{}if(notify&&r&&s)try{await edge('leave',{room:r.room},s)}catch{}}finally{leaving=false;}
  if(d.open){say(reason);await list();}
 }
 function scheduleRetry(){
  stopRetry();if(!recovery||document.hidden||navigator.onLine===false||joining||leaving||attempt>=3)return;
  retryTimer=setTimeout(()=>{retryTimer=null;void resumeConnection();},Math.min(8000,1000*2**attempt));
 }
 async function recover(c,reason){
  if(conn!==c||!selected||!session)return;
  const room=selected,s=session;version++;conn=null;selected=null;session='';moderator=false;checkedAt=0;joining=false;clearInterval(timer);timer=null;audioHost.replaceChildren();muted=true;recovery={room,session:s};attempt=0;
  label(reason+' · восстановление');if(d.open)drawRecovery();
  leaving=true;try{await c.disconnect(true)}catch{}finally{leaving=false;}
  scheduleRetry();
 }
 function drawRecovery(){contents.replaceChildren();make('h3','',contents,recovery?.room.title||'Голосовая связь');make('p','',contents,'При полном переподключении микрофон будет выключен.');b(contents,'Повторить подключение',()=>{attempt=0;stopRetry();void resumeConnection();});b(contents,'Отменить и выйти',()=>void leave());}
 async function resumeConnection(){
  const p=recovery;if(!p||joining||leaving||document.hidden||navigator.onLine===false)return;
  if(!account||token!==p.session){await leave('Сессия завершена');return;}
  if(attempt>=3){label('Нет связи. Повторите вход вручную');if(d.open)drawRecovery();return;}
  attempt++;await join(p.room,true);
 }
 async function heartbeat(){
  if(!conn||beatBusy||joining)return;const c=conn,s=session,r=selected;
  if(!account||token!==s){await leave('Сессия завершена');return;}
  if(!checkedAt||Date.now()-checkedAt>=45000){await recover(c,'Требуется повторная авторизация');return;}
  beatBusy=true;const started=Date.now();
  try{const j=await edge('heartbeat',{room:r.room},s);if(conn===c){checkedAt=started;moderator=j.moderator;label('На связи');drawParticipants();}}
  catch(e){if(conn!==c)return;if(e.httpStatus===403&&e.message==='Подключитесь заново'){await recover(c,'Сессия комнаты устарела');}else if(transient(e)){if(Date.now()-checkedAt>=45000)await recover(c,'Связь прервана');else label('Проверяем связь…');}else await leave(e.message||'Доступ прекращён');}
  finally{beatBusy=false;}
 }
 async function join(room,resume=false){
  if(joining||conn||leaving||(!resume&&recovery))return;joining=true;const v=++version,s=token;let c=null;selected=room;session=s;label('Подключение…');
  try{const L=sdk();const started=Date.now(),j=await edge('join',{room:room.room},s);if(v!==version||token!==s||!account)throw Error('Вход отменён');moderator=j.moderator;
   c=new L.Room({adaptiveStream:true,dynacast:true,audioCaptureDefaults:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});conn=c;muted=true;if(!resume){deaf=false;localVolumes.clear();}
   c.on(L.RoomEvent.TrackSubscribed,(track,pub,p)=>{if(conn!==c||track.kind!==L.Track.Kind.Audio)return;const a=track.attach();a.dataset.nick=p.identity;audioHost.append(a);setVolumes()});c.on(L.RoomEvent.TrackUnsubscribed,detachAudio);
   for(const event of [L.RoomEvent.ParticipantConnected,L.RoomEvent.ParticipantDisconnected,L.RoomEvent.ActiveSpeakersChanged,L.RoomEvent.TrackMuted,L.RoomEvent.TrackUnmuted])c.on(event,()=>{if(conn===c)drawParticipants()});
   c.on(L.RoomEvent.Reconnecting,()=>{if(conn===c)label('Восстановление связи…')});
   c.on(L.RoomEvent.Reconnected,()=>{if(conn===c){label('Проверяем доступ…');void heartbeat();}});
   c.on(L.RoomEvent.Disconnected,reason=>{if(conn!==c||joining)return;const D=L.DisconnectReason||{};const network=[D.SIGNAL_CLOSE,D.CONNECTION_TIMEOUT,D.MEDIA_FAILURE].filter(x=>x!==undefined);if(network.includes(reason))void recover(c,'Связь прервана');else void leave('Соединение завершено. При необходимости войдите снова.');});
   await c.connect(j.url,j.accessToken);if(v!==version||conn!==c||token!==s)throw Error('Вход отменён');
   checkedAt=started;recovery=null;attempt=0;stopRetry();try{await c.startAudio()}catch{}if(v!==version||conn!==c)return;label('На связи · микрофон выключен');if(d.open)drawConnected();timer=setInterval(()=>void heartbeat(),10000);
  }catch(e){
   if(v!==version){try{await c?.disconnect(true)}catch{}return;}
   if(resume&&transient(e)&&account&&token===s){conn=null;selected=null;session='';audioHost.replaceChildren();try{await c?.disconnect(true)}catch{}if(v!==version)return;recovery={room,session:s};label('Связь недоступна');if(d.open)drawRecovery();}
   else await leave(e.message||'Не удалось подключиться');
  }finally{if(v===version){joining=false;if(recovery)scheduleRetry();else if(conn)void heartbeat();}}
 }
 async function list(){if(recovery){drawRecovery();return}if(conn&&selected){drawConnected();return}if(joining)return;if(!account||!token){contents.replaceChildren();b(contents,'Войти в профиль',()=>{d.close();open('profile')});return}const s=token,v=version;try{const j=await edge('list',{},s);if(!d.open||conn||token!==s||version!==v)return;contents.replaceChildren();for(const r of j.rooms){const card=make('section','lr-card',contents);make('h3','',card,r.title);make('p','',card,`👥 ${r.count}/${r.limit}`);const joinBtn=b(card,'Подключиться',()=>void join(r));joinBtn.disabled=r.count>=r.limit;if(r.owner){for(const [act,label] of [['invite','Пригласить игрока'],['revoke','Отозвать приглашение']])b(card,label,async()=>{const target=prompt('Ник игрока');if(!target?.trim())return;try{await edge(act,{room:r.room,target:target.trim()},s);say('Изменения сохранены')}catch(e){say(e.message)}});b(card,'Удалить комнату',async()=>{if(!confirm('Удалить закрытую комнату?'))return;try{await edge('delete',{room:r.room},s);await list()}catch(e){say(e.message)}})}}if(j.creator)b(contents,'Жалобы на голосовые комнаты',()=>void showReports(s));b(contents,'Обновить список',()=>void list());b(contents,'Создать закрытую комнату',async()=>{const title=prompt('Название комнаты (до 60 символов)');if(!title?.trim())return;try{await edge('create',{title:title.trim().slice(0,60)},s);await list()}catch(e){say(e.message)}})}catch(e){say(e.message)}}
 async function showReports(s){try{const rows=await edge('reports',{},s);if(token!==s||conn||!d.open)return;contents.replaceChildren();b(contents,'← Комнаты',()=>void list());make('h3','',contents,'Жалобы');if(!rows.length)make('p','',contents,'Нет открытых жалоб');for(const r of rows){const card=make('section','lr-card',contents);make('strong','',card,r.target);make('p','',card,'От: '+r.reporter);make('p','',card,r.reason);make('small','',card,r.room);b(card,'Закрыть жалобу',async()=>{try{await edge('close_report',{id:r.id},s);await showReports(s)}catch(e){say(e.message)}})}}catch(e){say(e.message)}}
 function show(){if(!d.open)d.showModal();say(connectionLabel);if(recovery&&attempt>=3){attempt=0;}void list()}
 window.State128LiveRooms=Object.freeze({show});
 setInterval(()=>{const s=session||recovery?.session;if(s&&(!account||token!==s))void leave('Сессия завершена');},1500);
 function returned(){if(document.hidden)return;if(recovery){attempt=0;stopRetry();void resumeConnection();}else if(conn)void heartbeat();}
 document.addEventListener('visibilitychange',returned);window.addEventListener('pageshow',returned);window.addEventListener('online',returned);
 window.addEventListener('offline',()=>{if(conn)label('Сеть недоступна…');});
 // No forced pagehide disconnect: the browser manages actual page termination.
 // No persistent room state, background capture tricks, or service-worker audio.

})();
