// Only reload pages that opt in and can safely leave.
export const build='20261227-mobile1';
export function watchVersion(page,canLeave=()=>true,beforeReload=()=>{}){
 let checking=false,reloading=false;
 const safe=()=>!document.hidden&&!document.querySelector('dialog[open]')&&
  !document.activeElement?.matches('input,select,textarea,[contenteditable=true]')&&canLeave();
 async function check(){
  if(checking||reloading||!safe()||!navigator.onLine)return;
  checking=true;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),10000);
  try{
   const r=await fetch('./version.json?from='+build+'&t='+Date.now(),{cache:'no-store',signal:controller.signal});
   if(!r.ok)return;
   const {version}=await r.json();
   if(typeof version!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(version)||version===build||!safe())return;
   const url=new URL(location.href);
   const key='mc-updated-'+page;
   if(url.searchParams.get('v')===version||sessionStorage.getItem(key)===version)return;
   beforeReload(version);
   sessionStorage.setItem(key,version);
   url.searchParams.set('v',version);
   reloading=true;
   location.replace(url.href);
  }catch{/* A temporary outage must not interrupt the current view. */}
  finally{clearTimeout(timer);checking=false}
 }
 window.addEventListener('pageshow',e=>{if(e.persisted)check()});
 document.addEventListener('visibilitychange',check);
 window.addEventListener('online',check);
 document.addEventListener('close',check,true);
 setInterval(check,300000);
 check();
}
