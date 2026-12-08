const LABELS = {
  duty:'上班', off:'輪休', comp:'補休', leave:'休假', official:'公假',
  trip:'出差', personal:'事假', sick:'病假', bereavement:'喪假',
  credit:'其他核定計入', custom:'個別調整'
};
const PERSON_HASH_NAMESPACE='messagecontrol-duty-person-v1|';
const EVENT_HASH_NAMESPACE='messagecontrol-duty-event-v1|';
const GOOGLE_CALENDAR_RENDER_URL='https://calendar.google.com/calendar/render';
const CALENDAR_TIME_ZONE='Asia/Taipei';
const OUTSIDE_PATTERN=/^out(16|17|18|19|20)$/;

async function hash(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}

function nextDay(date) {
  const day = new Date(date+'T00:00:00Z');
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0,10)!==date) throw Error('勤休日期無效。');
  day.setUTCDate(day.getUTCDate()+1);
  return day.toISOString().slice(0,10);
}

export async function dutyGoogleEvents(snapshot) {
  const name=String(snapshot.personName||'').normalize('NFKC').trim();
  if (!name || !/^\d{4}-\d{2}$/.test(snapshot.month)) throw Error('請先填寫人員名稱及月份。');
  const [year,month]=snapshot.month.split('-').map(Number);
  if (month<1 || month>12) throw Error('勤休月份無效。');
  const count=new Date(Date.UTC(year,month,0)).getUTCDate();
  if (!Array.isArray(snapshot.days) || snapshot.days.length!==count) throw Error('當月勤休尚未完整載入。');
  const personKey=await hash(PERSON_HASH_NAMESPACE+name.toLocaleLowerCase('zh-TW'));
  const events=[];
  for (let index=0;index<count;index++) {
    const day=snapshot.days[index],date=snapshot.month+'-'+String(index+1).padStart(2,'0');
    if (day.date!==date) throw Error('勤休日期缺漏或重複，請重新載入月份。');
    const label=LABELS[day.type] || (OUTSIDE_PATTERN.test(day.type)?'外宿（'+day.type.slice(3)+':00 下班）':null);
    if (!label) throw Error('勤休類型無法識別，請確認 '+date+' 的設定。');
    const description=[
      '個人勤休月曆',
      '人員 '+name,
      '日期 '+date,
      '勤休 '+label,
      Number.isFinite(day.work)?'上班計入工時 '+day.work+' 小時':'',
      Number.isFinite(day.credit)&&day.credit>0?'假別計入工時 '+day.credit+' 小時':'',
      Number.isFinite(day.rest)&&day.rest>0?'休息時間 '+day.rest+' 小時':'',
      day.note?'備註 '+day.note:''
    ].filter(Boolean).join('\n');
    events.push({
      id:'mc'+await hash(EVENT_HASH_NAMESPACE+personKey+'|'+date),
      summary:name+' · '+label,
      description,
      start:{date},end:{date:nextDay(date)},
      transparency:day.type==='off'?'transparent':'opaque'
    });
  }
  return events;
}

export const GOOGLE_CALENDAR_URL='https://calendar.google.com/calendar/';

export function googleDraftUrl(event) {
  const day=event?.start?.date;
  if (!day || nextDay(day)!==event.end?.date) throw Error('行程日期不完整，請重新選擇勤休日期。');
   const url=new URL(GOOGLE_CALENDAR_RENDER_URL);
  url.searchParams.set('action','TEMPLATE');
   url.searchParams.set('ctz',CALENDAR_TIME_ZONE);
  url.searchParams.set('text',event.summary);
  url.searchParams.set('details',event.description);
  url.searchParams.set('dates',day.replaceAll('-','')+'/'+event.end.date.replaceAll('-',''));
  return url.href;
}

function calendarText(value) {
  return String(value||'').replaceAll('\\','\\\\').replace(/\r\n|\r|\n/g,'\\n').replaceAll(';','\\;').replaceAll(',','\\,');
}

function folded(line) {
  const encoder=new TextEncoder(),lines=[];
  let current='',bytes=0;
  for (const character of line) {
    const length=encoder.encode(character).length;
    if (bytes+length>75) {lines.push(current);current=' ';bytes=1;}
    current+=character;bytes+=length;
  }
  lines.push(current);
  return lines.join('\r\n');
}

export function dutyCalendarFile(events,at=new Date()) {
  if (!Array.isArray(events)||!events.length) throw Error('目前沒有可匯出的勤休紀錄。');
  const stamp=at.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MessageControl//Duty Calendar//ZH-TW','CALSCALE:GREGORIAN'];
  for (const event of events) {
    if (nextDay(event.start.date)!==event.end.date) throw Error('勤休日期無效，無法產生匯入檔。');
    lines.push('BEGIN:VEVENT','UID:'+calendarText(event.id)+'@messagecontrol.local','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+event.start.date.replaceAll('-',''),'DTEND;VALUE=DATE:'+event.end.date.replaceAll('-',''),
      'SUMMARY:'+calendarText(event.summary),'DESCRIPTION:'+calendarText(event.description),
      'TRANSP:'+(event.transparency==='transparent'?'TRANSPARENT':'OPAQUE'),'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(folded).join('\r\n')+'\r\n';
}
