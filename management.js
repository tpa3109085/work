import {build,watchVersion} from './page-update.js?v=20261227-mobile1';
import {Cloud} from './api.js?v=20261221-4';
import config from './config.js?v=20261221-4';
import {AUTOMATION_KEY,readAutomation,automationIsOld} from './automation.js?v=20261221-p3';
const version='20261221.5',local=['localhost','127.0.0.1'].includes(location.hostname);
const cloud=local?null:new Cloud(config);
const $=id=>document.getElementById(id);
function el(tag,text='',cls=''){const e=document.createElement(tag);e.className=cls;e.textContent=text;return e}
function add(parent,tag,text,cls){const e=el(tag,text,cls);parent.append(e);return e}
function link(p,label,target){add(p,'a',label).href=target}
let runningActions=0;
function button(p,label,fn){const b=add(p,'button',label);b.type='button';b.onclick=async()=>{runningActions++;b.disabled=true;try{await fn()}catch(e){$('notice').textContent=e.message;alert(e.message)}finally{runningActions--;b.disabled=false}};return b}
function panel(parent,title){const p=add(parent,'section');add(p,'h2',title);return p}
const labels={running:'執行中',success:'正常',partial:'部分完成',failed:'失敗',review:'待核對',unknown:'無紀錄',waiting:'待執行',retry_wait:'等待重試'};
function badge(p,s){add(p,'span',labels[s]||s||'待確認','pill '+(s==='failed'?'bad':['partial','review','retry_wait'].includes(s)?'warn':['running','success'].includes(s)?'':'neutral'))}
const fmt=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false}):'時間待確認';
async function api(data,path='/api/management'){
 const r=await fetch(path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'});
 const v=await r.json();if(!r.ok||v.error)throw Error(v.error||'服務異常');return v
}
async function run(data){const v=await api(data);await load();if(!$('notice').textContent&&v.message){
 $('notice').textContent=v.message
 setTimeout(()=>{if($('notice').textContent===v.message)$('notice').textContent=''},3500)
}}
function schedule(p,r,c){
 const now=new Date(Date.now()+28800000),day=now.toISOString().slice(0,10);
 const fresh=day===new Date(Date.parse(r.reported_at)+28800000).toISOString().slice(0,10);
 for(const [slot,title] of [['08','差勤採集'],['10','差勤採集'],['line10','LINE 匯出'],['mail10','郵件分析'],['14','差勤採集'],['line18','LINE 匯出'],['mail18','郵件分析']]){
  const h=slot.slice(-2),item=fresh&&c.t?.find(x=>x[0]===slot);
  const row=add(p,'div','','row');add(row,'time',h+':00');
  const unit=add(row,'div','','grow');add(unit,'b',title);
  if(item?.[1])add(unit,'small','　紀錄 '+item[1]);
  badge(row,item?.[2]||(now.getUTCHours()<Number(h)?'waiting':'unknown'))
 }
 add(p,'small','臺北時間。舊版未留存的時段顯示無紀錄。')
}
function archive(p,r){
 if(!local){add(p,'p','明細、備份與封存須在本機確認。手機與雲端只顯示同步結果。');return}
 const rows=r.candidates,eligible=rows.filter(x=>!x.protected);
 add(p,'p','清單內到期 '+rows.length+' 筆 · 可封存 '+eligible.length+' 筆 · 受保護 '+(rows.length-eligible.length)+' 筆');
 add(p,'small','未完成、P1、鎖定或有指派與期限調整等紀錄的項目受保護。隱藏來源不列入清單。LINE 檔案僅預覽，未自動刪除。');
 const box=add(p,'details','','sp');add(box,'summary','查看明細與選擇封存項目');
 const list=add(box,'div','','scroll');list.id='list';
 const selected=new Set();
 for(const x of [...eligible,...rows.filter(x=>x.protected)]){
  const row=add(list,'label','','row'),cb=add(row,'input');cb.type='checkbox';cb.disabled=x.protected;
  cb.onchange=()=>{if(cb.checked)selected.add(x.key);else selected.delete(x.key);preview.disabled=!selected.size};
  add(row,'span',x.title,'grow');add(row,'small',x.source+' · '+x.expiry+(x.protected?' · 保護中':''))
 }
 const preview=button(box,'預覽選取項目',async()=>{
  const v=await api({op:'preview',keys:[...selected]});
  const phrase='確認封存'+v.rows.length+'筆';
  $('chosen').replaceChildren(...v.rows.map(x=>el('p',x.title)));
  $('phrase').textContent='請於兩分鐘內輸入「'+phrase+'」';
  $('answer').value='';$('approve').disabled=true;
  $('answer').oninput=()=>{$('approve').disabled=$('answer').value!==phrase};
  $('approve').onclick=async()=>{$('approve').disabled=true;$('review').close();try{await run({op:'confirm',token:v.token,phrase:$('answer').value})}catch(e){alert(e.message)}};
  $('review').showModal()
 });preview.disabled=true;
 for(const x of r.saved){const row=add(p,'div','','row');add(row,'span',x.title,'grow');if(x.review_after)add(row,'small',Date.now()<Date.parse(x.review_after)?'回收區保留至 '+fmt(x.review_after):'已滿 7 天，待人工核對');button(row,'還原到清單',()=>confirm('還原這筆待辦？')&&run({op:'undo',key:x.key}))}
}
let office,latest
function receive(r){latest=r;office?.update(r)}
$('officeToggle').onclick=async()=>{
 const btn=$('officeToggle'),host=$('office')
 btn.disabled=true
 try{
 if(!office)office=(await import('./office-live.js?v=mobile1')).mount(host,automationIsOld)
 host.hidden=!host.hidden
 btn.setAttribute('aria-expanded',String(!host.hidden))
 btn.textContent=host.hidden?'開啟動態辦公室':'收合動態辦公室'
 office.update(latest)
 }catch(e){btn.textContent='辦公室載入失敗，點此重試';console.error(e)}
 finally{btn.disabled=false}
}
function mailChecks(parent,counts,note){
 // Older control centres report coverage in the note until their next startup.
 if(!counts){
  const old=/已分析 (\d+)\/(\d+) 封；待分析 (\d+) 封；分析失敗 (\d+) 封；(\d+) 封/.exec(note||'')
  if(old){
   add(parent,'b','已分析 '+old[1]+' / '+old[2]+' 封 · 待核對 '+old[5]+' 封')
   if(+old[3])add(parent,'p',old[3]+' 封待分析','dim')
   if(+old[4])add(parent,'p','分析失敗 '+old[4]+' 封','dim')
  }
 }
 if(Array.isArray(counts)&&counts.length===9&&counts.every(Number.isSafeInteger)){
  const [total,analyzed,failed,...groups]=counts
  const pendingAnalysis=groups.pop()
  const pending=groups.reduce((a,b)=>a+b,0)
  const box=add(parent,'div','','sp')
  add(box,'b','已分析 '+analyzed+' / '+total+' 封 · 待核對 '+pending+' 封')
  if(pendingAnalysis)add(box,'p','內容已更新 · '+pendingAnalysis+' 封等候或正在重新分析','dim')
  if(failed)add(box,'p','分析失敗 '+failed+' 封','dim')
  const reasons=['文字辨識','表格與數字','姓名與小字','連結','附件讀取']
  const list=add(box,'div')
  list.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:8px 0'
  groups.forEach((count,i)=>{if(count)add(list,'span',reasons[i]+' '+count+' 封','pill warn')})
  if(!pending)return
 }
 if(!local){add(parent,'p','請至本機管理中心查看核對清單，逐封比對原信與附件。','dim');return}
 const box=add(parent,'details','','sp')
 const summary=add(box,'summary','查看郵件核對清單')
 const body=add(box,'div')
 box.ontoggle=async()=>{
  if(!box.open||box.dataset.busy)return
  box.dataset.busy='1'
  body.textContent='正在讀取…'
  try{
   const {items}=await api({op:'mail_checks'})
   body.replaceChildren()
   summary.textContent='郵件核對清單（'+items.length+' 封）'
   const filter=add(body,'select')
   filter.setAttribute('aria-label','核對原因')
   for(const kind of new Set(['全部',...items.map(x=>x.kind)])){
    add(filter,'option',kind+'（'+items.filter(x=>kind==='全部'||x.kind===kind).length+'）').value=kind
   }
   const list=add(body,'div')
   filter.onchange=()=>{
    list.replaceChildren()
    for(const x of items.filter(x=>filter.value==='全部'||filter.value===x.kind)){
     const entry=add(list,'p')
     entry.style.overflowWrap='anywhere'
     const a=add(entry,'a',x.subject||'無主旨')
     a.href='/email/'+x.id;a.target='_blank';a.rel='noopener'
     add(entry,'small',x.kind+' · '+x.reason,'dim').style.display='block'
    }
   }
   filter.onchange()
  }catch(e){body.textContent=e.message+'，請收合後重試'}
  finally{delete box.dataset.busy}
 }
}
function render(r){
 receive(r)
 const c=r.center||{},host=$('content');host.replaceChildren();
 $('stamp').textContent=(local?'本機':'雲端')+' · 最近回報 '+fmt(r.reported_at)+' · 前端 '+version+' / 後台 '+(c.v||'待同步');
 $('notice').textContent=automationIsOld(r)?'回報已過期，請確認本機連線。':version!==c.v?'前後台版本不同，請重新整理。':'';
 const grid=add(host,'div','','grid');
 for(const [label,value,detail] of [['需處理流程',r.items.filter(x=>['failed','partial','review'].includes(x.status)).length+' 項','詳見流程狀態'],['AI 推論',c.b?'使用中':'待命','等待 '+(c.q??'—')+' 件'],['本機記憶體',c.m==null?'未取得':c.m+'%','全機使用率'],['已封存',(c.a??'—')+' 筆','保留原始資料']]){
  const tile=add(grid,'div','','tile');add(tile,'small',label);add(tile,'strong',value);add(tile,'small',detail)
 }
 const pair=add(host,'div','','pair');schedule(panel(pair,'今日採集與分析'),r,c);
 const jobs=panel(pair,'流程狀態與異常處理');
 const normal=r.items.filter(x=>['success','idle','waiting'].includes(x.status)&&!x.retry_groups?.length)
 const folded=el('details','','sp')
 add(folded,'summary','正常與待執行流程（'+normal.length+'）')
 for(const x of r.items){
  const target=normal.includes(x)?folded:jobs
  const row=add(target,'div','','row'),info=add(row,'div','','grow');add(info,'b',x.name);add(info,'small','　'+fmt(x.at));if(x.name.startsWith('郵件')&&x.status==='review'){
   add(row,'span','同步完成','pill')
   add(row,'span','內容待核對','pill warn')
  }else if(x.name.startsWith('郵件')&&x.status==='partial'&&c.mr?.[8]&&!c.mr[2]){
   add(row,'span','重新分析待完成','pill warn')
  }else badge(row,x.status);
  const legacyMail=!c.mr&&x.name.startsWith('郵件')&&['partial','review'].includes(x.status)&&/已分析 \d+\/\d+ 封；待分析 \d+ 封；分析失敗 \d+ 封；[1-9]\d* 封原信/.test(x.note||'')
  if(x.note&&!legacyMail&&!(x.name.startsWith('郵件')&&['review','partial'].includes(x.status)&&c.mr?.length===9&&(c.mr[8]||x.status==='review')))add(target,'p',x.note,'dim');
  if(x.name.startsWith('郵件')&&(x.status==='review'||c.mr?.slice(3).some(Boolean)||/[1-9]\d* 封原信/.test(x.note||'')))mailChecks(target,c.mr,x.note)
  if(x.last_failure_message)add(target,'small','最近異常 · '+x.last_failure_message);
  if(x.retry_groups?.length)link(target,'開啟群組重試','./?view=todos#automationPanel');
  if(local&&x.name.startsWith('郵件')&&['partial','failed'].includes(x.status)&&!(x.status==='partial'&&c.mr?.[8]&&!c.mr[2]))button(target,'重試未完成郵件分析',()=>confirm('重新分析失敗及待分析郵件？')&&run({op:'mail'}))
 }
 if(normal.length)jobs.append(folded)
 link(jobs,'前往看板查看或重讀來源','./?view=duty');
 const policy=panel(host,'資料保存期限');
 if(c.v===version){
  for(const [days,text] of [[14,'暫存、截圖、OCR、匯出檔、已完成待辦、自動備份、公文快取'],[30,'LINE 圖片、郵件附件、系統日誌'],[60,'自訂一般文件'],[90,'郵件與 LINE 原文、AI 分析、差勤歷史、手動備份、清理紀錄、未完成待辦提醒']]){
   const row=add(policy,'div','','row');add(row,'b',days+' 天','pill');add(row,'span',text,'grow')
  }
  add(policy,'p','每日 02:00 起檢查，喚醒後補檢。到期只提示，確認封存後保留 7 天，期滿仍須人工核對。','dim');
  if(r.policy?.counts){
   const labels={temp:'暫存',screens:'截圖',ocr:'OCR',exports:'匯出檔',daily:'自動備份',odis:'公文快取',images:'LINE 圖片',attachments:'郵件附件',logs:'系統日誌',documents:'一般文件',mail:'郵件',line:'LINE 原文',analysis:'AI 分析',duty:'差勤歷史',manual:'手動備份',cleanup:'清理紀錄'};
   const list=add(policy,'details','','sp');add(list,'summary','到期數量預覽 · '+fmt(r.policy.at));
   add(list,'small','依資料日期或檔案修改時間統計，包含受保護資料，並非可刪除清單。');
   for(const [k,n] of Object.entries(r.policy.counts)){const row=add(list,'div','','bar');add(row,'span',labels[k]||k);add(row,'b',String(n))}
  }
 }else add(policy,'p','請等候後台回報新版設定。');
 archive(panel(host,'到期資料與封存'),r);
 const backup=panel(host,'備份與還原');
 add(backup,'p',c.d?'最近驗證備份 · '+c.d.replace(/(....)(..)(..)_(..)(..)(..)/,'$1/$2/$3 $4:$5:$6'):'尚無管理中心備份');
 if(local){
  add(backup,'small','後台運作時每日備份兩個資料庫與封存清單。還原至獨立資料夾供核對，不覆寫現用資料。');
  const bar=add(backup,'div','','row sp');button(bar,'立即備份',()=>run({op:'backup'}));
  if(r.copies.length){const select=add(bar,'select');select.setAttribute('aria-label','備份紀錄');for(const name of r.copies)add(select,'option',name).value=name;
  button(bar,'還原至獨立目錄',()=>run({op:'recover',name:select.value}))}
 }
}
async function load(){
 $('refresh').disabled=true;
 try{
  let r;
  if(local)r=await api();
  else{const owner=cloud.scope();const rows=await cloud.request('/rest/v1/mc_cloud_state?todo_key=eq.'+AUTOMATION_KEY+'&select=todo_key,assignment_status&limit=1');cloud.checkScope(owner);r=readAutomation(rows)}
  if(!r)throw Error('尚未收到本機回報');render(r)
 }catch(e){receive(null);$('content').replaceChildren();$('stamp').textContent='';$('notice').textContent=e.message+' ';if(!local)link($('notice'),'前往登入','./?view=todos')}
 finally{$('refresh').disabled=false}
}
$('cancel').onclick=()=>$('review').close();$('refresh').onclick=load;
window.addEventListener('storage',e=>{if(cloud&&e.key===cloud.storageKey){receive(null);$('content').replaceChildren();load()}});
window.addEventListener('pageshow',e=>{if(e.persisted)load()});
setInterval(()=>{if(!document.hidden&&!$('review').open&&!document.querySelector('details[open]')&&!$('refresh').disabled&&!document.activeElement.matches('select'))load()},60000);
load();
const officeKey='mc-office-after-update';
try{
 const saved=JSON.parse(sessionStorage.getItem(officeKey)||'null');
 sessionStorage.removeItem(officeKey);
 if(saved?.version===build&&saved.open){
  await $('officeToggle').onclick();
  office?.restore(saved);
 }
}catch{/* Storage may be unavailable in private browsing. */}
watchVersion('management',()=>!$('officeToggle').disabled&&!runningActions&&
 !document.querySelector('details[open],#content input:checked')&&
 !$('office').shadowRoot?.activeElement?.matches('select'),version=>{
 sessionStorage.setItem(officeKey,JSON.stringify({version,open:!$('office').hidden,...office?.preferences()}));
});
