'use strict';
(() => {
 const LIMIT=120, MAX=2000000;
 let recording=null, activePlayer=null;
 const make=(tag,cls,parent,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;if(parent)parent.append(x);return x;};
 const button=(label,parent,fn,cls='')=>{const x=make('button',cls,parent,label);x.type='button';x.onclick=fn;return x;};
 const clock=s=>{const n=Math.max(0,Math.floor(Number(s)||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
 function valid(ctx){try{return !!ctx&&ctx.session===token&&!!account&&ctx.valid()&&!document.hidden;}catch{return false;}}
 async function edge(action,args,session,signal){
  const r=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/state128-voice',{method:'POST',headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json'},body:JSON.stringify({session_token:session,action,...args}),cache:'no-store',signal});
  if(!r.ok){let msg='Ошибка голосовых сообщений ('+r.status+')';try{const j=await r.json();if(typeof j.error==='string')msg=j.error;}catch{}throw Error(msg);}
  return action==='read'?r.blob():r.json();
 }
 function toBase64(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error('Не удалось прочитать запись'));r.onload=()=>resolve(String(r.result).split(',')[1]||'');r.readAsDataURL(blob);});}
 function selectMime(){for(const x of ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4','audio/webm','audio/ogg'])if(MediaRecorder.isTypeSupported?.(x))return x;return '';}
 function stopTracks(st){try{st.stream?.getTracks().forEach(x=>x.stop());}catch{}st.stream=null;if(st.audioContext){try{void st.audioContext.close().catch(()=>{});}catch{}st.audioContext=null;st.analyser=null;}}
 function revoke(st){if(st.url){URL.revokeObjectURL(st.url);st.url='';}}
 function stopPlayer(){const p=activePlayer;activePlayer=null;if(!p)return;p.ctrl?.abort();p.audio.pause();p.audio.removeAttribute('src');p.audio.load();if(p.url)URL.revokeObjectURL(p.url);p.panel.hidden=true;p.launch.hidden=false;p.launch.disabled=false;if(p.status)p.status.textContent='';}
 function cleanupRecording(st){if(st.closed)return;st.closed=true;clearInterval(st.timer);clearInterval(st.watch);st.ctrl?.abort();if(st.rec?.state!=='inactive'){try{st.rec?.stop();}catch{}}stopTracks(st);st.preview.pause();st.preview.removeAttribute('src');st.preview.load();revoke(st);st.chunks=[];st.blob=null;if(recording===st)recording=null;if(st.dialog.open)st.dialog.close();st.dialog.remove();}
 function finishRecording(st){if(st.closed||st.finishing||!st.rec||st.rec.state==='inactive')return;st.finishing=true;st.seconds=Math.max(1,Math.min(LIMIT,Math.ceil((performance.now()-st.started)/1000)));clearInterval(st.timer);st.time.textContent=clock(st.seconds)+' / 2:00';st.stop.disabled=true;st.status.textContent='Подготовка записи…';try{st.rec.stop();}catch{cleanupRecording(st);}}
 function drawWave(st){const c=st.canvas,ctx=c.getContext('2d');if(!ctx)return;const w=c.width,h=c.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#061425';ctx.fillRect(0,0,w,h);const values=st.samples.slice(-64);ctx.fillStyle='#e2bc69';for(let i=0;i<64;i++){const value=values[i]||0;const bh=Math.max(2,Math.min(h-6,value*h*2));ctx.fillRect(i*w/64+1,(h-bh)/2,Math.max(1,w/64-2),bh);}}
 async function startRecording(st){
  if(st.closed||st.started||st.requesting||!valid(st.ctx))return;
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){st.status.textContent='Этот браузер не поддерживает запись. Откройте сайт в актуальном Chrome или Safari по HTTPS.';return;}
  st.requesting=true;st.start.disabled=true;st.status.textContent='Разрешите доступ к микрофону…';
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1},video:false});
   if(st.closed||!valid(st.ctx)){stream.getTracks().forEach(x=>x.stop());cleanupRecording(st);return;}
   st.stream=stream;let opts={audioBitsPerSecond:32000};const mime=selectMime();if(mime)opts.mimeType=mime;
   try{st.rec=new MediaRecorder(stream,opts);}catch{st.rec=new MediaRecorder(stream);}
   st.rec.ondataavailable=e=>{if(st.closed||!e.data.size)return;st.size+=e.data.size;if(st.size>MAX){st.tooLarge=true;finishRecording(st);return;}st.chunks.push(e.data);};
   st.rec.onerror=()=>{st.failed=true;st.status.textContent='Не удалось записать звук. Закройте окно и попробуйте снова.';clearInterval(st.timer);stopTracks(st);st.stop.disabled=true;};
   st.rec.onstop=()=>{
    clearInterval(st.timer);stopTracks(st);if(st.closed)return;
    if(st.failed||st.tooLarge||!st.chunks.length){st.status.textContent=st.failed?'Не удалось записать звук. Закройте окно и попробуйте снова.':st.tooLarge?'Запись превысила 2 МБ. Запишите более короткое сообщение.':'Запись пуста. Закройте окно и попробуйте ещё раз.';st.stop.hidden=true;return;}
    if(!st.seconds)st.seconds=Math.max(1,Math.min(LIMIT,Math.ceil((performance.now()-st.started)/1000)));st.time.textContent=clock(st.seconds)+' / 2:00';st.dialog.classList.remove('voice-recording');
    const kind=(st.rec.mimeType||st.chunks[0].type||mime).split(';')[0].toLowerCase();
    if(!['audio/webm','audio/ogg','audio/mp4'].includes(kind)){st.status.textContent='Формат записи этого браузера не поддерживается.';st.stop.hidden=true;return;}
    st.mime=kind;st.blob=new Blob(st.chunks,{type:kind});st.chunks=[];
    st.url=URL.createObjectURL(st.blob);st.preview.src=st.url;st.preview.hidden=false;st.stop.hidden=true;st.send.hidden=false;st.status.textContent='Прослушайте запись. Она ещё не отправлена.';
   };
   try{const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){st.audioContext=new Audio();const source=st.audioContext.createMediaStreamSource(stream);st.analyser=st.audioContext.createAnalyser();st.analyser.fftSize=256;source.connect(st.analyser);void st.audioContext.resume().catch(()=>{});}}catch{}
   st.rec.start(250);st.started=performance.now();st.start.hidden=true;st.stop.hidden=false;st.status.textContent='● Идёт запись';st.dialog.classList.add('voice-recording');
   st.timer=setInterval(()=>{
    const elapsed=(performance.now()-st.started)/1000;st.time.textContent=clock(elapsed)+' / 2:00';
    if(st.analyser){const a=new Uint8Array(st.analyser.fftSize);st.analyser.getByteTimeDomainData(a);let sum=0;for(const x of a)sum+=((x-128)/128)**2;st.samples.push(Math.sqrt(sum/a.length));if(st.samples.length>64)st.samples.shift();drawWave(st);}
    if(elapsed>=LIMIT||!valid(st.ctx))finishRecording(st);
   },100);
  }catch(e){stopTracks(st);if(!st.closed){st.status.textContent=e?.name==='NotAllowedError'?'Доступ к микрофону запрещён. Разрешите его в настройках браузера.':'Не удалось включить микрофон.';st.start.disabled=false;}}
  finally{st.requesting=false;}
 }
 function openRecorder(ctx){
  if(!valid(ctx))return;if(recording)cleanupRecording(recording);stopPlayer();
  const d=make('dialog','voice-recorder',document.body);d.setAttribute('aria-label','Голосовое сообщение');
  make('h2','',d,'🎙 Голосовое сообщение');make('p','voice-help',d,'Запись начинается только после нажатия кнопки. Не записывайте личные данные или чужие разговоры без согласия.');
  const time=make('div','voice-time',d,'0:00 / 2:00');const canvas=make('canvas','voice-wave',d);canvas.width=320;canvas.height=44;canvas.setAttribute('aria-label','Уровень звука');
  const status=make('p','voice-status',d,'Готово к записи');status.setAttribute('role','status');
  const preview=make('audio','voice-audio',d);preview.controls=true;preview.preload='metadata';preview.hidden=true;
  const row=make('div','voice-controls',d);
  const st={ctx,dialog:d,time,canvas,status,preview,chunks:[],size:0,samples:[],started:0,seconds:0,closed:false,requesting:false,finishing:false};recording=st;
  st.start=button('Начать запись',row,()=>void startRecording(st),'voice-gold');
  st.stop=button('■ Завершить',row,()=>finishRecording(st),'voice-gold');st.stop.hidden=true;
  st.send=button('➤ Отправить',row,async()=>{
   if(st.closed||st.send.disabled||!st.blob||!valid(ctx))return;
   st.send.disabled=true;st.cancel.disabled=true;st.status.textContent='Отправка…';st.preview.pause();st.ctrl=new AbortController();const timeout=setTimeout(()=>st.ctrl.abort(),80000);
   try{const audio=await toBase64(st.blob);if(st.closed||!valid(ctx))throw Error('Чат изменился');await edge('upload',{kind:ctx.kind,target:ctx.target,mime:st.mime,seconds:st.seconds,audio},ctx.session,st.ctrl.signal);const can=valid(ctx);cleanupRecording(st);if(can)await ctx.sent();}
   catch(e){if(!st.closed){st.status.textContent=e?.name==='AbortError'?'Отправка не подтверждена. Проверьте чат перед повторной отправкой.':(e?.message||'Ошибка отправки');st.send.disabled=false;st.cancel.disabled=false;}}
   finally{clearTimeout(timeout);}
  },'voice-gold');st.send.hidden=true;
  st.cancel=button('Отмена',row,()=>cleanupRecording(st));
  d.addEventListener('cancel',e=>{e.preventDefault();if(!st.cancel.disabled)cleanupRecording(st);});d.addEventListener('close',()=>cleanupRecording(st),{once:true});
  st.watch=setInterval(()=>{if(!valid(ctx))cleanupRecording(st);},250);
  d.showModal();drawWave(st);
 }
 function mountRecorder(parent,ctx){if(!parent)return;const session=token;const b=button('🎙 Голос',parent,()=>openRecorder({...ctx,session}),'voice-mic');b.setAttribute('aria-label','Записать голосовое сообщение');return b;}
 function mountPlayer(parent,m,kind,validContext=()=>true){
  const id=m.id??m.message_id;if(!m.has_voice||id==null)return;
  if(activePlayer?.id===String(id)&&activePlayer.kind===kind&&activePlayer.session===token&&activePlayer.valid()&&validContext()){parent.append(activePlayer.wrap);return;}
  const wrap=make('div','voice-player',parent);const panel=make('div','voice-play-panel',wrap);panel.hidden=true;
  const audio=make('audio','voice-audio',panel);audio.controls=true;audio.preload='metadata';
  const row=make('div','voice-controls',panel);const label=make('label','voice-speed-label',row,'Скорость ');const speed=make('select','voice-speed',label);for(const n of [1,1.5,2]){const opt=make('option','',speed,n+'×');opt.value=String(n);}speed.onchange=()=>{audio.playbackRate=Number(speed.value);};
  button('Закрыть',row,()=>{if(activePlayer?.wrap===wrap)stopPlayer();});
  const status=make('span','voice-play-status',wrap,'');status.setAttribute('role','status');
  const launch=button('▶ Голосовое · '+clock(m.voice_seconds),wrap,async()=>{
   if(launch.disabled||!validContext()||!token)return;stopPlayer();const t=token,p={wrap,panel,audio,launch,status,id:String(id),kind,url:'',session:t,ctrl:new AbortController(),valid:validContext};activePlayer=p;launch.disabled=true;status.textContent='Загрузка…';const timeout=setTimeout(()=>p.ctrl.abort(),30000);
   try{const blob=await edge('read',{kind,id:String(id)},t,p.ctrl.signal);if(activePlayer!==p||t!==token||!wrap.isConnected||!validContext())return;if(!['audio/webm','audio/ogg','audio/mp4'].includes(blob.type.split(';')[0])||blob.size>MAX||!blob.size)throw Error('Некорректная запись');p.url=URL.createObjectURL(blob);audio.src=p.url;audio.playbackRate=Number(speed.value);panel.hidden=false;launch.hidden=true;status.textContent='';try{await audio.play();}catch{/* Browser may require another tap on its player. */}}
   catch(e){if(activePlayer===p){stopPlayer();status.textContent=e?.name==='AbortError'?'Загрузка прервана':e.message;}}
   finally{clearTimeout(timeout);launch.disabled=false;}
  },'voice-play');
 }
 // Stop and release microphone when changing tabs/accounts or leaving the site. No automatic upload.
 document.addEventListener('visibilitychange',()=>{if(document.hidden){if(recording)cleanupRecording(recording);stopPlayer();}});
 window.addEventListener('pagehide',()=>{if(recording)cleanupRecording(recording);stopPlayer();});
 setInterval(()=>{const p=activePlayer;if(p&&(!p.wrap.isConnected||p.session!==token||!p.valid()))stopPlayer();},300);
 window.State128Voice=Object.freeze({mountRecorder,mountPlayer});
})();
