'use strict';
const $=id=>document.getElementById(id), cfg=window.STATE_CONFIG, online=!!(cfg.url&&cfg.anonKey), key='state128-v1';
const sections={decrees:['📜','Указы президента',[['title','Заголовок'],['body','Текст','textarea'],['image','Фотография','file']]],rules:['📖','Правила государства',[['title','Заголовок'],['body','Текст','textarea'],['image','Фотография','file']]],events:['📅','Календарь событий',[['title','Событие'],['date','Дата и время','datetime-local'],['body','Описание','textarea']]],exchange:['🏰','Обмен крепостей и цитаделей',[['title','Крепость / цитадель'],['from','Передающий альянс'],['to','Принимающий альянс'],['date','Дата и время','datetime-local'],['status','Статус','select'],['body','Примечание','textarea']]],violations:['⚖','Нарушения правил',[['title','Игровой ник'],['alliance','Альянс'],['body','Описание нарушения','textarea'],['date','Дата','date'],['status','Статус','select']]]};
let data={president:'Не назначен',nap:'Не указаны',...Object.fromEntries(Object.keys(sections).map(k=>[k,[]]))}, current='', editing=null, token='', admin=false, ready=!online;
function el(tag,text,parent){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(parent)parent.append(n);return n}function btn(text,parent,fn){const b=el('button',text,parent);b.type='button';b.onclick=fn;return b}function notice(t){$('notice').textContent=t}function showHead(){$('president').textContent=data.president;$('nap').textContent=data.nap}
async function api(path,method='GET',body){const r=await fetch(cfg.url.replace(/\/$/,'')+path,{method,headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw Error('Ошибка сервера '+r.status);return r.json()}
async function load(){if(online){const rows=await api('/rest/v1/state128?select=payload&id=eq.1');if(!rows.length)throw Error('Нет записи государства');data=rows[0].payload;ready=true}else{try{const raw=localStorage.getItem(key);if(raw)data=JSON.parse(raw)}catch(e){notice('Не удалось прочитать локальные данные')}}showHead()}
async function save(next){if(!ready||!admin)throw Error('Редактирование недоступно');if(online)await api('/rest/v1/rpc/state128_save','POST',{session_token:token,new_payload:next});else localStorage.setItem(key,JSON.stringify(next));data=next;showHead();notice('Сохранено')}
function home(){current='';$('content').hidden=true;$('menu').hidden=false}function open(k){current=k;editing=null;$('menu').hidden=true;$('content').hidden=false;$('editor').hidden=true;$('sectionTitle').textContent=k==='profile'?'Профиль':k==='admin'?'Панель управления':sections[k][1];render()}
function render(){updateProfileButton();const p=$('entries');p.replaceChildren();if(current==='profile'){profile(p);return}if(current==='admin'){if(!admin){open('profile');return}const f=el('form',undefined,p),pres=field(f,'Президент','text',data.president),nap=field(f,'Теги альянсов совета топ 10','text',data.nap);el('button','Сохранить',f).type='submit';f.onsubmit=async e=>{e.preventDefault();try{await save({...data,president:pres.value,nap:nap.value})}catch(err){notice(err.message)}};btn('Профиль',p,()=>open('profile'));return}
if(admin&&ready)btn('+ Добавить запись',p,()=>edit(null));const list=data[current]||[];if(!list.length)el('p','Пока нет записей.',p);for(const item of list){const a=el('article',undefined,p);el('h3',item.title,a);for(const [k,label] of sections[current][2]){if(k==='title'||!item[k])continue;if(k==='image'){if(/^data:image\/(png|jpeg|webp);base64,/.test(item[k])){const im=el('img',undefined,a);im.src=item[k];im.alt='Фото к публикации'}}else el('p',label+': '+item[k],a)}if(admin&&ready){btn('Изменить',a,()=>edit(item));btn('Удалить',a,async()=>{if(!confirm('Удалить запись?'))return;try{await save({...data,[current]:data[current].filter(x=>x.id!==item.id)});render()}catch(err){notice(err.message)}})}}}
function field(parent,label,type,value=''){const l=el('label',label,parent),i=el(type==='textarea'?'textarea':type==='select'?'select':'input',undefined,l);if(i.tagName==='INPUT')i.type=type;if(type==='select')for(const s of ['Активно','Завершено','На рассмотрении']){const o=el('option',s,i);o.value=s}if(type==='file')i.accept='image/png,image/jpeg,image/webp';else i.value=value|| (type==='select'?'Активно':'');return i}
function edit(item){editing=item;$('editor').hidden=false;const p=$('fields');p.replaceChildren();for(const [k,label,type='text'] of sections[current][2]){const i=field(p,label,type,item?.[k]);i.name=k;if(k==='title')i.required=true;if(type==='file'&&item?.image){const l=el('label','Удалить текущее фото',p),c=el('input',undefined,l);c.type='checkbox';c.name='removeImage'}}$('editor').scrollIntoView({behavior:'smooth'})}
async function photo(file){if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10000000)throw Error('Выберите PNG, JPEG или WebP до 10 МБ');const bitmap=await createImageBitmap(file),scale=Math.min(1,1000/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();return c.toDataURL('image/jpeg',.72)}
$('editor').onsubmit=async e=>{e.preventDefault();const k=current,form=e.currentTarget,submit=form.querySelector('button[type=submit]');submit.disabled=true;try{const item={id:editing?.id|| (crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36)),...editing};for(const [name,,type] of sections[k][2]){const i=form.elements[name];if(type==='file'){if(form.elements.removeImage?.checked)item[name]='';if(i.files[0])item[name]=await photo(i.files[0])}else item[name]=i.value.trim()}if(!item.title)throw Error('Введите заголовок');const list=[...(data[k]||[])],idx=list.findIndex(x=>x.id===item.id);if(idx<0)list.unshift(item);else list[idx]=item;await save({...data,[k]:list});if(current===k){form.hidden=true;render()}}catch(err){notice(err.message)}finally{submit.disabled=false}};
$('cancel').onclick=()=>{$('editor').hidden=true};$('back').onclick=home;for(const [k,[icon,label]] of Object.entries(sections)){const b=btn('', $('menu'),()=>open(k));el('span',icon,b);el('span',label,b);el('span','›',b)}$('profileButton').onclick=()=>open('profile');for(let i=0;i<32;i++){const f=el('span','❄',$('snow'));f.className='flake';f.style.left=Math.random()*100+'%';f.style.fontSize=8+Math.random()*12+'px';f.style.animationDuration=7+Math.random()*12+'s';f.style.animationDelay=-Math.random()*15+'s'}notice(online?'Подключение к базе…':'Локальный режим · данные на устройстве');load().then(()=>{if(online)notice('Общая база подключена');if(current)render()}).catch(e=>notice(e.message));
let account=null;
function updateProfileButton(){
 const b=$('profileButton');
 b.replaceChildren();
 const image=account?.avatar;
 function reset(){b.textContent='♙';b.style.removeProperty('padding');b.style.removeProperty('overflow');}
 if(typeof image==='string' && /^data:image\/jpeg;base64,/.test(image)){
  const img=document.createElement('img');
  img.alt='';
  img.style.cssText='display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit;';
  img.onerror=()=>{if(b.contains(img))reset();};
  b.style.padding='0';b.style.overflow='hidden';b.append(img);img.src=image;
 }else reset();
}
const rpc=(name,body)=>api('/rest/v1/rpc/state128_'+name,'POST',body);
let passwordResetChallenge='';
async function completePasswordReset(challenge,newPassword){
 const r=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/state128_complete_password_reset',{method:'POST',headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json'},body:JSON.stringify({reset_token:challenge,new_password:newPassword}),cache:'no-store'});
 let j;try{j=await r.json()}catch{throw Error('Ошибка сервера '+r.status)}
 if(!r.ok||j!==true)throw Error(j?.code==='P0001'?j.message:'Ошибка сервера '+r.status);
}
function resetPasswordForm(p){
 el('h3','Установите собственный пароль',p);
 el('p','Временный пароль не даёт доступа к аккаунту. Придумайте новый пароль, затем войдите с ним.',p);
 const f=el('form',undefined,p), next=field(f,'Новый пароль','password'), again=field(f,'Повторите пароль','password');
 for(const i of [next,again]){i.required=true;i.minLength=6;i.maxLength=64;i.autocomplete='new-password';}
 const submit=el('button','Установить пароль',f);submit.type='submit';
 const cancel=btn('Вернуться ко входу',p,()=>{passwordResetChallenge='';render();});
 f.onsubmit=async e=>{e.preventDefault();if(!passwordResetChallenge||submit.disabled)return;
  if(next.value!==again.value){notice('Пароли не совпадают');return;}
  if(new TextEncoder().encode(next.value).length>72){notice('Пароль должен занимать не более 72 байт');return;}
  const challenge=passwordResetChallenge;submit.disabled=cancel.disabled=true;
  try{await completePasswordReset(challenge,next.value);if(passwordResetChallenge===challenge){passwordResetChallenge='';render();notice('Пароль изменён. Войдите снова.');}}
  catch(err){if(passwordResetChallenge===challenge){notice(err.message);}}
  finally{next.value=again.value='';submit.disabled=cancel.disabled=false;}
 };
}
function profile(p){
 if(passwordResetChallenge){resetPasswordForm(p);return;}
 if(!account){let register=false;const f=el('form',undefined,p),nick=field(f,'Ник','text'),pass=field(f,'Пароль','password');nick.required=true;nick.maxLength=24;pass.required=true;pass.minLength=6;pass.maxLength=64;const submit=el('button','Войти',f);submit.type='submit';const toggle=btn('Регистрация',p,()=>{register=!register;submit.textContent=register?'Зарегистрироваться':'Войти';toggle.textContent=register?'Уже есть аккаунт':'Регистрация'});if(!online){submit.disabled=true;el('p','Подключите Supabase для входа.',p)}f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{const r=await rpc(register?'register':'login',{nickname:nick.value.trim(),password:pass.value});if(!r)throw Error('Вход или регистрация не выполнены');if(r.must_change_password===true){if(typeof r.reset_token!=='string'||!(/^[a-f0-9]{64}$/).test(r.reset_token))throw Error('Не удалось начать смену пароля');passwordResetChallenge=r.reset_token;account=null;token='';admin=false;render();notice('Установите новый пароль');return;}if(typeof r.token!=='string'||!(/^[a-f0-9]{64}$/).test(r.token))throw Error('Не удалось получить сессию');account=r;token=r.token;admin=['creator','admin'].includes(r.role);notice('Вход выполнен');render()}catch(e){notice(e.message)}finally{pass.value='';submit.disabled=!online}};return}
 el('h3',account.nick,p);el('p',({creator:'Создатель',admin:'Администратор',player:'Игрок'})[account.role],p);
 if(account.avatar&&/^data:image\/jpeg;base64,/.test(account.avatar)){const im=el('img',undefined,p);im.src=account.avatar;im.className='avatar'}
 const av=field(p,'Аватар','file');btn('Сохранить аватар',p,async()=>{try{if(!av.files[0])return;const image=await photo(av.files[0]);await rpc('avatar',{session_token:token,image});account.avatar=image;render()}catch(e){notice(e.message)}});
 const f=el('form',undefined,p),old=field(f,'Текущий пароль','password'),next=field(f,'Новый пароль','password');old.required=next.required=true;next.minLength=6;el('button','Сменить пароль',f).type='submit';f.onsubmit=async e=>{e.preventDefault();try{await rpc('password',{session_token:token,old_password:old.value,new_password:next.value});account=null;token='';admin=false;notice('Пароль изменён. Войдите снова.');render()}catch(e){notice(e.message)}finally{old.value=next.value=''}};
 if(admin&&account.role!=='creator')btn('Панель управления',p,()=>open('admin'));
 if(account.role==='creator'){const n=field(p,'Ник игрока','text');for(const [label,role] of [['Назначить администратором','admin'],['Снять администратора','player']])btn(label,p,async()=>{try{await rpc('role',{session_token:token,nickname:n.value.trim(),new_role:role});notice('Роль изменена')}catch(e){notice(e.message)}})}
 btn('Выйти',p,async()=>{const t=token;account=null;token='';admin=false;render();try{await rpc('logout',{session_token:t});notice('Выход выполнен')}catch(e){notice('Локальный выход выполнен')}})
}
