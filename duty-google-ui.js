import {GOOGLE_CALENDAR_URL,dutyGoogleEvents,googleDraftUrl,dutyCalendarFile} from './duty-google.js?v=20261208-code-review1';
const GOOGLE_IMPORT_HELP_URL='https://support.google.com/calendar/answer/37118?hl=zh-Hant';
const CALENDAR_TAIPEI_TIME_ZONE='Asia/Taipei';
const ICS_DOWNLOAD_TYPE='text/calendar;charset=utf-8';
const ICS_FILENAME_PATTERN=/[<>:"/\\|?*\x00-\x1f]/g;

function element(tag,text,className) {
  const node=document.createElement(tag);
  if (text!==undefined) node.textContent=text;
  if (className) node.className=className;
  return node;
}

function externalLink(text,url,className) {
  const link=element('a',text,className);
  link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  return link;
}

export function installDutyGoogle(getSnapshot) {
  const direct=externalLink('開啟 Google 日曆',GOOGLE_CALENDAR_URL,'duty-google-direct');direct.id='dutyGoogleLink';
  const launch=element('button','帶入勤休資料');launch.type='button';launch.id='dutyGoogleOpen';
  document.querySelector('.calendar .bar').append(direct,launch);
  const dialog=element('dialog',undefined,'duty-google-dialog');dialog.id='dutyGoogleDialog';dialog.setAttribute('aria-labelledby','dutyGoogleTitle');
  const title=element('h2','帶入 Google 日曆');title.id='dutyGoogleTitle';
  const summary=element('p',undefined,'duty-google-summary');summary.id='dutyGoogleSummary';
  const instruction=element('p','帶入單日勤休後，登入 Google 日曆，選擇要加入的日曆並儲存。','muted');
  const label=element('label','選擇勤休日期'),select=element('select');select.id='dutyGoogleDate';label.append(select);
  const draft=externalLink('帶入這一天',GOOGLE_CALENDAR_URL,'duty-google-direct');draft.id='dutyGoogleDraft';
  const status=element('p');status.id='dutyGoogleStatus';status.setAttribute('role','status');
  const month=element('details',undefined,'duty-google-setup');month.append(element('summary','整月逐日匯入（電腦版）'));
  const download=element('a','下載本月勤休 ICS','duty-google-download');download.id='dutyGoogleDownload';
  month.append(element('p','下載後，在電腦版 Google 日曆的「設定／匯入及匯出」選取檔案，選擇日曆並匯入。'),download,
    externalLink('Google 日曆匯入說明',GOOGLE_IMPORT_HELP_URL,'duty-google-help'));
  const close=element('button','關閉');close.type='button';close.addEventListener('click',()=>dialog.close());
  const actions=element('div',undefined,'actions');actions.append(draft,close);
  dialog.append(title,summary,instruction,label,status,actions,month);document.body.append(dialog);
  let events=[],downloadUrl='',preparing=false;

  function selectedDate() {
    const event=events.find(event=>event.start.date===select.value);
    if (event) {draft.href=googleDraftUrl(event);draft.removeAttribute('aria-disabled');}
  }
  select.addEventListener('change',selectedDate);
  launch.addEventListener('click',async()=>{
    if (preparing)return;preparing=true;
    const snapshot=structuredClone(getSnapshot());
    summary.textContent=snapshot.personName+' · '+snapshot.month.replace('-',' 年 ')+' 月';
    select.replaceChildren();select.disabled=true;draft.removeAttribute('href');draft.setAttribute('aria-disabled','true');download.removeAttribute('href');
    status.textContent='正在準備勤休資料…';dialog.showModal();
    try {
      events=await dutyGoogleEvents(snapshot);
      for (const event of events)select.append(new Option(event.start.date+' · '+event.summary,event.start.date));
      const today=new Intl.DateTimeFormat('en-CA',{timeZone:CALENDAR_TAIPEI_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
      if (events.some(event=>event.start.date===today))select.value=today;
      select.disabled=false;selectedDate();
      if (downloadUrl)URL.revokeObjectURL(downloadUrl);
      downloadUrl=URL.createObjectURL(new Blob([dutyCalendarFile(events)],{type:ICS_DOWNLOAD_TYPE}));
      download.href=downloadUrl;
      download.download=('個人勤休月曆_'+snapshot.personName+'_'+snapshot.month).replace(ICS_FILENAME_PATTERN,'_')+'.ics';
      status.textContent='已準備 '+events.length+' 天勤休。儲存與日曆選擇在 Google 頁面完成。';
    }catch(error){status.textContent=error.message;}
    finally{preparing=false;}
  });
  dialog.addEventListener('cancel',event=>{if(preparing)event.preventDefault();});
}
