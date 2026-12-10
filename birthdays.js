import {Cloud} from './api.js?v=20261211-birthday-greetings2';
import config from './config.js?v=20261211-birthday-greetings2';
import {ODIS_KEYS} from './odis-protocol.js?v=20261211-birthday-greetings2';
const $=id=>document.getElementById(id),local=['localhost','127.0.0.1'].includes(location.hostname),cloud=local?null:new Cloud(config);
let state=null,contacts=[],samples=[],busy=false;
const el=(tag,value)=>{const node=document.createElement(tag);node.textContent=value;return node;};
function controls(value){busy=value;for(const button of document.querySelectorAll('button'))button.disabled=value;}
async function request(payload){
 if(local){const response=await fetch('./api/birthdays',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const value=await response.json();if(!response.ok||!value.ok)throw Error(value.error||'生日服務未完成要求');return value;}
 const owner=cloud.scope();
 const rows=await cloud.request('/rest/v1/mc_cloud_state?todo_key=in.('+[ODIS_KEYS.host,ODIS_KEYS.request,ODIS_KEYS.response].join(',')+')&select=todo_key,assignment_status,assignment_updated_at');cloud.checkScope(owner);
 const record=key=>{const row=rows.find(item=>item.todo_key===key);try{return {...JSON.parse(row?.assignment_status||'null'),at:row?.assignment_updated_at};}catch{return {};}};
 const host=record(ODIS_KEYS.host),age=Date.now()-Date.parse(host.at);
 if(!Number.isFinite(age)||age>180000||age< -60000)throw Error('本機生日服務未連線，請確認本機電腦與工作平台已開啟');
 const previous=record(ODIS_KEYS.request),response=record(ODIS_KEYS.response);
 if(previous.id&&Date.now()-Date.parse(previous.at)<600000&&!(response.id===previous.id&&['success','failed'].includes(response.status)))throw Error('本機有其他要求待處理，請稍後再試');
 const id=crypto.randomUUID().replaceAll('-','');
 await cloud.request('/rest/v1/rpc/mc_cloud_set_assignment',{method:'POST',body:{p_key:ODIS_KEYS.request,p_value:JSON.stringify({kind:'mc_odis_request_v1',id,command:'birthdays',payload})}});
 for(let attempt=0;attempt<40;attempt++){
  await new Promise(resolve=>setTimeout(resolve,3000));cloud.checkScope(owner);
  const values=await cloud.request('/rest/v1/mc_cloud_state?todo_key=eq.'+ODIS_KEYS.response+'&select=assignment_status&limit=1');cloud.checkScope(owner);
  let result;try{result=JSON.parse(values[0]?.assignment_status||'null');}catch{}
  if(result?.id!==id)continue;
  if(result.status==='failed')throw Error(result.error||'本機生日要求失敗');
  if(result.status==='success'&&result.result?.ok)return result.result;
  if(result.status==='success'&&/^[a-f0-9]{64}$/.test(result.result_key||'')){
   const records=await cloud.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+result.result_key+'&select=original_text&limit=1');cloud.checkScope(owner);
   let snapshot;try{snapshot=JSON.parse(records[0]?.original_text||'null');}catch{}
   if(snapshot?.kind!=='mc_birthday_result_v1'||snapshot.request_id!==id||!snapshot.data?.ok)throw Error('生日預覽已更新，請重新讀取');
   return snapshot.data;
  }
 }
 throw Error('等候本機逾時；請重新讀取確認設定，勿直接重複儲存');
}
function paint(){
 $('contacts').replaceChildren();$('count').textContent=`（${contacts.length} 人）`;
 contacts.forEach((person,index)=>{const row=document.createElement('tr');for(const value of [person.name,person.job_title||'—',person.birthday,person.group||'使用預設群組'])row.append(el('td',value));const cell=document.createElement('td'),remove=el('button','移除');remove.type='button';remove.disabled=busy;remove.addEventListener('click',()=>{contacts.splice(index,1);samples=[];paint();$('status').textContent='名單已變更，尚未儲存';});cell.append(remove);row.append(cell);$('contacts').append(row);});
 $('samples').replaceChildren();for(const sample of samples)$('samples').append(el('p',sample.text));
 if(!samples.length)$('samples').append(el('p',contacts.length?'名單已變更，請按「預覽每人祝福」產生包含姓名與職稱的個人化祝福。':'匯入名單後，可預覽每人的個人化生日祝福。'));
}
function apply(value){state=value;contacts=value.contacts||[];samples=value.samples||[];$('group').value=value.group||'';$('enabled').checked=value.enabled;$('leap').value=value.leap_day||'skip';paint();$('history').replaceChildren();const labels={sending:'傳送中／結果尚未確認',sent:'已送出',failed_or_uncertain:'失敗或結果不明，未自動重送'};for(const row of value.recent||[])$('history').append(el('p',`${row.day} · ${row.name} · ${row.group} · ${labels[row.status]||row.status}`));if(!value.recent?.length)$('history').append(el('p','尚無推播紀錄。'));}
async function work(fn){if(busy)return;controls(true);$('status').textContent='處理中…';try{await fn();}catch(error){$('status').textContent=error.message;}finally{controls(false);}}
$('reload').addEventListener('click',()=>work(async()=>{apply(await request({action:'get'}));$('status').textContent='已讀取生日設定';}));
$('previewMessages').addEventListener('click',()=>work(async()=>{if(!contacts.length)throw Error('請先匯入生日名單');const result=await request({action:'messages',contacts});samples=result.samples;paint();$('status').textContent=`已預覽 ${samples.length} 人的祝福，未傳送 LINE 訊息；未儲存的名單變更仍需按儲存設定`; }));
$('template').addEventListener('click',()=>{const blob=new Blob(['\uFEFF姓名,職稱,生日,LINE 群組\r\n範例親友,主任,12/25,\r\n'],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='生日名單範本.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
$('import').addEventListener('click',()=>work(async()=>{
 if(!state)throw Error('請先重新讀取設定；公開頁請先在工作平台登入');
 const file=$('file').files[0];if(!file)throw Error('請先選擇 Excel 或 CSV 檔案');if(file.size>1024*1024)throw Error('檔案不可超過 1 MB');
 const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('讀取檔案失敗'));reader.readAsDataURL(file);});
 const result=await request({action:'preview',filename:file.name,file:encoded});
 const merged=new Map(($('importMode').value==='replace'?[]:contacts).map(person=>[person.id,person]));for(const person of result.contacts)merged.set(person.id,person);if(merged.size>1000)throw Error('合併後超過 1000 人上限');contacts=[...merged.values()];samples=[];paint();$('status').textContent=`已預覽 ${result.contacts.length} 人，略過檔案內 ${result.duplicates} 筆重複資料；尚未儲存`;
}));
$('settings').addEventListener('submit',event=>{event.preventDefault();work(async()=>{if(!state)throw Error('請先重新讀取設定');const payload={action:'save',revision:state.revision,contacts,group:$('group').value,enabled:$('enabled').checked,leap_day:$('leap').value};apply(await request(payload));$('status').textContent=state.enabled?'已儲存並啟用：生日當天台北時間 08:30 自動傳送':'已儲存，生日推播目前停用';});});
window.addEventListener('storage',event=>{if(cloud&&event.key===cloud.storageKey){state=null;contacts=[];samples=[];paint();$('group').value='';$('enabled').checked=false;$('history').replaceChildren();$('status').textContent='帳號已變更，請重新讀取設定';}});
work(async()=>{apply(await request({action:'get'}));$('status').textContent='已讀取生日設定';});
