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

async function remoteAttendance(){
  if(!cloud.session())throw Error('請先登入工作平台，再讀取差勤案件。');
  const owner=cloud.scope();
  const rows=await cloud.request('/rest/v1/mc_cloud_state?todo_key=in.('+ODIS_KEYS.host+','+ODIS_KEYS.response+')&select=todo_key,assignment_status,assignment_updated_at');cloud.checkScope(owner);
  const host=rows.find(row=>row.todo_key===ODIS_KEYS.host);
  const age=Date.now()-Date.parse(host?.assignment_updated_at||'');
  if(!Number.isFinite(age)||age>180000||age< -60000)throw Error('本機差勤服務未連線，請確認本機後台已啟動。');
  const previous=rows.find(row=>row.todo_key===ODIS_KEYS.response);let active;try{active=JSON.parse(previous?.assignment_status||'null');}catch{}
  if(active?.status==='running'&&Date.now()-Date.parse(previous.assignment_updated_at)<180000)throw Error('本機正在處理另一項公文或差勤要求，請稍後再試。');
  const id=crypto.randomUUID().replaceAll('-','');
  await cloud.request('/rest/v1/rpc/mc_cloud_set_assignment',{method:'POST',body:{p_key:ODIS_KEYS.request,p_value:JSON.stringify({kind:'mc_odis_request_v1',id,command:'attendance'})}});
  for(let attempt=0;attempt<50;attempt++){
    await new Promise(resolve=>setTimeout(resolve,3000));cloud.checkScope(owner);
    const state=await cloud.request('/rest/v1/mc_cloud_state?todo_key=eq.'+ODIS_KEYS.response+'&select=assignment_status&limit=1');cloud.checkScope(owner);
    let value;try{value=JSON.parse(state[0]?.assignment_status||'null');}catch{}
    if(value?.id!==id)continue;
    if(value.status==='failed')throw Error(value.error||'本機差勤讀取失敗。');
    if(value.status==='success'){
      const records=await cloud.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+ODIS_KEYS.attendance+'&select=original_text&limit=1');cloud.checkScope(owner);
      const snapshot=JSON.parse(records[0]?.original_text||'null');
      if(snapshot?.kind!=='mc_attendance_list_v1'||!snapshot.data?.ok)throw Error('差勤資料尚未同步。');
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

function render(data) {
  const panel = el('section', undefined, 'attendance-panel');
  panel.setAttribute('aria-labelledby', 'attendanceSummary');
  const heading = el('h2', undefined, 'attendance-summary');
  heading.id = 'attendanceSummary';
  heading.append(el('span', '待批核案件'), el('strong', String(data.count || 0)));
  panel.append(heading);

  const updated = data.fetched_at
    ? new Date(data.fetched_at).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false })
    : '—';
  panel.append(el('p', `查看人：${data.owner || '—'} · 更新時間：${updated}${data.cached ? '（快取）' : ''}`, 'attendance-updated'));

  if (!data.cases?.length) {
    panel.append(el('p', '目前沒有待批核案件。', 'attendance-empty'));
  } else {
    const list = el('ul', undefined, 'attendance-list');
    for (const item of data.cases) {
      const card = el('li', undefined, 'attendance-case');
      const heading = el('div', undefined, 'attendance-case-heading');
      const details = el('div');
      details.append(
        el('h3', item.applicant || '未提供', 'attendance-applicant'),
        el('p', item.type || '差勤案件', 'attendance-kind')
      );
      if (item.unit) details.append(el('p', item.unit, 'attendance-unit'));
      if (item.submitted_at) details.append(el('p', `申請時間：${item.submitted_at}`, 'attendance-time'));
      heading.append(details, el('span', item.status || '待批核', 'attendance-badge'));
      const link = approvalLink.cloneNode(true);
      link.removeAttribute('id');
      link.setAttribute('aria-label', '同意批核，前往原系統核對' + (item.applicant || '') + '的案件（另開分頁）');
      linkApproval(link);
      const actions = el('div', undefined, 'approval-actions');
      actions.append(el('small', '到原系統選取這筆案件並確認送出'), link);
      card.append(heading, actions);
      list.append(card);
    }
    panel.append(list);
  }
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
    const data = local ? await api(`./api/attendance${refresh ? '?refresh=1' : ''}`) : await remoteAttendance();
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
window.addEventListener('storage',event=>{if(cloud&&event.key===cloud.storageKey){root.replaceChildren(el('p','帳號已變更，請重新登入後再讀取。','attendance-empty'));status.textContent='';}});
const startButton = el('button', '讀取差勤', 'attendance-start');
startButton.type = 'button';
startButton.addEventListener('click', () => load(true));
root.append(el('p', '按「讀取差勤」後，才會使用已設定的查看人與憑證讀取待批核案件。', 'attendance-empty'), startButton);
status.textContent = '';
