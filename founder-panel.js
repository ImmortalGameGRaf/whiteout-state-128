'use strict';
(() => {
 const menu=$('menu');
 let control=null;
 const allowed=()=>Boolean(account?.role==='creator'&&admin&&token);
 function syncFounderPanel(){
  if(!allowed()){
   if(control){control.remove();control=null;}
   return;
  }
  if(control?.isConnected)return;
  control=btn('',menu,()=>{
   if(allowed())open('admin');
   else syncFounderPanel();
  });
  control.id='founderPanelButton';
  el('span','⚙',control);
  el('span','Панель управления',control);
  el('span','›',control);
 }
 // Hook after avatar and social scripts have installed their own header wrappers.
 const prior=updateProfileButton;
 updateProfileButton=function(...args){
  const result=prior.apply(this,args);
  syncFounderPanel();
  return result;
 };
 syncFounderPanel();
})();
