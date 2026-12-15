import {requestBoardConnection} from './board-control.js?v=20261214-green1';

export function reviewDialog(cloud,owner,target,label,reload){
 if(document.getElementById('reviewDialog'))return;
 cloud.checkScope(owner);
 const dialog=document.createElement('dialog');
 dialog.id='reviewDialog';
 dialog.style.cssText='width:min(390px,88vw);border:0;border-radius:16px;padding:22px;color:#15394a;box-sizing:border-box';
 const {light,examples,...request}=target;
 const batch=target.op==='icare_green';
 const icare=target.op==='icare'||batch;
 const green=light==='green'||batch;
 const verb=target.op==='icare_green'?'批次簽核 iCare 綠燈':icare?'簽核 iCare':target.checked?'勾選主管查核':'取消主管查核';
 dialog.innerHTML=`<form style="display:grid;gap:12px">
 <strong style="font-size:1.25rem"></strong><div></div>
 ${icare?`<label>簽核範例<select name="preset"></select></label>
 <label>處置內容<input maxlength="120" name="note" required autocomplete="off" placeholder="選用範例或直接輸入，最多 120 字"></label>
 ${green?'<div class="my-examples"><button type="button" class="icare-refresh" data-save>儲存綠燈範例</button> <button type="button" class="icare-refresh" data-remove hidden>刪除自訂範例</button><small style="display:block">僅儲存在本機瀏覽器，請勿填入個資。</small></div>':'<small>請核對原始紀錄，依實際處置逐筆填寫。</small>'}`:''}
 <small>將使用已登入帳號對應的主管身分寫回原站。</small>
 <p role="status" aria-live="polite"></p>
 <button type="submit" class="icare-refresh" style="padding:12px;background:#126459;color:white;font-size:1rem">確認寫回原站</button>
 <button type="button" class="icare-refresh" data-close>關閉</button></form>`;
 const form=dialog.querySelector('form'),status=form.querySelector('p');
 form.querySelector('strong').textContent=verb;
 form.querySelector('div').style.cssText='white-space:pre-line;max-height:42vh;overflow:auto;line-height:1.7';
 form.querySelector('div').textContent=target.unit+' · '+label;
 form.querySelectorAll('input,select').forEach(el=>el.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:16px;padding:9px;margin-top:4px');
 if(icare){
  const preset=form.elements.preset,note=form.elements.note;
  const official=Array.isArray(examples)?examples.filter(v=>typeof v==='string'&&v.length<=120):[];
  if(green&&!official.includes('正常出勤'))official.unshift('正常出勤');
  const storageKey='icare-green-examples:'+owner+':'+target.unit;
  let mine=[];
  if(green)try{
   const stored=JSON.parse(localStorage.getItem(storageKey)||'[]');
   if(Array.isArray(stored))mine=stored.filter(v=>typeof v==='string'&&v.length<=120);
  }catch{}
  const remove=form.querySelector('[data-remove]');
  const sync=()=>{
   preset.value=[...official,...mine].includes(note.value)?note.value:'';
   if(remove)remove.hidden=!mine.includes(note.value);
  };
  const list=()=>{
   preset.replaceChildren(new Option('自行輸入或選用範例',''));
   for(const text of official)preset.add(new Option(text,text));
   for(const text of mine)preset.add(new Option('我的範例 · '+text,text));
   sync();
  };
  note.value=green?'正常出勤':'';
  list();
  note.oninput=()=>{sync();status.textContent='';};
  preset.onchange=()=>{note.value=preset.value;note.oninput();note.focus();};
  if(green){
   function store(next){
    cloud.checkScope(owner);
    try{localStorage.setItem(storageKey,JSON.stringify(next));mine=next;list();status.textContent='已更新這台裝置的範例。';}
    catch{status.textContent='瀏覽器無法儲存，仍可手動填寫。';}
   }
   form.querySelector('[data-save]').onclick=()=>{
    const value=note.value.trim();
    if(!value||/^[=+@-]/.test(value)){status.textContent='請輸入有效的範例文字。';return;}
    if([...official,...mine].includes(value)){status.textContent='已有相同範例。';return;}
    note.value=value;store([...mine,value]);
   };
   remove.onclick=()=>store(mine.filter(text=>text!==note.value));
  }
 }
 const close=form.querySelector('[data-close]'),submit=form.querySelector('[type=submit]');
 close.onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(close.disabled)e.preventDefault();};
 dialog.onclose=()=>{form.reset();dialog.remove();};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  const note=form.elements.note?.value.trim()||'';
  if(icare&&(!note||/^[=+@-]/.test(note))){status.textContent='請填寫有效的處置內容。';return;}
  submit.disabled=close.disabled=true;
  form.querySelectorAll('input,select,[data-save],[data-remove]').forEach(el=>el.disabled=true);
  try{
   await requestBoardConnection(cloud,false,text=>{status.textContent=text;},{...request,owner,note});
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
