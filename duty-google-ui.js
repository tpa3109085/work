import config from './config.js?v=20261202-duty-google1';
import {DutyGoogleCalendar,dutyGoogleEvents,validGoogleClientId,GOOGLE_DUTY_SCOPES} from './duty-google.js?v=20261202-duty-google1';

const CLIENT_KEY='messagecontrol-google-duty-client-v1';
const CALENDAR_KEY='messagecontrol-google-duty-calendar-v1';
let identityScript=null;

function element(tag,text,className) {
  const node=document.createElement(tag);
  if (text!==undefined) node.textContent=text;
  if (className) node.className=className;
  return node;
}

function saved(key) {try{return localStorage.getItem(key)||'';}catch{return '';}}
function remember(key,value) {try{localStorage.setItem(key,value);}catch{}}

function loadIdentity() {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve();
  if (identityScript) return identityScript;
  identityScript=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const timer=setTimeout(fail,15000);
    function fail(){clearTimeout(timer);script.remove();identityScript=null;reject(Error('Google 登入服務暫時無法載入，請檢查網路後重試。'));}
    script.src='https://accounts.google.com/gsi/client';script.async=true;
    script.onload=()=>{clearTimeout(timer);if(globalThis.google?.accounts?.oauth2)resolve();else fail();};
    script.onerror=fail;document.head.append(script);
  });
  return identityScript;
}

export function installDutyGoogle(getSnapshot) {
  const service=new DutyGoogleCalendar();
  const launch=element('button','登記本月到 Google 日曆','primary');
  launch.type='button';launch.id='dutyGoogleOpen';
  document.querySelector('.calendar .bar').append(launch);
  const dialog=element('dialog',undefined,'duty-google-dialog');dialog.id='dutyGoogleDialog';
  dialog.setAttribute('aria-labelledby','dutyGoogleTitle');
  const title=element('h2','登記本月勤休');title.id='dutyGoogleTitle';
  const summary=element('p',undefined,'duty-google-summary');summary.id='dutyGoogleSummary';
  const note=element('p','每一天建立一筆全天行程，帶入勤休類型、計入工時與備註。','muted');
  const status=element('p');status.id='dutyGoogleStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const connect=element('button','登入 Google 並選擇日曆','primary');connect.type='button';connect.id='dutyGoogleConnect';
  const label=element('label','要登記到哪個日曆');
  const select=element('select');select.id='dutyGoogleCalendar';label.append(select);
  const count=element('p',undefined,'muted');count.id='dutyGoogleCount';
  const register=element('button','登記本月勤休','primary');register.type='button';register.id='dutyGoogleRegister';
  const close=element('button','關閉');close.type='button';
  const actions=element('div',undefined,'actions');actions.append(register,close);
  const setup=element('details',undefined,'duty-google-setup');
  setup.append(element('summary','首次連線設定'));
  const clientLabel=element('label','Google OAuth 用戶端 ID');
  const client=element('input');client.type='text';client.autocomplete='off';client.placeholder='…apps.googleusercontent.com';client.id='dutyGoogleClient';
  client.value=config.googleCalendarClientId||saved(CLIENT_KEY);clientLabel.append(client);
  const saveClient=element('button','套用連線設定');saveClient.type='button';
  setup.append(element('p','由工作平台管理者完成 Google Calendar API 與 OAuth 網頁用戶端設定後，填入用戶端 ID。'),clientLabel,saveClient);
  dialog.append(title,summary,note,connect,label,count,status,actions,setup);document.body.append(dialog);
  let busy=false,ready=false,calendars=[];

  function resetCalendars() {
    calendars=[];select.replaceChildren(new Option('請先登入 Google',''));select.disabled=true;
  }

  function controls() {
    connect.disabled=busy||!ready;close.disabled=busy;client.disabled=busy;saveClient.disabled=busy;
    select.disabled=busy||!calendars.length;register.disabled=busy||!service.connected()||!select.value;
  }

  function updateSummary() {
    const snapshot=getSnapshot();
    summary.textContent=snapshot.personName+' · '+snapshot.month.replace('-',' 年 ')+' 月';
    count.textContent='本月 '+snapshot.days.length+' 筆，包含上班、輪休及個別日期調整。';
  }

  async function prepare() {
    ready=false;controls();
    if(!validGoogleClientId(client.value)){
      status.textContent='管理者尚未完成 Google 日曆連線設定。';setup.open=true;return;
    }
    status.textContent='正在準備 Google 登入…';
    try{await loadIdentity();ready=true;status.textContent=service.connected()?'請選擇要登記的日曆。':'請登入 Google，選擇要登記的日曆。';}
    catch(error){status.textContent=error.message;}
    controls();
  }

  launch.addEventListener('click',()=>{
    if(busy)return;updateSummary();dialog.showModal();prepare();
  });
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  select.addEventListener('change',()=>{remember(CALENDAR_KEY,select.value);controls();});
  saveClient.addEventListener('click',()=>{
    if(!validGoogleClientId(client.value)){status.textContent='請填入有效的 Google OAuth 用戶端 ID。';return;}
    client.value=client.value.trim();remember(CLIENT_KEY,client.value);service.disconnect();resetCalendars();setup.open=false;prepare();
  });

  connect.addEventListener('click',()=>{
    if(busy||!ready)return;busy=true;controls();service.disconnect();resetCalendars();status.textContent='請在 Google 登入視窗完成授權。';
    function failed(message){busy=false;status.textContent=message;controls();}
    try {
      const tokenClient=google.accounts.oauth2.initTokenClient({
        client_id:client.value.trim(),scope:GOOGLE_DUTY_SCOPES.join(' '),
        callback:async response=>{
          if(response.error){failed('Google 授權未完成，請重新登入。');return;}
          if(!google.accounts.oauth2.hasGrantedAllScopes(response,...GOOGLE_DUTY_SCOPES)){
            failed('請允許讀取日曆清單及登記行程，才能選擇日曆並登記勤休。');return;
          }
          try {
            service.setToken(response);calendars=await service.calendars();select.replaceChildren(new Option('請選擇要登記的日曆',''));
            for(const calendar of calendars)select.append(new Option((calendar.summaryOverride||calendar.summary||calendar.id)+(calendar.primary?'（主要日曆）':''),calendar.id));
            const previous=saved(CALENDAR_KEY);if(calendars.some(calendar=>calendar.id===previous))select.value=previous;
            connect.textContent='切換 Google 帳號／重新連線';
            status.textContent=calendars.length?'已連線，請確認日曆後登記本月勤休。':'這個帳號目前沒有可寫入的日曆。';
          } catch(error){service.disconnect();resetCalendars();status.textContent=error.message;}
          finally{busy=false;controls();}
        },
        error_callback:error=>failed(error.type==='popup_closed'?'已取消 Google 登入。':'Google 登入視窗無法開啟，請允許彈出視窗後重試。')
      });
      tokenClient.requestAccessToken({prompt:'select_account'});
    } catch(error){failed('Google 登入無法開始，請重新開啟本頁後再試。');}
  });

  register.addEventListener('click',async()=>{
    if(busy||!select.value)return;
    const calendar=calendars.find(calendar=>calendar.id===select.value);
    if(!calendar){status.textContent='請重新選擇要登記的日曆。';return;}
    const snapshot=structuredClone(getSnapshot());busy=true;controls();
    status.textContent='正在登記 '+snapshot.personName+' 的本月勤休…';
    try{
      const events=await dutyGoogleEvents(snapshot);
      const result=await service.register(calendar.id,events,progress=>{
        status.textContent='正在登記 '+(progress.created+progress.updated+progress.unchanged)+'／'+progress.total+' 筆…';
      });
      status.textContent='已完成 '+result.total+' 筆，登記至「'+(calendar.summaryOverride||calendar.summary||calendar.id)+'」。新增 '+result.created+' 筆、更新 '+result.updated+' 筆、已相同 '+result.unchanged+' 筆。';
    }catch(error){
      const done=error.progress?error.progress.created+error.progress.updated+error.progress.unchanged:0;
      status.textContent=(done?'已完成 '+done+' 筆。':'')+error.message+' 可再次登記以接續處理。';
    }finally{busy=false;controls();}
  });
  resetCalendars();controls();
}
