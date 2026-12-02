export const GOOGLE_DUTY_SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events'
];

const API = 'https://www.googleapis.com/calendar/v3';
const LABELS = {
  duty:'上班', off:'輪休', comp:'補休', leave:'休假', official:'公假',
  trip:'出差', personal:'事假', sick:'病假', bereavement:'喪假',
  credit:'其他核定計入', custom:'個別調整'
};

export function validGoogleClientId(value) {
  return /^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(String(value||'').trim());
}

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
  const personKey=await hash('messagecontrol-duty-person-v1|'+name.toLocaleLowerCase('zh-TW'));
  const events=[];
  for (let index=0;index<count;index++) {
    const day=snapshot.days[index],date=snapshot.month+'-'+String(index+1).padStart(2,'0');
    if (day.date!==date) throw Error('勤休日期缺漏或重複，請重新載入月份。');
    const label=LABELS[day.type] || (/^out(16|17|18|19|20)$/.test(day.type)?'外宿（'+day.type.slice(3)+':00 下班）':null);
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
      id:'mc'+await hash('messagecontrol-duty-event-v1|'+personKey+'|'+date),
      summary:name+' · '+label,
      description,
      start:{date},end:{date:nextDay(date)},
      transparency:day.type==='off'?'transparent':'opaque',
      extendedProperties:{private:{mcDuty:'v1',mcPerson:personKey,mcDate:date}}
    });
  }
  return events;
}

class GoogleCalendarError extends Error {
  constructor(status,message) { super(message);this.status=status; }
}

export class DutyGoogleCalendar {
  constructor(fetcher=globalThis.fetch.bind(globalThis)) {
    this.fetcher=fetcher;this.token=null;this.expires=0;this.generation=0;
  }

  setToken(response) {
    this.generation++;this.token=response.access_token||null;
    this.expires=Date.now()+Math.max(0,Number(response.expires_in||0)-30)*1000;
  }

  disconnect() { this.generation++;this.token=null;this.expires=0; }

  connected() { return !!this.token && Date.now()<this.expires; }

  async request(path,options={}) {
    if (!this.connected()) throw new GoogleCalendarError(401,'Google 連線已到期，請重新登入後再登記。');
    const generation=this.generation;
    const response=await this.fetcher(API+path,{
      ...options,
      headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json',...options.headers},
      body:options.body===undefined?undefined:JSON.stringify(options.body)
    });
    if (generation!==this.generation) throw Error('Google 帳號已變更，請重新選擇日曆。');
    if (!response.ok) {
      if (response.status===401) this.disconnect();
      const messages={401:'Google 連線已到期，請重新登入後再登記。',403:'此日曆無法寫入，請確認授權或選擇其他日曆。',429:'Google 暫時限制請求，請稍後重試。'};
      throw new GoogleCalendarError(response.status,messages[response.status]||'Google 日曆讀取或登記失敗，請稍後重試。');
    }
    return response.status===204?null:response.json();
  }

  async calendars() {
    const calendars=[];let pageToken='';
    do {
      const query=new URLSearchParams({maxResults:'250',fields:'items(id,summary,summaryOverride,accessRole,primary),nextPageToken'});
      if (pageToken) query.set('pageToken',pageToken);
      const data=await this.request('/users/me/calendarList?'+query);
      calendars.push(...(data.items||[]).filter(item=>['owner','writer','writerWithoutPrivateAccess'].includes(item.accessRole)));
      pageToken=data.nextPageToken||'';
    } while (pageToken);
    return calendars;
  }

  async register(calendarId,events,onProgress=()=>{}) {
    if (!calendarId || !events.length) throw Error('請先選擇日曆與月份。');
    const base='/calendars/'+encodeURIComponent(calendarId)+'/events';
    const first=events[0],last=events.at(-1),person=first.extendedProperties.private.mcPerson;
    const query=new URLSearchParams({
      timeMin:first.start.date+'T00:00:00+08:00',timeMax:last.end.date+'T00:00:00+08:00',
      privateExtendedProperty:'mcPerson='+person,maxResults:'250',
      fields:'items(id,etag,status,summary,description,start,end,transparency,extendedProperties),nextPageToken'
    });
    const existing=new Map();let pageToken='';
    do {
      if (pageToken) query.set('pageToken',pageToken);
      const data=await this.request(base+'?'+query);
      for (const event of data.items||[]) existing.set(event.id,event);
      pageToken=data.nextPageToken||'';
    } while (pageToken);
    const result={created:0,updated:0,unchanged:0,total:events.length};
    for (const event of events) {
      try {
        let previous=existing.get(event.id);
        if (!previous) {
          try {
            await this.request(base+'?sendUpdates=none',{method:'POST',body:event});
            result.created++;onProgress({...result});continue;
          } catch (error) {
            if (error.status!==409) throw error;
            previous=await this.request(base+'/'+event.id);
          }
        }
        if (previous.extendedProperties?.private?.mcDuty!=='v1'||previous.extendedProperties?.private?.mcPerson!==person) throw Error('行程識別碼與既有資料衝突，請聯絡工作平台管理者。');
        const same=previous.status!=='cancelled'&&['summary','description','transparency'].every(field=>previous[field]===event[field])&&previous.start?.date===event.start.date&&previous.end?.date===event.end.date;
        if (same) {result.unchanged++;onProgress({...result});continue;}
        const {id,...body}=event;
        body.extendedProperties={private:{...previous.extendedProperties?.private,...event.extendedProperties.private}};
        if (previous.status==='cancelled') body.status='confirmed';
        await this.request(base+'/'+id+'?sendUpdates=none',{
          method:'PATCH',headers:previous.etag?{'If-Match':previous.etag}:{},body
        });
        result.updated++;onProgress({...result});
      } catch (error) {
        error.progress={...result};throw error;
      }
    }
    return result;
  }
}
