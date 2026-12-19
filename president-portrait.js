'use strict';
(() => {
 const slot = $('presidentPortrait');
 const title = $('president');
 if (!slot || !title) return;
 let generation=0, controller=null, last=null;
 function hide(){slot.hidden=true;slot.replaceChildren();last=null;}
 async function refresh(){
  const g=++generation;
  if(controller)controller.abort();
  if(!online){hide();return;}
  controller=new AbortController();
  const controllerForRequest=controller;
  const timeout=setTimeout(()=>controllerForRequest.abort(),10000);
  try{
   const response=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/state128_president_portrait',{
    method:'POST',headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json'},body:'{}',signal:controllerForRequest.signal,cache:'no-store'
   });
   if(!response.ok)throw Error('Portrait unavailable');
   const value=await response.json();
   if(g!==generation)return;
   if(!value||typeof value.nick!=='string'||!value.nick.trim()){hide();return;}
   title.textContent=value.nick;
   if(value.assigned!==true){hide();return;}
   if(!window.State128Frames?.mount){hide();return;}
   const avatar=typeof value.avatar==='string'?value.avatar:'';
   if(last&&last.nick===value.nick&&last.avatar===avatar&&!slot.hidden)return;
   slot.replaceChildren();
   window.State128Frames.mount(slot,avatar,value.nick,16);
   slot.hidden=false;last={nick:value.nick,avatar};
  }catch(e){if(g===generation)hide();}finally{clearTimeout(timeout);}
 }
 const previous=showHead;
 showHead=function(){previous();if(last&&last.nick!==String(data.president||''))hide();void refresh();};
 void refresh();
 setInterval(()=>{if(!document.hidden)void refresh();},15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
})();
