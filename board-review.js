import {requestBoardConnection} from './board-control.js?v=20261214-green1';

export function reviewDialog(cloud,owner,target,label,reload){
 if(document.getElementById('reviewDialog'))return;
 cloud.checkScope(owner);
 const dialog=document.createElement('dialog');
 dialog.id='reviewDialog';
 dialog.style.cssText='width:min(390px,88vw);border:0;border-radius:16px;padding:22px;color:#15394a;box-sizing:border-box';
 const icare=target.op==='icare';
 const verb=target.op==='icare_green'?'批次簽核 iCare 綠燈':icare?'簽核 iCare':target.checked?'勾選主管查核':'取消主管查核';
 dialog.innerHTML=`<form style="display:grid;gap:12px">
 <strong style="font-size:1.25rem"></strong><div></div>
 ${icare?'<label>處置內容<input maxlength="120" name="note" placeholder="綠燈留空採正常出勤" autocomplete="off"></label><small>請先核對原始紀錄。黃燈及紅燈必須填寫處置。</small>':''}
 <small>將使用已登入帳號對應的主管身分寫回原站。</small>
 <p role="status" aria-live="polite"></p>
 <button type="submit" class="icare-refresh" style="padding:12px;background:#126459;color:white;font-size:1rem">確認寫回原站</button>
 <button type="button" class="icare-refresh">關閉</button></form>`;
 const form=dialog.querySelector('form'),status=form.querySelector('p');
 form.querySelector('strong').textContent=verb;
 form.querySelector('div').style.cssText='white-space:pre-line;max-height:42vh;overflow:auto;line-height:1.7';
 form.querySelector('div').textContent=target.unit+' · '+label;
 form.querySelectorAll('input').forEach(el=>el.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:16px;padding:9px;margin-top:4px');
 const close=form.querySelector('[type=button]'),submit=form.querySelector('[type=submit]');
 close.onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(close.disabled)e.preventDefault();};
 dialog.onclose=()=>{form.reset();dialog.remove();};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  const note=form.elements.note?.value.trim()||'';
  submit.disabled=close.disabled=true;
  form.querySelectorAll('input').forEach(el=>el.disabled=true);
  try{
   await requestBoardConnection(cloud,false,text=>{status.textContent=text;},{...target,owner,note});
   cloud.checkScope(owner);
   status.textContent=target.op==='icare_green'?'原站已回讀確認 '+(target.selection.split('1').length-1)+' 筆。':'原站已回讀確認。';
  }catch(e){
   status.textContent=(e.message||'未收到確認')+' 請先核對原站結果再操作。';
  }finally{
   close.disabled=false;submit.hidden=true;
   if(dialog.isConnected)await reload();
  }
 };
 document.body.append(dialog);dialog.showModal();
}
