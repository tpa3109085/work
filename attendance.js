import {Cloud} from './api.js?v=20261210-attendance-online1';
import config from './config.js?v=20261210-attendance-online1';
import {ODIS_KEYS} from './odis-protocol.js?v=20261210-attendance-online1';
document.title = '差勤系統｜臺東縣政府';

const root = document.getElementById('attendanceRoot');
const status = document.getElementById('attendanceStatus');
const refreshButton = document.getElementById('attendanceRefresh');
let loading = false;
const local=['127.0.0.1','localhost'].includes(location.hostname);
const cloud=local?null:new Cloud(config);

const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};

async function api(url) {
  const response = await fetch(url, { cache: 'no-store' });
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('json')) {
    throw new Error('未連上新版本機差勤 API；請重新啟動 run_todo_web.py，再從本機入口重試。');
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('差勤 API 回應格式不正確；請重新啟動 run_todo_web.py 後再試。');
  }
  if (!response.ok) throw new Error(data.error || '差勤系統查詢失敗。');
  return data;
}

async function remoteAttendance(payload){
  if(!cloud.session())throw Error('請先登入工作平台，再讀取差勤案件。');
  const owner=cloud.scope();
  const rows=await cloud.request('/rest/v1/mc_cloud_state?todo_key=in.('+ODIS_KEYS.host+','+ODIS_KEYS.response+')&select=todo_key,assignment_status,assignment_updated_at');cloud.checkScope(owner);
  const host=rows.find(row=>row.todo_key===ODIS_KEYS.host);
  const age=Date.now()-Date.parse(host?.assignment_updated_at||'');
  if(!Number.isFinite(age)||age>180000||age< -60000)throw Error('本機差勤服務未連線，請確認本機後台已啟動。');
  const previous=rows.find(row=>row.todo_key===ODIS_KEYS.response);let active;try{active=JSON.parse(previous?.assignment_status||'null');}catch{}
  if(active?.status==='running'&&Date.now()-Date.parse(previous.assignment_updated_at)<180000)throw Error('本機正在處理另一項公文或差勤要求，請稍後再試。');
  const id=crypto.randomUUID().replaceAll('-','');
  await cloud.request('/rest/v1/rpc/mc_cloud_set_assignment',{method:'POST',body:{p_key:ODIS_KEYS.request,p_value:JSON.stringify({kind:'mc_odis_request_v1',id,command:'attendance_review',...payload})}});
  for(let attempt=0;attempt<50;attempt++){
    await new Promise(resolve=>setTimeout(resolve,3000));cloud.checkScope(owner);
    const state=await cloud.request('/rest/v1/mc_cloud_state?todo_key=eq.'+ODIS_KEYS.response+'&select=assignment_status&limit=1');cloud.checkScope(owner);
    let value;try{value=JSON.parse(state[0]?.assignment_status||'null');}catch{}
    if(value?.id!==id)continue;
    if(value.status==='failed')throw Error(value.error||'本機差勤讀取失敗。');
    if(value.status==='success'){
      const records=await cloud.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+ODIS_KEYS.attendance+'&select=original_text&limit=1');cloud.checkScope(owner);
      const snapshot=JSON.parse(records[0]?.original_text||'null');
      if(snapshot?.kind!=='mc_attendance_list_v1'||snapshot.data?.request_id!==id||!snapshot.data?.ok)throw Error('差勤資料尚未同步。');
      return snapshot.data;
    }
  }
  throw Error('等待本機差勤服務逾時，請稍後手動重試。');
}

function linkApproval(link) {
  const update = () => {
    const url = new URL('https://oa.taitung.gov.tw/ssoIndex.do');
    url.searchParams.set('apOu', 'webitr');
    url.searchParams.set('datetime1', String(Date.now()));
    link.href = url.href;
  };
  update();
  link.addEventListener('click', update);
}
const approvalLink = document.getElementById('approvalLink');
linkApproval(approvalLink);

function summary(item) {
  return [item.applicant,item.unit,item.type,[item.start,item.end].filter(Boolean).join(' 至 '),
    item.hours!=null?'時數 '+item.hours:'',item.submitted_at?'申請時間 '+item.submitted_at:''].filter(Boolean).join(' · ');
}
async function requestStep(payload){
  if(window.top!==window.self)throw Error('請直接開啟差勤頁面。');
  const result=local?await (await fetch('./api/attendance/review',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'
  })).json():await remoteAttendance(payload);
  if(!result.ok)throw Error(result.error||'讀取失敗，請重新整理。');
  return result;
}
function button(text,action){
  const b=el('button',text,'approve-button');b.type='button';b.onclick=action;return b;
}
let generation=0;
function render(data){
  const panel=el('section',undefined,'attendance-panel');
  panel.append(el('h2','待批核案件 · '+data.count,'attendance-summary'),
    el('p','查看人 '+data.owner+' ｜ '+new Date(data.fetched_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}),'attendance-updated'));
  const list=el('ul',undefined,'attendance-list'),boxes=[];
  const bar=el('div',undefined,'approval-actions');
  const review=button('核對並同意批核',async()=>{
    if(loading)return;
    const ids=boxes.filter(x=>x.checked).map(x=>x.value);
    if(!ids.length||ids.length>20)return;
    const current=generation;
    loading=true;refreshButton.disabled=true;review.disabled=true;
    status.textContent='正在核對案件，尚未送出…';
    let sent=false;
    try{
      const preview=await requestStep({step:'review',session:data.session,ids});
      if(current!==generation)return;
      if(!preview.ticket||preview.cases.length!==ids.length)throw Error('案件已變更，請重新整理。');
      status.textContent='';
      const dialog=el('dialog',undefined,'approve-dialog');
      const cancel=button('取消',()=>dialog.close());
      cancel.autofocus=true;
      const send=button('確認送出 '+ids.length+' 筆',()=>dialog.close('confirm'));
      send.classList.add('approve-final');
      const actions=el('div',undefined,'approval-actions');
      actions.append(cancel,send);
      dialog.append(el('h2','確認同意批核'),el('p','批核人 '+preview.owner+' · 共 '+ids.length+' 筆'));
      preview.cases.forEach((item,i)=>dialog.append(el('p',(i+1)+'．'+summary(item))));
      dialog.append(el('strong','確認後將正式送至縣府差勤系統。請於兩分鐘內確認。'),actions);
      document.body.append(dialog);
      const ok=await new Promise(resolve=>{
        const expiry=setTimeout(()=>dialog.close('expired'),120000);
        dialog.onclose=()=>{clearTimeout(expiry);resolve(dialog.returnValue==='confirm');dialog.remove();};
        dialog.showModal();
      });
      if(!ok||current!==generation){status.textContent='已取消或逾時，未送出。';return;}
      sent=true;root.replaceChildren();status.textContent='正在送出，請勿重複操作…';
      const response=await requestStep({step:'confirm',session:data.session,ticket:preview.ticket,confirmed:true});
      status.textContent='批核結果';
      root.replaceChildren(...response.results.map(x=>el('p',summary(x)+' ｜ '+x.result)),
        button('重新讀取待批核清單',()=>load(true)));
    }catch(error){
      status.textContent=error.message+(sent?' 請先核對原系統狀態，勿重複送出。':'');
    }finally{loading=false;refreshButton.disabled=false;update();}
  });
  function update(){
    const count=boxes.filter(x=>x.checked).length;
    review.textContent='核對並同意批核（'+count+'）';
    review.disabled=loading||!count||count>20;
    for(const box of boxes)box.disabled=!box.checked&&count>=20;
  }
  for(const item of data.cases){
    const li=el('li',undefined,'attendance-case'),label=el('label',undefined,'approve-row');
    if(item.eligible){
      const box=el('input');box.type='checkbox';box.value=item.key;box.onchange=update;
      label.append(box);boxes.push(box);
    }
    label.append(el('span',summary(item)));li.append(label);
    if(!item.eligible)li.append(el('p','此案須回原系統核對或辦理。','attendance-kind'));
    list.append(li);
  }
  if(boxes.length){
    bar.append(button(boxes.length>20?'選取前 20 筆':'全選',()=>{boxes.forEach((x,i)=>x.checked=i<20);update();}),
      button('取消全選',()=>{boxes.forEach(x=>x.checked=false);update();}),review);
    review.classList.add('approve-final');review.disabled=true;
    panel.append(el('p','每次最多 20 筆。勾選後可先核對，最後按「確認送出」才會批核。'));
  }
  panel.append(list,bar);
  if(!data.count)panel.append(el('p','目前沒有待批核案件。'));
  root.replaceChildren(panel);
}
async function load(refresh = false) {
  if (loading) return;
  loading = true;
  refreshButton.disabled = true;
  status.textContent = refresh ? '正在更新批核案件…' : '正在讀取批核案件…';
  root.replaceChildren();
  try {
    if(local){const check=await api('./api/attendance?check=1');if(check.service!=='attendance')throw Error('未連上本機差勤 API，請重新啟動本機網頁。');if(!check.ok)throw Error(check.error||'差勤系統環境設定不足。');}
    const data = await requestStep({step:'list'});
    if (!data.ok) throw new Error(data.error || '差勤系統查詢失敗。');
    render(data);
    status.textContent = '';
  } catch (error) {
    const message = el('p', error.message || '差勤系統查詢失敗。', 'attendance-error');
    message.setAttribute('role', 'alert');
    root.replaceChildren(message);
    status.textContent = '';
  } finally {
    refreshButton.disabled = false;
    loading = false;
  }
}

refreshButton.addEventListener('click', () => load(true));
window.addEventListener('storage',event=>{if(cloud&&event.key===cloud.storageKey){generation++;document.querySelector('.approve-dialog')?.close();root.replaceChildren(el('p','帳號已變更，請重新登入後再讀取。','attendance-empty'));status.textContent='';}});
const startButton = el('button', '讀取差勤', 'attendance-start');
startButton.type = 'button';
startButton.addEventListener('click', () => load(true));
root.append(el('p', '按「讀取差勤」後，才會使用已設定的查看人與憑證讀取待批核案件。', 'attendance-empty'), startButton);
status.textContent = '';
