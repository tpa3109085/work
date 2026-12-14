import {ODIS_KEYS} from './odis-protocol.js?v=20261210-platform-navigation1';

export async function requestBoardConnection(cloud,connect=true,onProgress=()=>{},review=null){
 onProgress('正在確認本機連線…');
 const owner=cloud.scope();
 const rows=await cloud.request('/rest/v1/mc_cloud_state?todo_key=in.('+[ODIS_KEYS.host,ODIS_KEYS.request,ODIS_KEYS.response].join(',')+')&select=todo_key,assignment_status,assignment_updated_at');cloud.checkScope(owner);
 const read=key=>{const row=rows.find(row=>row.todo_key===key);try{return {...JSON.parse(row?.assignment_status||'null'),at:row?.assignment_updated_at};}catch{return {};}};
 const host=read(ODIS_KEYS.host),age=Date.now()-Date.parse(host.at);
 if(!Number.isFinite(age)||age>180000||age< -60000)throw Error('本機服務未連線，請先啟動本機電腦。');
 const pending=read(ODIS_KEYS.request),response=read(ODIS_KEYS.response);
 if(pending.id&&Date.now()-Date.parse(pending.at)<600000&&!(response.id===pending.id&&['success','failed'].includes(response.status)))throw Error('本機已有要求待處理，請稍後再試。');
 const id=crypto.randomUUID().replaceAll('-','');
 const payload={kind:'mc_odis_request_v1',id,command:connect?'firemis_connect':'firemis_refresh'};
 if(review){
  cloud.checkScope(review.owner);
  Object.assign(payload,await signReview(review,id));
  cloud.checkScope(owner);
 }
 await cloud.request('/rest/v1/rpc/mc_cloud_set_assignment',{method:'POST',body:{p_key:ODIS_KEYS.request,p_value:JSON.stringify(payload)}});
 cloud.checkScope(owner);
 onProgress('要求已送至雲端，等待本機處理…');
 for(let attempt=0;attempt<(review?75:30);attempt++){
  await new Promise(resolve=>setTimeout(resolve,3000));cloud.checkScope(owner);
  const states=await cloud.request('/rest/v1/mc_cloud_state?todo_key=eq.'+ODIS_KEYS.response+'&select=assignment_status&limit=1');cloud.checkScope(owner);
  let result;try{result=JSON.parse(states[0]?.assignment_status||'null');}catch{}
  if(result?.id!==id)continue;
  onProgress(result.message||(['starting','running','reading'].includes(result.status)?'本機正在讀取來源…':'等待本機完成要求…'));
  if(result.status==='failed')throw Error(result.error||'本機無法開啟消防系統。');
  if(result.status==='success')return;
 }
 if(review)throw Error('尚未確認寫入結果，請先核對原站，勿重複送出。');
 throw Error('尚未收到本機回報，請先檢查本機 Chrome，再決定是否重試。');
}

export async function signReview(review,id){
 const {key,...fields}=review;
 const body=JSON.stringify({...fields,id,issued:Math.floor(Date.now()/1000)});
 const encoder=new TextEncoder();
 const secret=await crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature=await crypto.subtle.sign('HMAC',secret,encoder.encode(body));
 const proof=Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,'0')).join('');
 return {command:'board_review',body,proof};
}
