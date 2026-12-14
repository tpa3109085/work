import {requestBoardConnection,signReview} from './board-control.js?v=20261214-click1';

export function reviewDialog(cloud,owner,target,label,reload){
 if(document.getElementById('reviewDialog'))return;
 cloud?.checkScope(owner);
 const dialog=document.createElement('dialog');
 dialog.id='reviewDialog';
 dialog.style.cssText='width:min(390px,88vw);border:0;border-radius:16px;padding:22px;color:#15394a;box-sizing:border-box';
 const icare=target.op==='icare';
 const verb=icare?'簽核 iCare':target.checked?'勾選主管查核':'取消主管查核';
 dialog.innerHTML=`<form style="display:grid;gap:12px">
 <strong style="font-size:1.25rem"></strong><div></div>
 <label>主管姓名<input required name="signer" maxlength="40" autocomplete="off"></label>
 ${icare?'<label>處置內容（請先確認原始紀錄）<input required maxlength="120" name="note" autocomplete="off"></label>':''}
 <label>主管授權碼<input required name="secret" type="password" autocomplete="off" minlength="24" maxlength="24"></label>
 <small>請在本機執行「主管查核授權.cmd」取得個人授權碼。確認後會直接寫入原站。</small>
 <p role="status" aria-live="polite"></p>
 <button type="submit" class="icare-refresh" style="padding:12px;background:#126459;color:white;font-size:1rem">確認寫回原站</button>
 <button type="button" class="icare-refresh">關閉</button></form>`;
 const form=dialog.querySelector('form'),status=form.querySelector('p');
 form.querySelector('strong').textContent=verb;
 form.querySelector('div').textContent=target.unit+' · '+label;
 form.querySelectorAll('input').forEach(el=>el.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:16px;padding:9px;margin-top:4px');
 const close=form.querySelector('[type=button]'),submit=form.querySelector('[type=submit]');
 close.onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(close.disabled)e.preventDefault();};
 dialog.onclose=()=>{form.reset();dialog.remove();};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  const signer=form.elements.signer.value.trim(),note=form.elements.note?.value.trim()||'';
  if(!signer||(icare&&!note)){status.textContent='請填寫完整資料。';return;}
  if(!confirm([target.unit,label,verb,signer,note,'確定寫回原站？'].filter(Boolean).join('\n')))return;
  const key=form.elements.secret.value.trim();form.elements.secret.value='';
  submit.disabled=close.disabled=true;
  form.querySelectorAll('input').forEach(el=>el.disabled=true);
  try{
   const review={...target,owner,signer,note,key};
   if(cloud){
    await requestBoardConnection(cloud,false,text=>{status.textContent=text;},review);
   }else{
    status.textContent='正在核對本機授權及原站紀錄…';
    const id=crypto.randomUUID().replaceAll('-','');
    const payload={id,...await signReview(review,id)};
    const response=await fetch('./api/board-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(response.status===404)throw Error('本機看板服務尚未更新。');
    const result=await response.json();
    if(!result.ok)throw Error(result.error||'無法確認原站結果。');
   }
   cloud?.checkScope(owner);
   status.textContent='原站已回讀確認。';
  }catch(e){
   status.textContent=(e.message||'未收到確認')+' 請先核對原站結果再操作。';
  }finally{
   close.disabled=false;submit.hidden=true;
   if(dialog.isConnected)await reload();
  }
 };
 document.body.append(dialog);dialog.showModal();
}
