import {updateAlerts} from './control-alerts.js?v=20261223-check1';
let lastAutomation=null;
import {effective} from './policy.js?v=20261215-cloudpolicy3';
import {calendarEventUrl} from './calendar.js?v=20261208-code-review1';
import {LocalCloud} from './local.js?v=simple1';
import {GroupSettings,readRegistry,bindGroupSettingsLink} from './groups.js?v=20261222-retry4';
import {RemoteControl} from './remote.js?v=20261222-retry4';
import {matchesSource,renderSourceOptions} from './sources.js?v=manualSync1';
import {renderOriginal} from './originals.js?v=20261208-code-review1';
import {readImages,renderImages} from './images.js?v=20261208-code-review1';
import {inDueWindow,matchesDueFilter} from './tracking.js?v=20261208-code-review1';
import {readAutomation,renderAutomation} from './automation.js?v=20261223-check1';
import {prepareImagePanel} from './panel-layout.js?v=20261208-code-review1';
import {selectDashboardView} from './dashboard.js?v=20261208-code-review1';
import {AssignmentDrafts,sortTasks,resetFilters,matchesSmartSearch} from './workspace.js?v=20261208-code-review1';
import {paintUrgency,renderUrgencySummary} from './urgency.js?v=20261208-code-review1';
import config from './config.js?v=20261208-code-review1';
import {Cloud} from './api.js?v=simple1';
import {deadline,mergeRows,validDate,validTime} from './core.js?v=20261208-code-review1';
import {applyCrossMatches,updateLinkedKeys} from './cross-match.js?v=steps1';
const REMOTE_POLL_MS=5000;
const URGENCY_REFRESH_MS=60000;
const DATA_REFRESH_MS=120000;
const APP_BUILD='simple1';
const $=id=>document.getElementById(id);
bindGroupSettingsLink($('groupSettingsLink'),$('groupSettingsPanel'));
prepareImagePanel();
// Older open tabs may have cached markup while loading a newer entry module.
if($('status')&&![...$('status').options].some(option=>option.value==='24小時內到期')){
 const option=document.createElement('option');option.textContent='24小時內到期';$('status').append(option);
}
if(!$('urgencySortNote')&&$('sort')){
 const note=document.createElement('p');note.id='urgencySortNote';note.className='urgency-sort-note';note.textContent='急迫事項優先：已逾期 → 24 小時內到期 → 其他事項；同類別依截止時間排序。';$('sort').closest('.toolbar').after(note);
}
if($('appVersion'))$('appVersion').textContent='主畫面版 · '+APP_BUILD;
let remote,groupControls;
let removedSources=[];
let cloud,all=[],editing=null,busy=false;
let galleryRows=[],galleryLoaded=false,galleryOwner=null;
const selectedKeys=new Set();
let bulkMode=false;
const drafts=new AssignmentDrafts();
try{cloud=['127.0.0.1','localhost'].includes(location.hostname)?new LocalCloud():new Cloud(config);}catch{$('setup').hidden=false;$('loginButton').disabled=true;}
if(cloud){remote=new RemoteControl(cloud,$('remoteControl'));groupControls=new GroupSettings(cloud,$('groupSettingsPanel'),registry=>{removedSources=registry.removed||[];renderSourceOptions($('source'),all,removedSources);if(!document.activeElement?.matches('textarea,input')&&!document.querySelector('.task-options[open]'))render();},remote);remote.onRegistry=registry=>groupControls.update(registry);setInterval(()=>{if(!document.hidden)remote.refresh();},REMOTE_POLL_MS);if(cloud.local){$('localShortcut').hidden=true;$('loginPanel').hidden=true;$('workspace').hidden=false;}}
function showLogin(){all=[];galleryRows=[];galleryLoaded=false;galleryOwner=null;renderImages([], $('imagesPanel'));$('rows').replaceChildren();$('workspace').hidden=true;$('loginPanel').hidden=false;}
function node(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;}
function original(row){
 const details=node('details',undefined,'original'),summary=node('summary',row.sources?.length>1?'查看郵件／LINE 原文':'查看原文');
 if(row.sources?.length>1){
  for(const source of row.sources){
   const section=node('section',undefined,'cross-source-original'),heading=node('h4',`${source.source_type==='LINE'?'LINE':'郵件'} · ${source.subject||'無主旨'}`);
   section.append(heading,node('p',source.task,'task-note'));
   if(source.source_url){const link=node('a',source.source_type==='LINE'?'開啟 LINE 原文':'開啟原始郵件');link.href=source.source_url;link.target='_blank';link.rel='noopener noreferrer';section.append(link);}
   const disclosure=node('details'),label=node('summary','載入來源原文'),content=node('div',undefined,'original-content');
   let loading=false,loaded=false;
   disclosure.addEventListener('toggle',async()=>{
    if(!disclosure.open||loaded||loading)return;
    loading=true;content.textContent='正在載入原文……';
    try{source.original_text=await cloud.original(source.todo_key);renderOriginal(content,source.original_text,{task:row.task,priority:row.priority,assigned_to:row.assigned_to,deadline:row.deadline.display,completed:source.completed,assignment:row.assignment});loaded=true;}
    catch(error){content.textContent=error.message;}
    finally{loading=false;}
   });
   disclosure.append(label,content);section.append(disclosure);details.append(section);
  }
 }else{
  const content=node('div',undefined,'original-content');
  renderOriginal(content,row.original_text,{task:row.task,priority:row.priority,assigned_to:row.assigned_to,deadline:row.deadline.display,completed:row.completed,assignment:row.assignment});
  let loading=false;
  details.addEventListener('toggle',async()=>{if(!details.open||row.original_text||loading)return;loading=true;content.textContent='正在載入原文……';try{row.original_text=await cloud.original(row.todo_key);renderOriginal(content,row.original_text,{task:row.task,priority:row.priority,assigned_to:row.assigned_to,deadline:row.deadline.display,completed:row.completed,assignment:row.assignment});}catch(error){content.textContent=error.message;}finally{loading=false;}});
  details.append(content);
 }
 details.prepend(summary);return details;
}
function assignment(row){
 const cell=node('td',undefined,'assignment');const editor=node('textarea',undefined,'assignment-editor');editor.value=drafts.value(row.todo_key,row.assignment);editor.maxLength=2000;editor.setAttribute('aria-label','交辦情形');editor.placeholder='例如：已交辦、追蹤中、待回覆';
 const actions=node('div',undefined,'assignment-actions'),save=node('button','保存','secondary small'),cancel=node('button','還原','secondary small'),status=node('span',undefined,'assignment-status');status.setAttribute('aria-live','polite');
 const sync=()=>{const dirty=drafts.has(row.todo_key),conflict=drafts.conflict(row.todo_key);editor.dataset.dirty=String(dirty);save.disabled=cancel.disabled=!dirty;status.dataset.state=conflict?'conflict':dirty?'dirty':'saved';status.textContent=conflict?'其他裝置已更新，保存將採用目前輸入內容。':dirty?'尚未保存 · 切換篩選會保留此內容':'已保存';};
 editor.addEventListener('input',()=>{drafts.set(row.todo_key,editor.value,row.assignment);sync();});
 cancel.addEventListener('click',()=>{drafts.discard(row.todo_key);editor.value=row.assignment;sync();});
 save.addEventListener('click',async()=>{
  const value=editor.value.trim();editor.value=value;drafts.set(row.todo_key,value,row.assignment);editor.disabled=save.disabled=cancel.disabled=true;status.textContent='正在保存……';
  try{await updateLinkedKeys(row,key=>cloud.setAssignment(key,value));drafts.saved(row.todo_key,value);row.assignment=value;const current=all.find(x=>x.todo_key===row.todo_key);if(current)current.assignment=value;$('saveNotice').textContent='交辦情形已保存';sync();await load();}
  catch(e){status.textContent='保存失敗，輸入內容已保留：'+e.message;status.dataset.state='error';$('error').textContent=e.message;}
  finally{editor.disabled=false;save.disabled=cancel.disabled=!drafts.has(row.todo_key);}
 });
 sync();actions.append(save,cancel);cell.append(editor,actions,status);return cell;
}
function syncBulkActions(rows=[]) {
 const selectedVisible=rows.filter(row=>selectedKeys.has(row.todo_key)).length;
 $('bulkActions').hidden=!bulkMode;
 $('bulkCount').textContent=`已選 ${selectedKeys.size} 項`;
 $('bulkComplete').disabled=selectedKeys.size===0;
 const selectAll=$('selectAll');
 if(selectAll){
  selectAll.disabled=!bulkMode;
  selectAll.checked=bulkMode&&rows.length>0&&selectedVisible===rows.length;
  selectAll.indeterminate=bulkMode&&selectedVisible>0&&selectedVisible<rows.length;
 }
}

function matchesPolicy(x){
 const v=$('policyFilter').value;
 return !v||x.category===v||(v==='reply'&&x.reply)||(v==='up'&&x.escalation)||(v==='training'&&['P1-D','P1-E'].includes(x.category));
}
function showPolicy(data){
 const filter=$('policyFilter');
 for(const row of all)if(row.category&&![...filter.options].some(o=>o.value===row.category))
   filter.add(new Option(row.category+' '+row.categoryName,row.category));
 const notices=data.notices||[];
 $('noticePanel').hidden=!notices.length;
 const refresh=()=>{
  const kind=$('noticeKind').value;
  $('noticeList').replaceChildren(...notices.filter(n=>!kind||n.priority===kind).map(n=>{
    const p=node('p'),a=node('a',n.priority+' · '+n.label+' ｜ '+n.text);
    if(n.url){a.href=n.url;a.target='_blank';a.rel='noopener';}p.append(a);return p;
  }));
 };
 $('noticeKind').onchange=refresh;refresh();
}
$('policyFilter').addEventListener('change',()=>render());

function historyView(data){
 const rows=mergeRows(data.history||[],data.states);
 $('historyPanel').hidden=!rows.length;
 $('historyCount').textContent='歷史來源 · '+rows.length+' 筆（未完成 '+rows.filter(x=>!x.completed).length+'）';
 function draw(){
  if(!$('historyPanel').open)return;
  const q=$('historyQuery').value.trim().toLowerCase(),s=$('historyState').value;
  const found=rows.filter(x=>(!s||x.completed===(s==='done'))&&[x.subject,x.task,x.assignment].join(' ').toLowerCase().includes(q));
  $('historyRows').replaceChildren(node('p','符合 '+found.length+' 筆'),...found.map(x=>{
    const d=node('details');d.append(node('summary',[x.source_type,x.completed?'已完成':'未完成',x.task].join(' · ')),
      node('p',[x.subject,x.deadline.label,x.deadline.display,x.assignment].filter(Boolean).join(' ｜ ')));return d;
  }));
 }
 $('historyPanel').ontoggle=draw;$('historyQuery').oninput=draw;$('historyState').onchange=draw;draw();
}
let preferences={},filterScope;
function render(){
 const now=new Date();for(const row of all){row.deadline=deadline(row,row.state,now);if(!row.linked_todo_keys)effective(row,now);}
 const pending=all.filter(x=>!x.completed),count=s=>pending.filter(x=>x.deadline.status===s).length;
 $('stats').replaceChildren(...[['逾期',count('已逾期'),'overdue',''],['今天',count('今天到期'),'today',''],['未完成',pending.length,'pending','']].map(([label,value,view,hint])=>{const card=node('button',undefined,'stat stat-'+view);card.type='button';card.dataset.view=view;card.setAttribute('aria-pressed','false');card.append(node('span',label),node('strong',String(value)),node('small',hint+' ↗'));card.addEventListener('click',()=>selectDashboard(view));return card;}));
 $('deadlineTracking').replaceChildren(...[['7 日內到期','next7'],['明日到期','tomorrow']].map(([label,view])=>{const card=node('button',undefined,'stat stat-'+view);card.type='button';card.dataset.view=view;card.append(node('span',label),node('strong',String(all.filter(x=>inDueWindow(x,view)).length)),node('small','點選查看相關事項 ↗'));card.addEventListener('click',()=>selectDashboard(view));return card;}));
 renderUrgencySummary($('reminders'),all,selectDashboard,now);
 updateAlerts($('reminders'),all,lastAutomation,cloud?.local,now);
 const query=$('search').value.toLowerCase().trim();
 const rows=sortTasks(all.filter(x=>matchesPolicy(x)&&matchesSource(x,$('source').value)&&(!$('priority').value||x.priority===$('priority').value)&&matchesDueFilter(x,$('status').value)&&(!$('completion').value||(x.completed?$('completion').value==='done':$('completion').value==='pending'))&&matchesSmartSearch(x,query)),$('sort').value,now);
 rememberView();
 const group=x=>x.completed?5:x.deadline.status==='已逾期'?0:x.deadline.status==='今天到期'?1:x.deadline.day?2:3;
 rows.sort((a,b)=>Number(!!preferences[b.todo_key]?.pin)-Number(!!preferences[a.todo_key]?.pin)||($('sort').value==='urgency'?group(a)-group(b):0));
 const quickStatus={today:'今天到期',tomorrow:'明日到期',next7:'7日內到期'};
 for(const button of document.querySelectorAll('.quick-tabs button')){
  const view=button.dataset.view;
  const selected=$('status').value===(quickStatus[view]||'')&&$('completion').value===(view==='done'?'done':view==='all'?'':'pending');
  button.setAttribute('aria-pressed',String(selected));
 }
 $('urgencySortNote').hidden=$('sort').value!=='urgency';
 $('filterSummary').textContent=[
  $('completion').selectedOptions[0]?.textContent,
  $('source').selectedOptions[0]?.textContent,
  $('priority').selectedOptions[0]?.textContent,
  $('status').selectedOptions[0]?.textContent,
  $('search').value.trim()?`搜尋：${$('search').value.trim()}`:''
 ].filter(Boolean).join(' · ');
 $('resultCount').textContent=`顯示 ${rows.length} 項 · 共 ${all.length} 項待辦`;
 $('empty').hidden=!!rows.length;
 $('rows').replaceChildren(...rows.map(x=>{
  const row=node('tr',undefined,x.completed?'done':x.deadline.status==='已逾期'?'overdue-row':x.deadline.status==='今天到期'?'today-row':'');row.dataset.todoKey=x.todo_key;const check=node('input',undefined,'check');check.type='checkbox';check.checked=x.completed;check.setAttribute('aria-label','標記完成');
   if(x.sources?.length>1){
    check.disabled=true;
    check.indeterminate=x.sources.some(step=>step.completed)&&!x.completed;
    check.setAttribute('aria-label','請逐項勾選合併待辦的完成步驟');
   }
   if(bulkMode && !check.disabled){
    check.checked=selectedKeys.has(x.todo_key);
    check.setAttribute('aria-label','選取此待辦');
   }
   check.addEventListener('change',async()=>{
    if(bulkMode){
     if(check.checked)selectedKeys.add(x.todo_key);else selectedKeys.delete(x.todo_key);
     syncBulkActions(rows);
     return;
    }
    check.disabled=true;
    try{await updateLinkedKeys(x,key=>cloud.complete(key,check.checked));
     if(check.checked)flash('已完成 '+x.task.slice(0,18),()=>updateLinkedKeys(x,key=>cloud.complete(key,false)));
     source.open=false;
     await load();}catch(e){check.checked=x.completed;$('error').textContent=e.message;}finally{check.disabled=false;}
   });
   const completed=node('td');completed.append(check);const priority=node('td',x.priority,'priority '+x.priority);
  const task=node('td',undefined,'task');const source=original(x);const title=node('button',x.task,'task-title task-link');title.type='button';title.setAttribute('aria-expanded','false');
  const noteDiv=node('div',x.sources?.length>1?`郵件 + LINE · ${x.sources.map(source=>source.subject).filter(Boolean).join('／')}`:`${x.source_type} · ${x.subject||''}`,'task-note');
  if(x.source_type==='手動'){
   const edit=node('button','修改事項','secondary');
   edit.type='button';
   edit.onclick=()=>openManual(x);
   noteDiv.append(edit);
  }
  if(x.category){
    noteDiv.append(node('div',[x.category+' '+x.categoryName,x.reply?'需回覆':'',x.locked?'特殊規則保護':'',x.escalation?x.basePriority+' → '+x.priority+' '+x.escalation:''].filter(Boolean).join(' · ')));
    const info=node('details');info.append(node('summary','優先級依據'),node('p','原始 '+x.originalPriority+' ｜ 分類後 '+x.basePriority+' ｜ 目前 '+x.priority+' ｜ '+(x.reason||x.categoryName)));noteDiv.append(info);
  }
  if(x.cross_match){
    const text=x.cross_match.state==='merged'?'已合併為同一管制事項':`疑似同一管制事項，待核對（相似度 ${Math.round(x.cross_match.similarity*100)}%）`;
    const badge=node('span',` [🔗 ${text}]`,'cross-match-badge');
    badge.style.color='#0284c7';
    badge.style.fontSize='12px';
    noteDiv.append(badge);
  }
  task.append(title,noteDiv);
  if(x.sources?.length>1){
   const steps=node('fieldset',undefined,'linked-steps');
   const finished=x.sources.filter(step=>step.completed).length;
   steps.append(node('legend',`完成步驟 ${finished}/${x.sources.length}`));
   for(const step of x.sources){
    const line=node('div');
    const label=node('label');
    const input=node('input');
    input.type='checkbox';
    input.checked=step.completed;
    label.append(input,document.createTextNode(' '+(step.source_type==='LINE'?'LINE':'郵件')+' · '+step.task));
    line.append(label);steps.append(line);
    input.addEventListener('change',async()=>{
     const checked=input.checked;
     steps.disabled=true;
     try{
      await cloud.complete(step.todo_key,checked);
      await load();
     }catch(error){
      input.checked=step.completed;
      $('error').textContent=error.message;
     }finally{steps.disabled=false;}
    });
   }
   task.append(steps);
  }
  task.append(source);
  task.prepend(node('span','','urgency-badge'));
  const owner=node('td',x.assigned_to||'待確認','owner');const due=node('td',undefined,'deadline-cell');due.append(node('span',x.deadline.display,'badge deadline-date '+(!x.completed&&x.deadline.status==='已逾期'?'overdue':!x.completed&&x.deadline.status==='今天到期'?'today':'')),node('div',x.deadline.status+' · '+x.deadline.label,'task-note deadline-status'));
  const edit=node('button','修改期限','secondary small');edit.addEventListener('click',()=>openDeadline(x));due.append(edit);const calendar=node('button','加入 Google 日曆','secondary small calendar-link');calendar.type='button';calendar.title='帶入原文文字，開啟可編輯行程後再儲存';calendar.addEventListener('click',async()=>{
   const draft=window.open('about:blank','_blank');if(draft){draft.opener=null;draft.document.title='正在讀取原文';draft.document.body.textContent='正在讀取原文，請稍候……';}
   calendar.disabled=true;calendar.textContent='讀取原文中…';
   try{if(!x.original_text)x.original_text=await cloud.original(x.todo_key);const url=calendarEventUrl(x);if(draft)draft.location.replace(url);else{$('error').textContent='原文已讀取，請允許彈出視窗後再按一次「加入 Google 日曆」。';}}
   catch(error){if(draft)draft.close();$('error').textContent='原文讀取失敗，尚未開啟日曆行程：'+error.message;}
   finally{calendar.disabled=false;calendar.textContent='加入 Google 日曆';}
  });taskOptions(x,task,title,source,noteDiv,calendar,assignment(x),due,edit);
  priority.textContent=({P1:'P1 緊急',P2:'P2 重要',P3:'P3 一般',P4:'P4 低優先'})[x.priority]||x.priority;
  row.append(completed,priority,task,owner,due);paintUrgency(row,x,now);return row;
 }));
 syncBulkActions(rows);
}
function selectDashboard(view){$('policyFilter').value='';selectDashboardView(view,document,render);}
function refreshUrgentDeadlines(){
 if(document.hidden||!cloud?.session())return;
 const now=new Date();for(const row of all){row.deadline=deadline(row,row.state,now);if(!row.linked_todo_keys)effective(row,now);}
 const interacting=editing||drafts.size||document.querySelector('.task-options[open]')||document.querySelector('.original[open]')||document.activeElement?.matches('input,textarea,select,button');
 if(!interacting){render();return;}
 // Update only indicators while someone is editing or reading; do not replace or move their row.
 const lookup=new Map(all.map(row=>[row.todo_key,row]));
 for(const element of $('rows').children){const row=lookup.get(element.dataset.todoKey);if(!row)continue;paintUrgency(element,row,now);element.classList.toggle('overdue-row',!row.completed&&row.deadline.status==='已逾期');element.classList.toggle('today-row',!row.completed&&row.deadline.status==='今天到期');const note=element.querySelector('.deadline-status');if(note)note.textContent=row.deadline.status+' · '+row.deadline.label;const badge=element.querySelector('.deadline-date');if(badge){badge.classList.toggle('overdue',!row.completed&&row.deadline.status==='已逾期');badge.classList.toggle('today',!row.completed&&row.deadline.status==='今天到期');}}
 renderUrgencySummary($('reminders'),all,selectDashboard,now);
 updateAlerts($('reminders'),all,lastAutomation,cloud?.local,now);
}
setInterval(refreshUrgentDeadlines,URGENCY_REFRESH_MS);
async function load({reconcile=false}={}){
 if(document.hidden||editing||document.querySelector('.original[open]')||document.activeElement?.matches('.assignment-editor'))return;
 try{const data=await cloud.data({reconcile});all=applyCrossMatches(mergeRows(data.todos,data.states).map(x=>effective(x)));showPolicy(data);historyView(data);drafts.setScope(cloud.local?cloud.url:cloud.session()?.user?.id);drafts.reconcile(all);if(cloud.local)groupControls.update(data.registry||readRegistry(data.todos));else await remote?.refresh();renderSourceOptions($('source'),all,removedSources);restoreView(data);if(cloud.local)renderImages(readImages(data.todos),$('imagesPanel'),{link:linkLocalImage});else{syncGalleryScope();renderGallery();if($('imagesPanel').open)await loadGallery();} lastAutomation=readAutomation(data.states);renderAutomation(lastAutomation,$('automationPanel'),{onRetryGroup:async group=>{const tools=$('toolsPanel');if(tools)tools.open=true;const panel=$('remoteControl');if(panel)panel.open=true;remote.input.value=group;remote.form.scrollIntoView({behavior:'smooth',block:'center'});await remote.submit();}});$('loginPanel').hidden=true;$('workspace').hidden=false;$('error').textContent='';$('updated').textContent='資料讀取時間：'+new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+' · 台北時間';render();}
 catch(e){if(!cloud.session())showLogin();$('loginError').textContent=$('error').textContent=e.message;}
}
function syncGalleryScope(){const owner=cloud.session()?.user?.id||'session';if(owner!==galleryOwner){galleryOwner=owner;galleryRows=[];galleryLoaded=false;}}
function renderGallery(){const panel=$('imagesPanel');renderImages(readImages(galleryRows),panel);if(!galleryLoaded){const heading=panel.querySelector('.image-gallery-heading');if(heading)heading.textContent='圖片與辨識結果 · 點開後載入';const count=panel.querySelector('.automation-image-count');if(count)count.textContent='點開載入';const empty=panel.querySelector('.image-empty');if(empty)empty.hidden=true;}}
async function loadGallery(){
 if(cloud.local||!cloud.session()||document.hidden)return;syncGalleryScope();const owner=galleryOwner;
 try{const rows=await cloud.images();if(owner!==galleryOwner)return;galleryRows=rows;galleryLoaded=true;renderGallery();}
 catch(error){const hint=$('imagesPanel').querySelector('.task-note');if(hint)hint.textContent='圖片暫時無法載入：'+error.message;}
}
$('imagesPanel').addEventListener('toggle',()=>{if($('imagesPanel').open&&!cloud?.local)loadGallery();});
$('remoteControl').addEventListener('toggle',()=>{if($('remoteControl').open&&!document.hidden)remote?.refresh({force:true});});
async function linkLocalImage(item){
 if(item.status==='pending'){await cloud.get('/api/image-link',{key:item.image_key,retry:true});return;}
 const data=await cloud.get('/api/image-messages?group='+encodeURIComponent(item.group_name));
 const choices=data.messages.slice(0,20).map(row=>row.id+' · '+row.sent_at+' · '+row.sender).join('\n');
 const answer=prompt('請輸入圖片所屬的消息 ID；取消可保留原狀。\n'+choices);if(answer===null)return;
 const id=Number(answer);if(!data.messages.some(row=>row.id===id))throw Error('請選擇此群組的有效圖片消息 ID');
 await cloud.get('/api/image-link',{key:item.image_key,message_id:id});
}
function openDeadline(row){editing=row;$('deadlineTask').textContent=row.task;$('analysisDeadline').textContent='分析期限：'+deadline(row).display;$('deadlineDate').value=row.deadline.day;$('deadlineTime').value=row.deadline.clock;$('deadlineError').textContent='';$('deadlineDialog').showModal();}
async function saveDeadline(mode,clear=false){
 if(!editing||busy)return;const day=clear?null:$('deadlineDate').value||null,clock=clear?null:$('deadlineTime').value||null;
 if(mode==='manual'&&!clear&&(!validDate(day)||(clock&&!validTime(clock)))){$('deadlineError').textContent='請選擇有效日期與時間。';return;}
 busy=true;const buttons=[...$('deadlineDialog').querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
 try{await updateLinkedKeys(editing,key=>cloud.setDeadline(key,mode,mode==='manual'?day:null,mode==='manual'?clock:null));editing=null;$('deadlineDialog').close();await load();}
 catch(e){$('deadlineError').textContent=e.message;}finally{busy=false;buttons.forEach(b=>b.disabled=false);}
}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();$('loginButton').disabled=true;$('loginError').textContent='';try{await cloud.login($('email').value.trim(),$('password').value);$('password').value='';await load();}catch(error){$('loginError').textContent=error.message;}finally{$('loginButton').disabled=false;}});
$('refresh').addEventListener('click',()=>load({reconcile:true}));
$('resetFilters').addEventListener('click',()=>{$('policyFilter').value='';resetFilters(document);render();});
$('bulkMode').addEventListener('click',()=>{
 bulkMode=!bulkMode;
 if(!bulkMode)selectedKeys.clear();
 $('bulkMode').textContent=bulkMode?'結束批量選取':'批量選取';
 $('bulkMode').setAttribute('aria-pressed',String(bulkMode));
 render();
});
$('selectAll').addEventListener('change',()=>{
 if(!bulkMode)return;
 const checked=$('selectAll').checked;
 const visibleRows=sortTasks(all.filter(x=>{
  const query=$('search').value.trim();
  return !x.sources?.length&&matchesPolicy(x)&&matchesSource(x,$('source').value)&&(!$('priority').value||x.priority===$('priority').value)&&matchesDueFilter(x,$('status').value)&&(!$('completion').value||(x.completed?$('completion').value==='done':$('completion').value==='pending'))&&matchesSmartSearch(x,query);
 }),$('sort').value,new Date());
 for(const row of visibleRows){if(checked)selectedKeys.add(row.todo_key);else selectedKeys.delete(row.todo_key);}
 render();
});
$('bulkClear').addEventListener('click',()=>{selectedKeys.clear();bulkMode=false;$('bulkMode').textContent='批量選取';$('bulkMode').setAttribute('aria-pressed','false');render();});
$('bulkComplete').addEventListener('click',async()=>{
 if(!selectedKeys.size)return;
 const selectedRows=all.filter(row=>selectedKeys.has(row.todo_key));
 const button=$('bulkComplete');
 button.disabled=true;
 try{
  const results=await Promise.allSettled(selectedRows.map(row=>updateLinkedKeys(row,key=>cloud.complete(key,true))));
  let successCount=0;
  results.forEach((result,index)=>{
   if(result.status==='fulfilled'){successCount++;selectedKeys.delete(selectedRows[index].todo_key);}
   else $('error').textContent='部分批量標記完成失敗：'+(result.reason?.message||'未知錯誤');
  });
  $('saveNotice').textContent=successCount?`已標記完成 ${successCount} 項`:'';
  if(!selectedKeys.size){
   bulkMode=false;
   $('bulkMode').textContent='批量選取';
   $('bulkMode').setAttribute('aria-pressed','false');
  }
  await load();
 }catch(error){
  $('error').textContent='批量標記完成失敗：'+error.message;
 }finally{
  button.disabled=false;
  syncBulkActions();
 }
});
for(const id of ['source','priority','status','completion','sort'])$(id).addEventListener('change',render);$('search').addEventListener('input',render);
$('saveDeadline').addEventListener('click',()=>saveDeadline('manual'));$('resetDeadline').addEventListener('click',()=>saveDeadline('analysis'));$('clearDeadline').addEventListener('click',()=>saveDeadline('manual',true));
$('cancelDeadline').addEventListener('click',()=>{if(!busy){editing=null;$('deadlineDialog').close();load();}});$('deadlineDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();else editing=null;});
if(cloud?.session()){load();if(!document.hidden)remote?.refresh();}setInterval(()=>{if(!document.hidden&&cloud?.session()&&!editing&&!document.querySelector('.task-options[open]'))load();},DATA_REFRESH_MS);
async function resumeHomeScreen(){
 refreshUrgentDeadlines();
 if(document.hidden||editing||drafts.size||document.activeElement?.matches('input,textarea'))return;
 try{
  const response=await fetch('./version.json?from='+APP_BUILD,{cache:'no-store'});
  if(response.ok){const {version}=await response.json();
   if(typeof version==='string'&&/^[a-zA-Z0-9-]+$/.test(version)&&version!==APP_BUILD&&sessionStorage.getItem('mc-reloaded-build')!==version){
    sessionStorage.setItem('mc-reloaded-build',version);const url=new URL(location.href);url.searchParams.set('v',version);location.replace(url.href);return;
   }
  }
 }catch{}
 if(cloud?.session())await load();
}
window.addEventListener('pageshow',resumeHomeScreen);
document.addEventListener('visibilitychange',resumeHomeScreen);

window.addEventListener('online',()=>{if(!document.hidden){remote?.refresh({force:true});if(cloud?.session())load();}});

window.addEventListener('beforeunload',event=>{if(drafts.size){event.preventDefault();event.returnValue='';}});

let manualRow,manualKey;
const manualForm=$('manualForm');
manualForm.elements.due.oninput=()=>{
 $('advance').disabled=!manualForm.elements.due.value;
};
function openManual(row){
 manualRow=row;
 manualKey=row?.todo_key||Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
 manualForm.reset();
 $('advance').parentElement.hidden=!!row;
 $('advance').disabled=true;
 $('manualTitle').textContent=row?'修改管制事項':'新增管制事項';
 $('manualSave').textContent=row?'儲存':'新增';
 manualForm.elements.due.disabled=!!row;
 manualForm.elements.due.parentElement.hidden=!!row;
 if(row){
  manualForm.elements.task.value=row.task;
  manualForm.elements.owner.value=row.assigned_to==='待確認'?'':row.assigned_to;
  manualForm.elements.priority.value=row.priority;
 }
 $('manualError').textContent='';
 $('manualDialog').showModal();
 manualForm.elements.task.focus();
}
$('manualAdd').hidden=false;
$('manualAdd').onclick=()=>openManual(null);
$('manualCancel').onclick=()=>$('manualDialog').close();
manualForm.onsubmit=async event=>{
 event.preventDefault();
 const data=Object.fromEntries(new FormData(manualForm));
 $('manualSave').disabled=true;
 try{
  data.task=data.task.trim();
  if(!data.task)throw Error('請輸入事項內容');
  if(cloud.local){
   await cloud.get('/api/manual',{...data,key:manualKey,edit:!!manualRow});
  }else{
   const fields={task:data.task,assigned_to:data.owner.trim(),priority:data.priority,synced_at:new Date().toISOString()};
   const table='/rest/v1/mc_cloud_todos';
   if(manualRow){
    const changed=await cloud.request(table+'?todo_key=eq.'+manualKey+'&synced_at=eq.'+encodeURIComponent(manualRow.synced_at),{
     method:'PATCH',body:fields,prefer:'return=representation'});
    if(!changed.length)throw Error('其他裝置已更新此項目，請重新整理後再修改。');
   }else{
    const [day,clock]=data.due.split('T');
    await cloud.request(table,{method:'POST',body:{...fields,todo_key:manualKey,source_type:'Email',
     subject:'MessageControl Manual v1',analysis_date:day||null,analysis_time:clock||null,analysis_note:day?day+' '+clock:'未設定'}});
   }
   cloud.listCache=null;
  }
  if(!manualRow&&data.due&&Number(data.advance)){
   try{await setPrefs(manualKey,{advance:Number(data.advance)});}catch{flash('已新增，提前提醒設定失敗，請在詳情重試');}
  }
  $('manualDialog').close();
  document.querySelectorAll('.original[open]').forEach(item=>item.open=false);
  $('resetFilters').click();
  await load({reconcile:true});
  flash(manualRow?'事項已更新':'已新增管制事項');
  $('saveNotice').textContent='';
 }catch(error){$('manualError').textContent=error.message;}
 finally{$('manualSave').disabled=false;}
};

const pushButton=$('enablePush'),pushStatus=$('pushStatus');
const applicationServerKey='BFjLnQEBhM9y4kepkDXZfls8aj9LbRhirozs_eCwwW-EzXDRuBfAlTMolknLQi1clLorjVOnBTGByNPDB1-06SU';
if(!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)){
 pushButton.disabled=true;
 pushStatus.textContent='此瀏覽器未提供推播。iPhone 請先用 Safari 加入主畫面，再從主畫面開啟。';
}else{
 const ready=navigator.serviceWorker.register('./push-worker.js').then(()=>navigator.serviceWorker.ready);
 ready.then(reg=>reg.pushManager.getSubscription()).then(sub=>{
  if(sub&&localStorage.getItem('mc-push-owner')===cloud.scope())pushButton.textContent='停用此裝置推播';
 }).catch(()=>{pushStatus.textContent='推播服務尚未就緒，請重新整理。'});
 pushButton.onclick=async()=>{
  pushButton.disabled=true;
  try{
   const owner=cloud.scope();
   const disable=pushButton.textContent.startsWith('停用');
   if(!disable&&await Notification.requestPermission()!=='granted')throw Error('請在裝置設定中允許通知。');
   const reg=await ready;
   let sub=await reg.pushManager.getSubscription();
   if(sub&&(disable||localStorage.getItem('mc-push-owner')!==owner)){
    await sub.unsubscribe();
    sub=null;
   }
   if(disable){
    localStorage.removeItem('mc-push-owner');
    pushButton.textContent='啟用此裝置推播';
    pushStatus.textContent='已停用推播';
    return;
   }
   sub=sub||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sub.endpoint));
   const key=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   cloud.checkScope(owner);
   await cloud.request('/rest/v1/mc_cloud_todos?on_conflict=owner_id,todo_key',{
    method:'POST',prefer:'resolution=merge-duplicates,return=minimal',
    body:{owner_id:owner,todo_key:key,task:'推播裝置',subject:'MessageControl Push v1',source_type:'LINE',
     analysis_note:'已併入同人10分鐘圖文待辦或依名單排除',original_text:JSON.stringify(sub),synced_at:new Date().toISOString()}});
   localStorage.setItem('mc-push-owner',owner);
   pushButton.textContent='停用此裝置推播';
   pushStatus.textContent='推播已啟用，提示音依裝置通知設定播放。';
   await reg.showNotification('管制事項',{body:'此裝置已啟用到期提醒',silent:false});
  }catch(error){pushStatus.textContent=error.message;}
  finally{pushButton.disabled=false;}
 };
}
const prefIds=['search','source','priority','completion','sort','status','policyFilter'];

function restoreView(data){
 preferences=data.preferences||{};
 const scope='mc-view:'+(cloud.local?'local':cloud.scope());
 if(filterScope===scope)return;
 filterScope=scope;
 try{
  const saved=JSON.parse(localStorage.getItem(scope)||'{}');
  for(const id of prefIds){
   const control=$(id);
   if(saved[id]!==undefined&&(!control.options||Array.from(control.options).some(o=>o.value===saved[id])))control.value=saved[id];
  }
 }catch{}
}
function rememberView(){
 if(!filterScope)return;
 try{localStorage.setItem(filterScope,JSON.stringify(Object.fromEntries(prefIds.map(id=>[id,$(id).value]))));}catch{}
}
async function setPrefs(key,changes){
 const settings={...preferences[key],...changes};
 if(cloud.local)await cloud.get('/api/preferences',{key,settings});
 else{
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('prefs:'+key));
  const id=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  await cloud.request('/rest/v1/mc_cloud_todos?on_conflict=owner_id,todo_key',{
   method:'POST',prefer:'resolution=merge-duplicates,return=minimal',
   body:{owner_id:cloud.scope(),todo_key:id,task:JSON.stringify(settings),assigned_to:key,
    subject:'MessageControl Settings v1',source_type:'LINE',synced_at:new Date().toISOString(),
    analysis_note:'已併入同人10分鐘圖文待辦或依名單排除'}});
  cloud.listCache=null;
 }
 preferences[key]=settings;
}
function flash(text,undo){
 const bar=node('div',text,'quick-toast');
 bar.setAttribute('role','status');
 $('toasts').append(bar);
 if(undo){
  const button=node('button','復原');
  button.onclick=async()=>{
   bar.remove();
   try{await undo();await load({reconcile:true});}catch(e){flash(e.message);}
  };
  bar.append(button);
 }
 setTimeout(()=>bar.remove(),5000);
}
function taipeiStamp(at){
 return new Date(+at+8*3600000).toISOString().slice(0,19);
}
function taskOptions(x,task,title,source,note,calendar,cell,due,edit){
 const settings=preferences[x.todo_key]||{};
 const panel=node('details',null,'task-options');
 const toggle=node('summary','⋯');
 toggle.setAttribute('aria-label','事項詳情');
 panel.append(toggle);
 const content=node('div',null,'task-body');
 const pin=node('button',settings.pin?'取消置頂':'置頂');
 async function save(changes,message){
  try{
   await setPrefs(x.todo_key,changes);
   render();flash(message);
  }catch(e){flash(e.message);}
 }
 pin.onclick=()=>save({pin:!settings.pin},settings.pin?'已取消置頂':'已置頂');
 const snooze=node('select');
 snooze.setAttribute('aria-label','稍後提醒');
 snooze.add(new Option('稍後提醒',''));
 for(const m of [10,30,60])snooze.add(new Option(m+' 分鐘後',m));
 snooze.onchange=()=>{
  if(!snooze.value)return;
  const when=taipeiStamp(Date.now()+Number(snooze.value)*60000);
  const deadline=x.deadline.day?x.deadline.day+'T'+(x.deadline.clock?x.deadline.clock+':00':'23:59:59'):'';
  save({snooze:when,deadline},'提醒時間 '+when.replace('T',' '));
 };
 const advance=$('advance').cloneNode(true);
 advance.removeAttribute('id');advance.removeAttribute('name');
 advance.setAttribute('aria-label','提前提醒');
 advance.value=String(settings.advance||0);
 advance.onchange=()=>save({advance:Number(advance.value),snooze:null},'提醒已更新');
 content.append(note,pin,calendar);
 if(!x.completed){
  if(x.deadline.day)content.append(advance);
  content.append(snooze);
  if(settings.snooze>taipeiStamp(Date.now()))content.append(node('small','下次提醒 '+settings.snooze.replace('T',' ')));
 }
 const assignmentBox=node('section',null,'assignment');
 assignmentBox.append(node('strong','交辦情形'),...cell.childNodes);
 content.append(assignmentBox,source);
 panel.append(content);
 task.append(node('small',(settings.pin?'置頂 · ':'')+x.source_type,'source-label'),panel);
 title.onclick=()=>{panel.open=!panel.open;};
 panel.ontoggle=()=>title.setAttribute('aria-expanded',String(panel.open));
 const date=due.firstElementChild;
 date.tabIndex=0;date.setAttribute('role','button');
 date.onclick=()=>edit.click();
 date.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();edit.click();}};
}
function arrange(){
 const workspace=$('workspace');
 const alertSummary=$('reminders');
 const alertGroup=document.createElement('details');
 alertGroup.append(node('summary','提醒與更新狀態'));
 alertSummary.before(alertGroup);alertGroup.append(alertSummary);
 const observeAlerts=()=>{
  const statuses=[...document.querySelectorAll('#automationPanel .automation-badge')];
  const failed=statuses.filter(b=>/失敗|異常|待核對|待重試/.test(b.textContent)).length;
  alertGroup.querySelector('summary').textContent=failed?'更新異常 '+failed+' 項 · 查看詳情':'提醒與更新狀態';
  alertGroup.classList.toggle('has-errors',!!failed);
 };
 new MutationObserver(observeAlerts).observe($('automationPanel'),{subtree:true,childList:true});
 const toast=node('div');if(!$('toasts')){toast.id='toasts';document.body.append(toast);}
 const head=node('div',null,'quick-head');
 const home=node('a','‹ 首頁');home.href='./';
 const bell=node('button','🔔');bell.setAttribute('aria-label','通知設定');
 const manage=node('button','管理');
 const tools=$('toolsPanel');
 const push=node('section',null,'quick-push');push.hidden=true;
 push.append(node('strong','到期提醒'),node('p',cloud?.local?'控制台執行時，未完成事項到期會跳出視窗並播放提示音。':'請允許裝置通知，提示音依系統設定播放。'));
 if($('enablePush'))push.append($('enablePush'),$('pushStatus'));
 bell.onclick=()=>push.hidden=!push.hidden;
 const sync=node('span','連線中','sync-dot');
 const status=$('connectionStatus');
 const update=()=>{
  const good=status.dataset.status==='connected';
  sync.textContent=good?'同步正常':navigator.onLine?'同步中':'離線';
  sync.dataset.state=good?'ok':navigator.onLine?'wait':'offline';
  sync.title=status.textContent;
 };
 new MutationObserver(update).observe(status,{attributes:true,childList:true,subtree:true});
 window.addEventListener('offline',update);window.addEventListener('online',update);update();
 head.append(home,node('h1','管制事項'),sync,bell,manage,$('manualAdd'));
 workspace.prepend(head,push);
 const body=tools.querySelector('.tools-body');
 const management=workspace.querySelector('a[href*="management.html"]');
 if(management)body.prepend(management.parentElement);
 body.prepend(status,document.querySelector('.platform-nav'),$('localShortcut'));
 manage.onclick=()=>{tools.open=true;tools.scrollIntoView();};
 const gallery=$('imagesPanel');
 gallery.querySelector('summary').textContent='附件管理 · 圖片及辨識結果';
 workspace.append(gallery,tools);
 alertGroup.className='alert-info';
 $('updated').before(alertGroup);
 const mobileLabel=$('manualAdd');
 mobileLabel.textContent='＋ 新增';
 mobileLabel.setAttribute('aria-label','新增管制事項');
 const names=new Set();
 const owners=node('datalist');owners.id='personNames';manualForm.append(owners);
 manualForm.elements.owner.setAttribute('list',owners.id);
 mobileLabel.addEventListener('click',()=>{
  names.clear();
  for(const row of all)if(row.assigned_to&&!['—','待確認'].includes(row.assigned_to))names.add(row.assigned_to);
  owners.replaceChildren(...Array.from(names,name=>new Option(name,name)));
 });
 const toolbar=$('search').closest('.toolbar');
 const bar=node('div',null,'quick-search');
 const filter=node('button','篩選');
 filter.onclick=()=>{toolbar.hidden=!toolbar.hidden;filter.setAttribute('aria-expanded',String(!toolbar.hidden));};
 const tabs=node('div',null,'quick-tabs');
 for(const [text,view] of [['待辦','pending'],['今天','today'],['明天','tomorrow'],['7 日內','next7'],['已完成','done'],['全部','all']]){
  const b=node('button',text);
  b.dataset.view=view;b.onclick=()=>selectDashboard(view);tabs.append(b);
 }
 $('search').placeholder='搜尋事項、承辦人或來源';
 bar.append($('search'),filter,$('bulkMode'),$('refresh'));
 toolbar.before(bar,tabs);toolbar.hidden=true;
 $('bulkActions').prepend($('selectAll').closest('label'));
 const shortcuts=node('div',null,'date-presets');
 for(const [text,offset] of [['今天',0],['明天',1],['本週',7],['自訂',-1]]){
  const b=node('button',text);b.type='button';
  b.onclick=()=>{
   const input=manualForm.elements.due;
   if(offset===-1){input.focus();input.showPicker?.();return;}
   const today=new Date(taipeiStamp(Date.now()).slice(0,10)+'T00:00Z');
   today.setUTCDate(today.getUTCDate()+(offset===7?(7-today.getUTCDay())%7:offset));
   input.value=today.toISOString().slice(0,10)+'T'+(input.value.slice(11)||'17:00');
   input.dispatchEvent(new Event('input'));
  };
  shortcuts.append(b);
 }
 manualForm.elements.due.parentElement.append(shortcuts);
 if(location.hash==='#groupSettingsPanel'){tools.open=true;$('groupSettingsPanel').open=true;}
}
arrange();
if(cloud)$('loginButton').disabled=false;
