import {traditionalUi} from './locale.js?v=20261208-code-review1';
export const AUTOMATION_KEY='603f861f4871965ee0ba166853dddbc00f27ab98b094089fcff0c9022c073cfa';
const AUTOMATION_VERSION=1;
const HEARTBEAT_MIN_SECONDS=0;
const HEARTBEAT_MAX_SECONDS=3600;
const HEARTBEAT_STALE_GRACE_MS=180000;
const HEARTBEAT_STALE_MIN_MS=300000;
const ITEM_REPORT_LIMIT=12;
const NOTE_MAX_LENGTH=200;
const GROUP_NAME_MAX_LENGTH=100;
const FAILURE_STATUSES=new Set(['failed','partial']);
export function automationIsOld(report,now=Date.now()){
 const cadence=Math.max(HEARTBEAT_MIN_SECONDS,Math.min(HEARTBEAT_MAX_SECONDS,Number(report?.heartbeat_seconds)||0));
 return now-new Date(report?.reported_at).getTime()>Math.max(HEARTBEAT_STALE_MIN_MS,(cadence*1000)+HEARTBEAT_STALE_GRACE_MS);
}
export function readAutomation(states){
 try{const row=states.find(x=>x.todo_key===AUTOMATION_KEY);const report=JSON.parse(row?.assignment_status||'null');if(report?.version!==AUTOMATION_VERSION||!Array.isArray(report.items))return null;
 for(const x of report.items){
  const counts=/已分析 (\d+)\/(\d+) 封；待分析 0 封；分析失敗 0 封；(\d+) 封/.exec(x.note||'');
  if(x.name?.startsWith('郵件')&&x.status==='partial'&&x.note?.startsWith('郵件已同步，分析未全部完成；')&&counts&&counts[1]===counts[2]&&Number(counts[1])>0){
   x.status=Number(counts[3])?'review':'success';x.note=x.note.replace('郵件已同步，分析未全部完成；','上次部分失敗，已補正。')
  }
 }
 return report;}catch{return null;}
}
export function renderAutomation(report,panel,{onRetryGroup}={}){
 if(!panel)return;
 const labels={success:'成功',failed:'失敗',partial:'部分完成',review:'待核對',running:'執行中',unknown:'尚無紀錄'};
 const make=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=traditionalUi(text);if(cls)e.className=cls;return e;};
 const summary=panel.querySelector('summary'),body=panel.querySelector('.automation-body');
 const candidate=panel.querySelector('#imagesPanel');
 const gallery=candidate?.id==='imagesPanel'?candidate:null;
 const expanded=new Set([...body.children].filter(row=>row.open&&row.dataset?.flow).map(row=>row.dataset.flow));
 body.replaceChildren();
 const items=Array.isArray(report?.items)?report.items.slice(0,ITEM_REPORT_LIMIT):[];
 const hasReport=items.length>0;
 if(gallery&&!items.some(item=>item.name==='LINE 圖片下載'))items.push({name:'LINE 圖片下載',status:'unknown',note:'尚未收到下載流程回報；仍可查看已同步的圖片。'});
 const lineRun=items.find(item=>item.name==='LINE 匯出與分析');
 const failures=items.filter(x=>FAILURE_STATUSES.has(x.status)).length;
 const reviews=items.filter(x=>x.status==='review').length;
 const lineLabels={success:'最近匯出與分析：成功',failed:'最近匯出與分析：失敗',partial:'最近匯出與分析：部分失敗',running:'匯出與分析執行中',review:'最近匯出與分析：待核對',unknown:'尚無匯出與分析回報'};
 const summaryText=!hasReport?'尚未收到回報':lineRun?(lineLabels[lineRun.status]||lineLabels.unknown):failures?`${failures} 項失敗需處理`:reviews?`${reviews} 項待核對`:'查看最近執行結果';
 const summaryClass=lineRun&&FAILURE_STATUSES.has(lineRun.status)?'automation-alert':!lineRun&&reviews?'automation-review':'automation-hint';
 summary.replaceChildren(make('span','自動化執行狀態'),make('span',summaryText,summaryClass));
 const format=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false}):'尚無時間紀錄';};
 if(!items.length){body.append(make('p','尚未收到本機回報。請確認電腦已開機且雲端同步正在執行。','muted'));return;}
 const old=automationIsOld(report);
 body.append(make('p',`最後回報：${format(report?.reported_at)}（台北時間）${old?' · 回報較舊，請確認本機連線':''}`,'automation-time'));
 for(const item of items){
  const state=labels[item.status]?item.status:'unknown';const download=item.name==='LINE 圖片下載';const row=download&&gallery?gallery:make(download?'details':'div','','automation-row');
  if(download){row.dataset.flow='line-image-download';row.open=expanded.has(row.dataset.flow);}
  const heading=download&&gallery?(row.querySelector('summary')||make('summary')):make(download?'summary':'div');
  heading.className='automation-heading';heading.replaceChildren(make('strong',String(item.name||'流程').slice(0,50)),make('span',labels[state],'automation-badge automation-'+state));
  if(download&&gallery)heading.append(make('span',gallery.dataset.imageCount===undefined?'點開載入':gallery.dataset.imageCount+' 張','automation-image-count'));
  const details=download?(row.querySelector('.automation-download-report')||make('div','','automation-download-report')):row;
  if(download){details.replaceChildren();row.prepend(heading);row.append(details);}else row.append(heading);
  details.append(make('div',`${format(item.at)} · ${String(item.schedule||'').slice(0,50)}`,'automation-time'));
  if(item.attempt_origin)details.append(make('div','最近執行來源：'+item.attempt_origin,'automation-time'));
  if(item.scheduled_at)details.append(make('div',`最近每日排程：${format(item.scheduled_at)} · ${labels[item.scheduled_status]||'待確認'}`,'automation-time'));
  if(item.last_success_at)details.append(make('div','最近成功：'+format(item.last_success_at),'automation-time'));
  if(item.last_failure_at){const label=item.last_failure_status==='partial'?'最近部分失敗':'最近失敗';const group=item.last_failure_group?' · '+item.last_failure_group:'';details.append(make('div',`${label}：${format(item.last_failure_at)}${group}`,'automation-time automation-failure-history'));if(item.last_failure_message)details.append(make('p',String(item.last_failure_message).slice(0,180),'automation-note automation-failure-history'));}
  for(const group of (Array.isArray(item.retry_groups)?item.retry_groups:[])){
   if(typeof group!=='string'||group.length>GROUP_NAME_MAX_LENGTH||!onRetryGroup)continue;
   const retry=make('button','重新執行群組流程 · '+group,'automation-retry');retry.type='button';
   retry.addEventListener('click',()=>onRetryGroup(group));details.append(retry);
  }
  if(item.note)details.append(make('p',String(item.note).slice(0,NOTE_MAX_LENGTH),'automation-note'));
  if(download&&gallery){const content=row.querySelector('.image-gallery');if(content)row.append(content);}
  body.append(row);
 }
 const guard=items.find(item=>item.name==='到期清理保護');
 if(guard)body.prepend(make('p',old?'上次回報為到期保護模式，請核對最新同步時間。':'到期保護已啟用 · 啟動時只預覽，保留人工紀錄。','automation-time'));
 body.append(make('p','各項時間為最近執行紀錄。休眠補採以實際讀取時間為準。','automation-time'));
}
