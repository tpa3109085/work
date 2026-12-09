import {documentDeadline,urgentDocuments,warningSignature,taipeiDayNumber} from './odis-deadlines.js?v=20261210-odis-archive1';
import {Cloud} from './api.js?v=20261210-odis-archive1';
import config from './config.js?v=20261210-odis-archive1';
import {ODIS_KEYS,documentKey,documentMatchesOwner} from './odis-protocol.js?v=20261210-odis-archive1';
/* ODIS: PIN-only local reader; no scheduled fetching or push. */
const ODIS_CLOCK_REFRESH_MS=30000;
const REMOTE_HOST_STALE_MS=180000;
const REMOTE_CLOCK_TOLERANCE_MS=-60000;
const REMOTE_REQUEST_POLL_MS=3000;
const REMOTE_REQUEST_ATTEMPTS=50;
const RECORD_CACHE_LIMIT=16;
const URGENT_BANNER_DAYS=3;
const root=document.getElementById('odisRoot'),local=['127.0.0.1','localhost'].includes(location.hostname);
let listing=null,busy=false,selectedCategory=null,listVisible=false,renderedDay=null,lastWarningSignature='',selectedArchiveKey=null;
const deadlineDialog=document.createElement('dialog');deadlineDialog.id='odisDeadlineDialog';deadlineDialog.className='odis-deadline-dialog';deadlineDialog.setAttribute('aria-labelledby','odisDeadlineTitle');document.body.append(deadlineDialog);
const CATEGORIES=["主辦公文","受會公文","決行公文","會核公文"];
const cloud=local?null:new Cloud(config);let recordOwner=null;const recordCache=new Map();
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const stamp=value=>value?new Date(value).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false}):'—';
async function request(path,options={}){const response=await fetch(path,{cache:'no-store',...options});if(!response.ok)throw Error('本機公文服務未啟動，請先開啟本機網頁。');return response.json();}
function prompt(message=''){
 listing=null;listVisible=false;lastWarningSignature='';selectedArchiveKey=null;if(deadlineDialog.open)deadlineDialog.close();deadlineDialog.replaceChildren();root.replaceChildren();const panel=el('section',undefined,'odis-panel');panel.append(el('h2','公文系統查看'));
 if(!local&&!cloud.session()){const gate=el('div',undefined,'odis-gate');gate.append(el('h3','請先登入工作平台'),el('p','登入後回到本頁，即可查看你的公文清單與內容。'));const login=el('a','登入工作平台','odis-gate-link');login.href='./?view=todos';gate.append(login);panel.append(gate);root.append(panel);return;}
 const intro=el('div',undefined,'odis-intro');intro.append(el('span','ODIS · 唯讀查詢','odis-intro-badge'),el('h3','開始查看公文','odis-intro-title'),el('p','公文資料由本機後台憑證服務讀取；登入後即可在此查看清單與內容。','odis-intro-text'));
 const button=el('button','讀取公文','odis-primary'),error=el('p',message,'odis-error');button.type='button';error.setAttribute('role','alert');intro.append(button,error);panel.append(intro);root.append(panel);
 button.addEventListener('click',async()=>{if(busy)return;busy=true;button.disabled=true;button.textContent='正在讀取…';error.textContent='';try{const data=local?await request('./api/odis?refresh=1'):await remoteList();if(!data.ok)throw Error(data.error||'無法讀取公文');listing=data;renderList();}catch(e){error.textContent=e.message;}finally{button.disabled=false;button.textContent='讀取公文';busy=false;}});

}
function renderList(){
 listVisible=true;renderedDay=taipeiDayNumber();
 const items=(listing.items||[]).filter(i=>Number.isInteger(i.category)&&i.category>=0&&i.category<4);if(!CATEGORIES[selectedCategory])selectedCategory=items[0]?.category??0;
 root.replaceChildren();const panel=el('section',undefined,'odis-panel');panel.append(el('h2',listing.owner+'的公文 · '+items.length+' 件'),el('p','來源讀取：'+stamp(listing.fetched_at)+(listing.cached?'（快取）':''),'odis-hint'),el('p','主辦、受會、決行、會核 · 點選分類卡片查看公文','odis-hint'));
 const exit=el('button','結束查看');exit.type='button';exit.addEventListener('click',async()=>{if(busy)return;busy=true;try{if(local)await request('./api/odis/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});recordCache.clear();prompt();}catch(e){panel.append(el('p',e.message));}finally{busy=false;}});panel.append(exit);
 const cards=el('div',undefined,'odis-category-cards');cards.setAttribute('aria-label','公文分類');
 CATEGORIES.forEach((label,category)=>{const card=el('button',undefined,'odis-category-card'+(selectedCategory===category?' is-active':''));card.type='button';card.dataset.category=String(category);card.setAttribute('aria-pressed',String(selectedCategory===category));card.append(el('span',label),el('strong',String(items.filter(i=>i.category===category).length)),el('small','件'));card.addEventListener('click',()=>{selectedCategory=category;renderList();});cards.append(card);});panel.append(cards,el('h3',CATEGORIES[selectedCategory]));
 const selected=items.filter(i=>i.category===selectedCategory);if(!selected.some(i=>i.key===selectedArchiveKey))selectedArchiveKey=null;if(!selected.length)panel.append(el('p','此類目前沒有公文。','odis-empty'));
 const list=el('ul',undefined,'odis-list');
 for(const item of selected){
  const row=el('li',undefined,'odis-item'),button=el('button');button.type='button';
  if(selectedCategory===2){
   row.classList.add('is-selectable');const label=el('label',undefined,'odis-select'),check=el('input');check.type='checkbox';check.value=item.key;check.setAttribute('aria-label','勾選決行公文 '+item.doc_no);check.checked=selectedArchiveKey===item.key;
   check.addEventListener('change',()=>{selectedArchiveKey=check.checked?item.key:null;for(const other of list.querySelectorAll('.odis-select input'))if(other!==check)other.checked=false;const action=panel.querySelector('#odisArchiveSelected');if(action)action.disabled=!selectedArchiveKey;});label.append(check);row.append(label);
  }
  button.append(el('div',item.status+' · '+item.doc_no,'odis-docno'),el('div',item.subject||'（無主旨）','odis-subject'));
  const progress=item.progress||{},summary=el('div',undefined,'odis-progress-summary');
  summary.append(el('strong',progress.status||'進度待更新','odis-progress-badge'));
  if(progress.unit||progress.person)summary.append(el('span',[progress.unit,progress.person].filter(Boolean).join(' · ')));
  if(progress.updated_at)summary.append(el('span','最新處理 '+progress.updated_at));
  button.append(summary,el('div',(item.date_label||'日期')+'：'+(item.date||'—'),'odis-date'),el('span','查看進度、簽稿與原文','odis-open-hint'));
  if(item.category===2&&item.deadline)button.append(el('div','原始限辦日期：'+item.deadline,'odis-date'));
  const due=documentDeadline(item);if(due&&due.days>=0&&due.days<=3)button.append(el('span',due.label,'odis-due-badge'+(due.days===0?' is-today':'')));
  button.addEventListener('click',()=>openDoc(item));row.append(button);list.append(row);
 }
 panel.append(list);
 if(selectedCategory===2&&selected.length){
  const action=el('button','清稿並歸檔所選公文','odis-primary');action.id='odisArchiveSelected';action.type='button';action.disabled=!selectedArchiveKey;
  const notice=el('p','一次處理一件；送出前會再次確認公文文號。','odis-hint');notice.setAttribute('role','status');
  action.addEventListener('click',async()=>{
   const item=selected.find(row=>row.key===selectedArchiveKey);if(!item||busy)return;
   if(!window.confirm('確認以已設定的 PIN 將公文 '+item.doc_no+' 清稿並存查歸檔？送出後無法在此撤回。'))return;
   busy=true;action.disabled=true;notice.textContent='正在以後台 PIN 核對並送出官方清稿歸檔作業…';
   try{
    if(local){const response=await fetch('./api/odis/archive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:item.key})});const result=await response.json();if(!result.ok)throw Error(result.error||'送出結果未確認，請至官方系統核對。');listing=await request('./api/odis?refresh=1');}
    else{await remoteRequest('archive',item.key);listing=await remoteList();}
    selectedArchiveKey=null;if(!listing.ok)throw Error(listing.error||'清單更新失敗');renderList();
   }catch(error){notice.textContent=error.message+' 請先至官方系統核對，勿直接重複送出。';}
   finally{busy=false;action.disabled=!selectedArchiveKey;}
  });panel.append(action,notice);
 }
 if(listing.partial)panel.append(el('p','目前顯示來源分頁的部分公文。','odis-hint'));root.append(panel);renderDeadlineWarnings(items);
}
function renderProgress(parent,data){
 const progress=data.progress||{},summary=el('section',undefined,'odis-current-progress');
 summary.append(el('h3','最新進度'),el('strong',progress.status||'進度待確認','odis-progress-badge'));
 const fields=el('dl',undefined,'odis-progress-fields');
 for(const [label,value] of [['目前單位',progress.unit],['目前人員',progress.person],['最新處理',progress.last_action],['處理時間',progress.updated_at],['結案方式',progress.method]]){
  if(value)fields.append(el('dt',label),el('dd',value));
 }
 summary.append(fields,el('p','來源核對時間 '+stamp(progress.checked_at||data.fetched_at),'odis-hint'));parent.append(summary);
 if(data.progress_error)parent.append(el('p',data.progress_error,'odis-error'));
 const history=progress.history||[];
 if(!history.length){parent.append(el('p','來源尚無可顯示的處理歷程。','odis-empty'));return;}
 const list=el('ol',undefined,'odis-timeline');
 for(const entry of history){
  const row=el('li');row.append(el('strong',entry.action||'處理紀錄'),el('time',entry.at),el('p',[entry.unit,entry.title,entry.person].filter(Boolean).join(' · ')));
  if(entry.note)row.append(el('p',entry.note,'odis-history-note'));list.append(row);
 }
 parent.append(el('h3','處理歷程'),list);
}

function renderDocumentTab(parent,data,tab){
 parent.replaceChildren();
 if(tab==='progress'){renderProgress(parent,data);return;}
 if(tab==='opinions'){
  parent.append(el('h3','批核意見'));
  const opinions=data.progress?.opinions||[];
  if(data.progress?.opinions_error)parent.append(el('p',data.progress.opinions_error,'odis-error'));
  if(!opinions.length){parent.append(el('p','來源尚無可顯示的批核意見。','odis-empty'));return;}
  for(const entry of opinions){const section=el('section',undefined,'odis-opinion');section.append(el('h4',[entry.title,entry.person].filter(Boolean).join(' ')),el('p',[entry.at,entry.type,entry.draft].filter(Boolean).join(' · '),'odis-hint'),el('pre',entry.content||'（未填寫意見）','odis-doc-body'));parent.append(section);}return;
 }
 const section=data.contents?.[tab];parent.append(el('h3',tab==='draft'?'簽稿正文':'來文原文'));
 if(!section?.ok){parent.append(el('p',section?.error||'此項內容尚未讀取，請按「更新進度與內容」。','odis-content-message'));return;}
 parent.append(el('p',section.content_source+(section.pages?' · '+section.pages+' 頁':''),'odis-hint'),el('pre',section.content,'odis-doc-body'));
 if(section.truncated)parent.append(el('p','內容超出顯示上限。','odis-hint'));
}

async function openDoc(item,force=false){
 if(busy)return;if(deadlineDialog.open)deadlineDialog.close();listVisible=false;busy=true;
 const panel=el('section',undefined,'odis-panel'),back=el('button','返回公文清單'),renew=el('button','更新進度與內容');
 back.type='button';renew.type='button';back.disabled=true;renew.disabled=true;
 back.addEventListener('click',()=>{if(!busy)renderList();});renew.addEventListener('click',()=>openDoc(item,true));
 const loading=el('p','正在核對最新進度，讀取簽稿與原文…','odis-loading');loading.setAttribute('role','status');
 panel.append(back,renew,el('h2',item.subject),loading);root.replaceChildren(panel);
 try{
  const data=local?await request('./api/odis/doc/'+encodeURIComponent(item.key)):await remoteDocument(item.key,force);
  if(!data.ok)throw Error(data.error||'無法讀取公文');
  if(data.progress)item.progress=data.progress;
  panel.append(el('p',data.doc_no+' · '+(data.date_label||'日期')+' '+(data.date||'—'),'odis-hint'));
  const deadline=data.deadline||item.deadline;
  if(deadline)panel.append(el('p','限辦期限：'+deadline,'odis-date'));
  if(data.cached)panel.append(el('p','目前顯示已同步資料，最新來源尚未連線。','odis-content-message'));
  const current=el('div',undefined,'odis-reading-progress'),progress=data.progress||{};
  current.append(el('strong',progress.status||'進度待確認','odis-progress-badge'),el('span',[progress.unit,progress.person].filter(Boolean).join(' · ')));
  if(progress.updated_at)current.append(el('span','最新處理 '+progress.updated_at));panel.append(current);
  const tabs=el('div',undefined,'odis-document-tabs'),content=el('section',undefined,'odis-document-content');
  tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','公文進度與內容');content.id='odisDocumentContent';content.setAttribute('role','tabpanel');
  for(const [key,label] of [['progress','最新進度'],['draft','簽稿正文'],['original','來文原文'],['opinions','批核意見']]){
   const button=el('button',label);button.type='button';button.id='odisTab-'+key;button.dataset.tab=key;button.setAttribute('role','tab');button.setAttribute('aria-controls',content.id);
   button.addEventListener('click',()=>{for(const control of tabs.children)control.setAttribute('aria-selected',String(control===button));current.hidden=key==='progress';content.setAttribute('aria-labelledby',button.id);renderDocumentTab(content,data,key);});tabs.append(button);
  }
  panel.append(tabs,content);tabs.firstChild.click();
 }catch(error){const message=el('p',error.message,'odis-error');message.setAttribute('role','alert');panel.append(message);}
 finally{loading.remove();busy=false;back.disabled=false;renew.disabled=false;}
}
document.getElementById('odisRefresh').addEventListener('click',async()=>{if(!listing||busy)return;busy=true;try{const data=local?await request('./api/odis?refresh=1'):await remoteList();if(!data.ok)throw Error(data.error||'重新讀取失敗');listing=data;renderList();}catch(e){prompt(e.message);}finally{busy=false;}});
function clock(){document.getElementById('odisClock').textContent=new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});if(listing&&listVisible&&!document.hidden&&!busy&&renderedDay!==taipeiDayNumber())renderList();}clock();setInterval(clock,ODIS_CLOCK_REFRESH_MS);prompt();

async function readRecord(key){
 const owner=cloud.scope();if(recordOwner!==owner){recordCache.clear();recordOwner=owner;}
 const manifest=await cloud.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+key+'&select=synced_at&limit=1');cloud.checkScope(owner);
 if(!manifest.length){recordCache.delete(key);return null;}
 if(recordCache.get(key)?.version===manifest[0].synced_at)return recordCache.get(key).data;
 const rows=await cloud.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+key+'&select=original_text,synced_at&limit=1');cloud.checkScope(owner);
 if(!rows.length)return null;
 const payload=JSON.parse(rows[0].original_text||'null');if(!['mc_odis_list_v1','mc_odis_document_v1'].includes(payload?.kind)||!payload.data?.ok)throw Error('公文資料格式不正確');
 recordCache.set(key,{version:rows[0].synced_at,data:payload.data}); if(recordCache.size>RECORD_CACHE_LIMIT)recordCache.delete(recordCache.keys().next().value);return payload.data;
}
async function remoteRequest(command,key){
 const owner=cloud.scope(),rows=await cloud.request('/rest/v1/mc_cloud_state?todo_key=in.('+ODIS_KEYS.host+','+ODIS_KEYS.response+')&select=todo_key,assignment_status,assignment_updated_at');cloud.checkScope(owner);
 const host=rows.find(r=>r.todo_key===ODIS_KEYS.host),age=Date.now()-Date.parse(host?.assignment_updated_at||'');
 if(!Number.isFinite(age)||age>REMOTE_HOST_STALE_MS||age<REMOTE_CLOCK_TOLERANCE_MS)throw Error('本機公文服務未連線；已同步的資料仍可查看。');
 const previous=rows.find(r=>r.todo_key===ODIS_KEYS.response);let state;try{state=JSON.parse(previous?.assignment_status||'null');}catch{}
 if(state?.status==='running'&&Date.now()-Date.parse(previous.assignment_updated_at)<REMOTE_HOST_STALE_MS)throw Error('本機正在處理另一個公文查看要求，請稍後再試。');
 const id=crypto.randomUUID().replaceAll('-','');
 await cloud.request('/rest/v1/rpc/mc_cloud_set_assignment',{method:'POST',body:{p_key:ODIS_KEYS.request,p_value:JSON.stringify({kind:'mc_odis_request_v1',id,command,...(key?{key}:{})})}});
 const status=document.getElementById('odisProgress');status.textContent='已送出手動讀取要求，等待本機後台回覆…';
 try{for(let i=0;i<REMOTE_REQUEST_ATTEMPTS;i++){
  await new Promise(resolve=>setTimeout(resolve,REMOTE_REQUEST_POLL_MS));cloud.checkScope(owner);
  const results=await cloud.request('/rest/v1/mc_cloud_state?todo_key=eq.'+ODIS_KEYS.response+'&select=assignment_status&limit=1');cloud.checkScope(owner);let value;try{value=JSON.parse(results[0]?.assignment_status||'null');}catch{}
  if(value?.id!==id)continue;if(value.status==='success')return;if(value.status==='failed')throw Error(value.error||'本機讀取失敗，請檢查後台設定。');status.textContent='本機正在讀取公文，請稍候…';
 }throw Error('等候本機回覆逾時，請稍後手動重試。');}finally{status.textContent='';}
}
async function remoteList(){await remoteRequest('list');const data=await readRecord(ODIS_KEYS.list);if(!data)throw Error('尚未收到公文清單');return data;}
async function remoteDocument(key,force=false){
 const owner=listing?.owner,record=await documentKey(key),cached=await readRecord(record);
 try{await remoteRequest('document',key);}
 catch(error){if(!force&&listing?.owner===owner&&documentMatchesOwner(cached,owner))return {...cached,cached:true};throw error;}
 const data=await readRecord(record);
 if(listing?.owner!==owner||!documentMatchesOwner(data,owner))throw Error('公文查看人已變更或內容尚未同步，請重新讀取清單及正文。');return data;
}
window.addEventListener('storage',event=>{if(cloud&&event.key===cloud.storageKey){listing=null;recordCache.clear();prompt();}});
if(cloud?.session())readRecord(ODIS_KEYS.list).then(data=>{if(data){listing=data;renderList();}}).catch(error=>prompt(error.message));

function showDeadlinePopup(urgent){
 deadlineDialog.replaceChildren();
 const title=el('h2','公文期限警示');title.id='odisDeadlineTitle'; deadlineDialog.append(title,el('p',`${URGENT_BANNER_DAYS} 天內到期 ${urgent.length} 件（包含今天，依台北日期計算）。`));
 const list=el('ul',undefined,'odis-alert-list');for(const {item,deadline} of urgent){const row=el('li'),button=el('button');button.type='button';button.append(el('strong',deadline.label+' · '+(item.date||deadline.iso)),el('span',item.subject||'（無主旨）'),el('small',CATEGORIES[item.category]+' · '+item.doc_no));button.addEventListener('click',()=>{deadlineDialog.close();selectedCategory=item.category;openDoc(item);});row.append(button);list.append(row);}deadlineDialog.append(list);
 const close=el('button','稍後查看','odis-warning-dismiss');close.type='button';close.addEventListener('click',()=>deadlineDialog.close());deadlineDialog.append(close);
 if(!deadlineDialog.open){if(typeof deadlineDialog.showModal==='function')deadlineDialog.showModal();else deadlineDialog.setAttribute('open','');}
}
function renderDeadlineWarnings(items){
 const urgent=urgentDocuments(items),signature=warningSignature(items);
 const previous=document.getElementById('odisDeadlineBanner');if(previous)previous.remove();
 if(urgent.length){const banner=el('section',undefined,'odis-deadline-banner');banner.id='odisDeadlineBanner';banner.setAttribute('role','alert');banner.append(el('strong',`${URGENT_BANNER_DAYS} 天內到期 ${urgent.length} 件`),el('span','請優先確認辦理期限。'));const view=el('button','查看期限警示');view.type='button';view.addEventListener('click',()=>showDeadlinePopup(urgent));banner.append(view);root.insertBefore(banner,root.firstChild);
  if(signature!==lastWarningSignature){lastWarningSignature=signature;showDeadlinePopup(urgent);}
 }else{lastWarningSignature=signature;if(deadlineDialog.open)deadlineDialog.close();}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)clock();});
