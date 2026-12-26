import {REMOTE_KEYS} from './remote.js?v=20261208-code-review1';
import {validateConfig} from './core.js?v=20261208-code-review1';
import {HIDDEN_SOURCE_NOTE} from './originals.js?v=20261208-code-review1';
import {BOARD_KEY,BOARD_KIND} from './board-data.js?v=20261208-code-review1';
const IMAGE_SUBJECT='MessageControl 圖片來源 v1';
const TODO_FIELDS='todo_key,task,subject,source_type,assigned_to,priority,analysis_date,analysis_time,analysis_note,source_completed,synced_at';
const STATE_FIELDS='todo_key,completed,completed_updated_at,deadline_mode,manual_date,manual_time,deadline_updated_at,assignment_status,assignment_updated_at';
const ORIGINAL_CACHE_LIMIT=24;
const RECONCILE_INTERVAL_MS=600000;
const BULK_PAGE_SIZE=500;
const MISSING_PAGE_SIZE=100;
export class Cloud{
 constructor(config,storage=localStorage,fetcher=globalThis.fetch.bind(globalThis)){Object.assign(this,validateConfig(config));this.storage=storage;this.fetcher=fetcher;this.storageKey='messagecontrol-auth:'+this.url;this.refreshing=null;this.responseTimes=new WeakMap();}
 session(){try{return JSON.parse(this.storage.getItem(this.storageKey)||'null');}catch{return null;}}
 store(session){this.storage.setItem(this.storageKey,JSON.stringify({...session,expires_at:Date.now()+session.expires_in*1000}));}
 clear(){this.storage.removeItem(this.storageKey);this.resetCaches();}
 resetCaches(){this.cacheOwner=null;this.originals=new Map();this.imageRows=new Map();this.versions=new Map();this.dataPromise=null;this.imagePromise=null;this.listCache=null;this.registryCache=null;this.boardCache=null;}
 scope(){const s=this.session();if(!s)throw Error('請先登入');const owner=s.user?.id||s.user?.email||'session';if(this.cacheOwner!==owner){this.resetCaches();this.cacheOwner=owner;}return owner;}
 checkScope(owner){if(this.scope()!==owner)throw Error('帳號已切換，請重新讀取資料');}
 async request(path,{method='GET',body,auth=true,retried=false,prefer}={}){
  let session=this.session();
  const owner=auth?(session?.user?.id||session?.user?.email):null;
  if(auth&&session&&session.expires_at<Date.now()+30000){await this.refresh();session=this.session();}
  if(auth&&!session)throw Error('請先登入');
  if(owner&&owner!==(session?.user?.id||session?.user?.email))throw Error('帳號已切換，請重新讀取資料');
  const response=await this.fetcher(this.url+path,{method,headers:{...(prefer?{Prefer:prefer}:{}),apikey:this.key,...(auth?{Authorization:'Bearer '+session.access_token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const text=await response.text();let result;try{result=text?JSON.parse(text):null;}catch{throw Error('資料服務回覆格式不正確');}
  if(owner&&owner!==(this.session()?.user?.id||this.session()?.user?.email))throw Error('帳號已切換，請重新讀取資料');
  if(!response.ok){if(response.status===401&&auth&&!retried){await this.refresh();return this.request(path,{method,body,auth,retried:true,prefer});}if(response.status===401&&auth)this.clear();const error=Error(response.status===401?'登入已失效，請重新登入':result?.msg||result?.message||result?.error_description||'資料服務暫時無法使用');error.status=response.status;throw error;}
  const serverDate=Date.parse(response.headers?.get?.('date'));if(result&&typeof result==='object'&&Number.isFinite(serverDate))this.responseTimes.set(result,serverDate);
  return result;
 }
 async login(email,password){this.resetCaches();const session=await this.request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password},auth:false});this.store(session);return session;}
 async refresh(){
  if(this.refreshing)return this.refreshing;
  const session=this.session();if(!session)throw Error('請先登入');
  const perform=async()=>{
   const current=this.session();
   if(current?.access_token!==session.access_token&&current?.expires_at>Date.now()+30000)return;
   try{const next=await this.request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:current?.refresh_token||session.refresh_token},auth:false});const latest=this.session();if(!latest||(current?.user?.id&&latest.user?.id!==current.user.id))return;this.store(next);}
   catch(error){if([400,401].includes(error.status)&&this.session()?.refresh_token===current?.refresh_token)this.clear();throw error;}
  };
  this.refreshing=(globalThis.navigator?.locks?globalThis.navigator.locks.request('mc-auth-refresh:'+this.url,perform):perform()).finally(()=>{this.refreshing=null;});return this.refreshing;
 }
 async control(){
  const owner=this.scope();
  const [states,manifest]=await Promise.all([this.request('/rest/v1/mc_cloud_state?todo_key=in.('+Object.values(REMOTE_KEYS).join(',')+')&select=todo_key,assignment_status,assignment_updated_at'),this.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+REMOTE_KEYS.registry+'&select=todo_key,synced_at&limit=1')]);
  this.checkScope(owner);const version=manifest[0]?.synced_at||null;
  if(!this.registryCache||this.registryCache.version!==version){
   let registry={groups:[],removed:[]};
   if(manifest.length){const rows=await this.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+REMOTE_KEYS.registry+'&select=original_text&limit=1');this.checkScope(owner);try{const value=JSON.parse(rows[0]?.original_text||'null');if(value?.kind==='mc_remote_line_v1')registry=value;}catch{}}
   this.registryCache={version,registry};
  }
  return {states,registry:this.registryCache.registry};
 }

 async logout(){
  if(globalThis.navigator?.serviceWorker && this.storage.getItem('mc-push-owner')){
   const registration=await navigator.serviceWorker.getRegistration();
   const subscription=await registration?.pushManager?.getSubscription();
   if(subscription)await subscription.unsubscribe();
   this.storage.removeItem('mc-push-owner');
  }
  try{await this.request('/auth/v1/logout',{method:'POST'});}finally{this.clear();}}
 async data({reconcile=false}={}){
  const owner=this.scope();if(this.dataPromise){const value=await this.dataPromise;if(!reconcile)return value;this.checkScope(owner);}
  const work=this.readData(owner,reconcile);this.dataPromise=work;try{return await work;}finally{if(this.dataPromise===work)this.dataPromise=null;}
 }
 async readData(owner,reconcile=false){
  const previous=this.listCache?.owner===owner?this.listCache:null;
  const todos=new Map(previous?.todos||[]),states=new Map(previous?.states||[]);
  const excluded=[...Object.values(REMOTE_KEYS),BOARD_KEY].join(',');
  const todoBase='/rest/v1/mc_cloud_todos?subject=neq.MessageControl%20ODIS%20v1&subject=neq.'+encodeURIComponent(IMAGE_SUBJECT)+'&todo_key=not.in.('+excluded+')';
  const stateBase='/rest/v1/mc_cloud_state?todo_key=not.in.('+excluded+')';
  const responseTimes=[];
  const readAll=async query=>{const rows=[];for(let offset=0;;offset+=BULK_PAGE_SIZE){const batch=await this.request(query+'&order=todo_key&limit='+BULK_PAGE_SIZE+'&offset='+offset);const at=this.responseTimes.get(batch);if(Number.isFinite(at))responseTimes.push(at);rows.push(...batch);if(batch.length<BULK_PAGE_SIZE)return rows;}};
  // Prefer server response time with a two-second overlap. If Date is not
  // exposed by CORS, use strict returned-row timestamps to avoid reloading a
  // complete bulk import whose rows all have the same update time.
  const since=value=>encodeURIComponent(value);
  const operator=previous?.cursorMode==='server'?'gte.':'gt.';
  const todoQuery=todoBase+'&select='+TODO_FIELDS+(previous?.todoCursor?'&synced_at='+operator+since(previous.todoCursor):'');
  const stateQuery=stateBase+'&select='+STATE_FIELDS+(previous?.stateCursor?'&or=('+['completed_updated_at','deadline_updated_at','assignment_updated_at'].map(f=>f+'.'+operator+since(previous.stateCursor)).join(',')+')':'');
  const [todoChanges,stateChanges]=await Promise.all([readAll(todoQuery),readAll(stateQuery)]);
  for(const row of todoChanges)todos.set(row.todo_key,row);
  for(const row of stateChanges)states.set(row.todo_key,row);
  let reconciledAt=previous?.reconciledAt||Date.now();
  // Key-only reconciliation detects deletions without downloading text again.
  if(previous&&(reconcile||Date.now()-reconciledAt>=RECONCILE_INTERVAL_MS)){
   const [todoKeys,stateKeys]=await Promise.all([readAll(todoBase+'&select=todo_key'),readAll(stateBase+'&select=todo_key')]);
   for(const [map,keys] of [[todos,todoKeys],[states,stateKeys]]){const keep=new Set(keys.map(r=>r.todo_key));for(const key of map.keys())if(!keep.has(key))map.delete(key);}
   // Fetch keys newly discovered without timestamps as well.
   const missingTodos=todoKeys.filter(r=>!todos.has(r.todo_key)),missingStates=stateKeys.filter(r=>!states.has(r.todo_key));
   const fetchMissing=async(base,columns,keys,map)=>{for(let n=0;n<keys.length;n+=MISSING_PAGE_SIZE){const rows=await readAll(base+'&select='+columns+'&todo_key=in.('+keys.slice(n,n+MISSING_PAGE_SIZE).map(r=>r.todo_key).join(',')+')');for(const row of rows)map.set(row.todo_key,row);}};
   await Promise.all([fetchMissing(todoBase,TODO_FIELDS,missingTodos,todos),fetchMissing(stateBase,STATE_FIELDS,missingStates,states)]);reconciledAt=Date.now();
  }
  const newest=(rows,fields,old)=>{let best=old;for(const row of rows)for(const f of fields)if(Number.isFinite(Date.parse(row[f]))&&(!best||Date.parse(row[f])>Date.parse(best)))best=row[f];return best;};
  this.checkScope(owner);
  // Commit only after every page succeeds: failed requests never advance cursors.
  const boundary=responseTimes.length?new Date(Math.min(...responseTimes)-2000).toISOString():null;
  this.listCache={owner,todos,states,reconciledAt,cursorMode:boundary?'server':'record',todoCursor:boundary||newest(todoChanges,['synced_at'],previous?.todoCursor),stateCursor:boundary||newest(stateChanges,['completed_updated_at','deadline_updated_at','assignment_updated_at'],previous?.stateCursor)};
  const preferences={};
  for(const row of todos.values()){
   if(row.subject==='MessageControl Settings v1')preferences[row.assigned_to]=JSON.parse(row.task);
  }
  const rows=[...todos.values()].filter(r=>r.analysis_note!==HIDDEN_SOURCE_NOTE).map(row=>
   row.subject==='MessageControl Manual v1'
    ? {...row,source_type:'手動',subject:'自行新增',original_text:row.task}
    : row);
  this.versions=new Map(rows.map(r=>[r.todo_key,r.synced_at]));
  const key='7064a36c54e35977e4e086cc3cd6ffca2339fc5fc585daea2a4a9ae0d7d34ea1',index=todos.get(key);
  if(!index)return {preferences,todos:rows,states:[...states.values()]};
  this.versions.set(key,index.synced_at);
  const policy=JSON.parse(await this.original(key));this.checkScope(owner);
  if(policy.kind!=='mc_policy_v1'||!policy.items)throw Error('工作分類索引格式錯誤');
  const current=[],history=[];
  for(const row of rows){
    const info=policy.items[row.todo_key];
    if(row.source_type==='手動')current.push(row);else if(info)current.push({...row,...info});else history.push(row);
  }
  return {preferences,todos:current,history,notices:policy.notices||[],states:[...states.values()]};
 }

 async board(){
  const owner=this.scope();
  const manifest=await this.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+BOARD_KEY+'&select=todo_key,synced_at&limit=1');this.checkScope(owner);
  if(!manifest.length){this.boardCache=null;return null;}
  const version=manifest[0].synced_at;
  if(this.boardCache?.version===version)return this.boardCache.value;
  const rows=await this.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+BOARD_KEY+'&select=original_text,synced_at&limit=1');this.checkScope(owner);
  if(!rows.length){this.boardCache=null;return null;}
  let value;try{value=JSON.parse(rows[0].original_text);}catch{throw Error('看板資料格式不正確');}
  if(value?.kind!==BOARD_KIND)throw Error('看板資料格式不正確');
  value={...value,synced_at:rows[0].synced_at};this.boardCache={version:rows[0].synced_at,value};return value;
 }
 async original(key){
  const owner=this.scope(),version=this.versions.get(key),cached=this.originals.get(key);
  if(cached&&cached.version===version)return cached.value;
  const rows=await this.request('/rest/v1/mc_cloud_todos?todo_key=eq.'+encodeURIComponent(key)+'&select=original_text,synced_at&limit=1');this.checkScope(owner);
  if(!rows.length)throw Error('找不到原文或目前帳號無權讀取');
  this.versions.set(key,rows[0].synced_at);this.originals.set(key,{version:rows[0].synced_at,value:rows[0].original_text||''});
  if(this.originals.size>ORIGINAL_CACHE_LIMIT)this.originals.delete(this.originals.keys().next().value);
  return rows[0].original_text||'';
 }
 async images(){
  const owner=this.scope();if(this.imagePromise)return this.imagePromise;
  const work=this.readImages(owner);this.imagePromise=work;try{return await work;}finally{if(this.imagePromise===work)this.imagePromise=null;}
 }
 async readImages(owner){
  const manifest=await this.request('/rest/v1/mc_cloud_todos?subject=eq.'+encodeURIComponent(IMAGE_SUBJECT)+'&select=todo_key,synced_at&order=synced_at.desc,todo_key&limit=100');this.checkScope(owner);
  const changed=manifest.filter(r=>!this.imageRows.has(r.todo_key)||this.imageRows.get(r.todo_key).synced_at!==r.synced_at);
  const updates=changed.length?await this.request('/rest/v1/mc_cloud_todos?subject=eq.'+encodeURIComponent(IMAGE_SUBJECT)+'&todo_key=in.('+changed.map(r=>r.todo_key).join(',')+')&select=todo_key,task,subject,original_text,synced_at'):[];
  this.checkScope(owner);for(const row of updates)this.imageRows.set(row.todo_key,row);
  const keep=new Set(manifest.map(r=>r.todo_key));for(const key of this.imageRows.keys())if(!keep.has(key))this.imageRows.delete(key);
  return manifest.map(r=>this.imageRows.get(r.todo_key)).filter(Boolean);
 }
 async complete(key,completed){return this.request('/rest/v1/rpc/mc_cloud_set_completed',{method:'POST',body:{p_key:key,p_completed:completed}});}
 async setDeadline(key,mode,day=null,clock=null){return this.request('/rest/v1/rpc/mc_cloud_set_deadline',{method:'POST',body:{p_key:key,p_mode:mode,p_date:day,p_time:clock}});}
 async setAssignment(key,value){return this.request('/rest/v1/rpc/mc_cloud_set_assignment',{method:'POST',body:{p_key:key,p_value:value}});}
}
