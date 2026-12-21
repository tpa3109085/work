import {readingProgress} from './board-reading.js?v=20261213-reading1';
import {requestBoardConnection} from './board-control.js?v=20261215-lights1';
import {reviewDialog} from './board-review.js?v=20261215-lights1';
import {traditionalUi} from './locale.js?v=20261127-entry-repair3';
import {renderDutyCards} from './duty-cards.js?v=20261217-morning1';
import {renderIcare} from './icare.js?v=20261215-lights1';
import {Cloud} from './api.js?v=20261127-entry-repair3';
import config from './config.js?v=20261127-entry-repair3';
import {boardView} from './board-data.js?v=20261217-morning1';
const LOCAL_REFRESH_MS=15000;
const CLOUD_REFRESH_MS=60000;
const ICARE_REFRESH_MS=300000;
const CLOCK_REFRESH_MS=1000;
document.title='分隊即時看板';
document.body.className='duty-board-page';
document.body.innerHTML=`<main class="board-shell"><header class="board-header platform-header"><div><p class="board-eyebrow eyebrow">工作平臺・消防勤務</p><h1>分隊即時看板</h1><p class="sub">單位狀態與當日勤務為主體 · 車輛保養勾選 · 上班人員火搶裝備勾選 · 今日未填報</p></div><div class="platform-header-meta"><span id="boardClock" class="board-clock platform-clock"></span></div></header><nav class="board-nav platform-nav" aria-label="工作區切換"><a class="back-home" href="./">← 返回入口</a><a class="back-todos" href="./?view=todos">管制事項 ↗</a><a class="back-calendar" href="./?view=calendar">個人勤休月曆</a><a class="back-odis" href="./?view=odis">公文系統 ↗</a><button id="boardRefresh" type="button">立即讀取來源</button><a href="./?view=attendance">差勤系統</a><button id="boardFullscreen" type="button">全螢幕顯示</button></nav><section id="boardRoot" aria-label="勤務與保養卡片"></section><section id="icareRoot" aria-label="iCare 今日未填報"></section><aside class="board-settings"><span id="boardMessage" role="status"></span></aside><footer>自動顯示最新讀數 · 看板每 15 秒更新，來源每日 08:00、10:00、14:00 採集 · 臺北時間 · 登入後可確認主管查核</footer></main>`;
const root=document.getElementById('boardRoot'),icareRoot=document.getElementById('icareRoot'),message=document.getElementById('boardMessage');
document.querySelector('.board-header h1').textContent='分隊即時看板';
document.querySelector('.board-eyebrow').textContent='工作平臺・消防勤務';
function selectedUnit(data){const unit=data?.unit||'分隊';document.querySelector('.board-header h1').textContent=unit+'即時看板';document.title=unit+'即時看板';}
const local=['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).get('remote')!=='1';
let loading=false,acting=false,lastData=null,icareLoading=false,readRequest=null,readFailure=null;
function showReadingProgress(){const progress=readingProgress(lastData,readRequest);if(progress){message.textContent=progress.text;if(progress.failed)readFailure={stamp:lastData?.captured_at,text:progress.text};if(progress.done)readRequest=null;}if(readFailure){if(readFailure.stamp!==lastData?.captured_at)readFailure=null;else message.textContent=readFailure.text;}}
const cloud=new Cloud(config);
const auth=document.createElement('section');auth.className='board-login';auth.hidden=true;
auth.innerHTML='<h2>登入分隊看板</h2><p>使用管制事項的同一個帳號，查看本機同步的勤務與保養讀數。</p><form><label>電子信箱<input name="email" type="email" autocomplete="username" required></label><label>密碼<input name="password" type="password" autocomplete="current-password" required></label><button type="submit">登入看板</button><p class="board-login-error" role="alert"></p></form>';
document.querySelector('.board-nav').after(auth);
function clearPrivate(){document.querySelector('#reviewDialog')?.close();readRequest=null;readFailure=null;lastData=null;root.replaceChildren();icareRoot.replaceChildren();message.textContent='';if(cloud)cloud.resetCaches();}
function showLogin(){clearPrivate();auth.hidden=false;}
auth.querySelector('form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget,button=form.querySelector('button'),error=form.querySelector('[role=alert]');button.disabled=true;error.textContent='';try{await cloud.login(form.elements.email.value.trim(),form.elements.password.value);auth.hidden=true;await load();}catch(e){error.textContent=traditionalUi(e.message);}finally{form.elements.password.value='';button.disabled=false;}});
window.addEventListener('storage',event=>{if(cloud&&event.key===cloud.storageKey){clearPrivate();load();}});

function clock(){document.getElementById('boardClock').textContent=new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});}

function localReview(target,label){
 if(!cloud.session()){
  auth.hidden=false;
  auth.scrollIntoView({block:'center'});
  auth.querySelector('input').focus();
  auth.querySelector('[role=alert]').textContent='請先登入分隊即時看板，登入後再點選查核。';
  return;
 }
 reviewDialog(cloud,cloud.scope(),target,label,target.op==='vehicle'?load:()=>loadIcare(true));
}
async function loadIcare(refresh=false){
 if(icareLoading||document.hidden)return;icareLoading=true;
 try{
  if(!local)return;
  const response=await fetch('./api/icare'+(refresh?'?refresh=1':''),{cache:'no-store'});
  if(!response.ok)throw Error('iCare 服務暫時無法連線');
  const data=await response.json();
  const button=renderIcare(data,icareRoot,localReview);
  if(button)button.addEventListener('click',async()=>{button.disabled=true;button.textContent='讀取中…';await loadIcare(true);});
 }catch(error){
  const button=renderIcare({ok:false,error:error.message},icareRoot);
  if(button)button.addEventListener('click',()=>loadIcare(true));
 }finally{icareLoading=false;}
}

function freshness(){
 const raw=lastData?.daily_duty?.captured_at;
 const fmt=t=>new Date(t).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
 const slot=lastData?.schedule?.last;
 const warning=slot?.status==='failed'?'⚠ 最近採集失敗，顯示上次讀數 · ':'';
 document.querySelector('.board-shell footer').textContent+=' · '+warning+'勤務來源 '+(raw?fmt(raw):'時間待確認')+' · 網頁讀取 '+fmt(Date.now());
}
async function load(){
 if(loading||document.hidden)return;loading=true;
 try{
  if(!local){
   if(!cloud.session()){showLogin();return;}
   auth.hidden=true;
   const payload=await cloud.board();
   if(!payload){clearPrivate();message.textContent='尚未收到此帳號的看板資料。請保持本機電腦及雲端同步開啟。';return;}
   const view=boardView(payload);lastData=view.duty;selectedUnit(lastData);
   const owner=cloud.scope();
   const onReview=(target,label)=>reviewDialog(cloud,owner,target,label,load);
   renderDutyCards(lastData,root,{local:true,onReview});
   const button=renderIcare(view.icare,icareRoot,onReview);if(button)button.addEventListener('click',()=>load());
   const stamp=new Date(payload.synced_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
   if(!acting)message.textContent='雲端讀數 · 最後資料同步：'+stamp+' · 本機離線時保留最近一次讀數。';
   document.querySelector('.board-shell footer').textContent='雲端看板 · 每 60 秒檢查版本，資料變動才下載 · 來源每日 08:00、10:00、14:00 採集 · 臺北時間 · 主管確認後寫回原站';freshness();
   return;
  }
  const response=await fetch('./api/firemis',{cache:'no-store'});if(!response.ok)throw Error('資料服務暫時無法連線');
  lastData=await response.json();selectedUnit(lastData);renderDutyCards(lastData,root,{local:true,onReview:localReview});
  const manual=lastData.collection_mode==='manual_chrome'||lastData.collection_mode==='manual_browser'||lastData.collector?.phase==='manual_review';
  document.querySelector('.board-shell footer').textContent=manual?'Chrome 現場核對 · 看板每 15 秒更新顯示 · 台北時間 · 登入後可確認主管查核':'自動顯示最新讀數 · 看板每 15 秒更新，來源每日 08:00、10:00、14:00 採集 · 臺北時間 · 登入後可確認主管查核';
  freshness();if(!acting)message.textContent=traditionalUi(lastData.collector?.message||'尚未啟動採集器，請連接專用 Chrome 並登入消防系統。');
 }catch(error){if(!local){if(!cloud.session()){showLogin();return;}if(lastData)renderDutyCards(boardView({kind:'mc_duty_board_v1',duty:lastData}).duty,root,{local:true});message.textContent='雲端連線中斷，保留上次讀數並自動重試。';}else{renderDutyCards(lastData,root,{local:true,disconnected:true});message.textContent='連線中斷，將自動重試。';}}
 finally{loading=false;showReadingProgress();updateSourceButton();}
}

const sourceButton=document.getElementById('boardRefresh');
function needsConnection(){
 return ['needs_login','stopped','stalled'].includes(lastData?.collector?.status)||lastData?.collector?.phase==='login';
}
function updateSourceButton(){
 const reconnect=needsConnection();
 const busy=acting||(!reconnect&&!!readRequest&&Date.now()-readRequest.started<90000);
 sourceButton.disabled=busy;
 sourceButton.textContent=busy?'讀取中…':reconnect?'重新連線並讀取':'立即讀取來源';
 sourceButton.title=reconnect?'開啟本機 Chrome，登入後自動讀取':'沿用目前登入讀取消防系統';
}
async function action(connect){
 if(acting)return;acting=true;readFailure=null;readRequest={previous:lastData?.captured_at,started:Date.now()};
 updateSourceButton();
 message.textContent=connect?'正在連接消防系統，請完成登入…':'已提出讀取要求，等待本機處理…';
 try{if(!local){await requestBoardConnection(cloud,connect,text=>{message.textContent=text;});await load();showReadingProgress();return;}const response=await fetch('./api/firemis-refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({connect})});if(!response.ok)throw Error('啟動失敗');await load();showReadingProgress();}
 catch(error){readRequest=null;message.textContent=traditionalUi(error.message||'無法啟動讀取，請檢查本機服務。');readFailure={stamp:lastData?.captured_at,text:message.textContent};}finally{acting=false;updateSourceButton();}
}
sourceButton.addEventListener('click',()=>action(needsConnection()));

document.getElementById('boardFullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{message.textContent='此瀏覽器不支援全螢幕，可直接放大視窗。';}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){clock();load();loadIcare();}});
clock();load();loadIcare();setInterval(clock,CLOCK_REFRESH_MS);setInterval(load,local?LOCAL_REFRESH_MS:CLOUD_REFRESH_MS);if(local)setInterval(()=>loadIcare(),ICARE_REFRESH_MS);
