import test from 'node:test';
import assert from 'node:assert/strict';
import {DutyGoogleCalendar,dutyGoogleEvents,validGoogleClientId} from '../duty-google.js';

function snapshot(month='2026-12',name='測試人員') {
 const [year,number]=month.split('-').map(Number);
 return {personName:name,month,days:Array.from({length:new Date(Date.UTC(year,number,0)).getUTCDate()},(_,index)=>({date:month+'-'+String(index+1).padStart(2,'0'),type:index%4<2?'duty':'off',work:index%4<2?20:0,credit:0,rest:index%4<2?4:0,note:index===0?'演練與勤務備註':''}))};
}

function fakeCalendar() {
 const events=new Map(),calls=[],service=new DutyGoogleCalendar(async (address,options={})=>{
  const url=new URL(address),method=options.method||'GET';calls.push({url,method,body:options.body});
  const respond=(status,data)=>({status,ok:status>=200&&status<300,json:async()=>structuredClone(data)});
  if(url.pathname.endsWith('/calendarList'))return respond(200,{items:[{id:'primary@example.test',summary:'個人日曆',accessRole:'owner'},{id:'shared@example.test',summary:'共用日曆',accessRole:'writer'},{id:'read@example.test',summary:'僅供閱讀',accessRole:'reader'}]});
  const id=url.pathname.split('/events/')[1];
  if(method==='GET'&&!id)return respond(200,{items:[...events.values()]});
  if(method==='GET')return respond(events.has(id)?200:404,events.get(id));
  if(method==='POST'){
   const event=JSON.parse(options.body);if(events.has(event.id))return respond(409,{});
   events.set(event.id,{...event,etag:'created'});return respond(200,event);
  }
  if(method==='PATCH'){
   const previous=events.get(id);events.set(id,{...previous,...JSON.parse(options.body),etag:'updated'});return respond(200,events.get(id));
  }
  throw Error('Unexpected request');
 });
 service.setToken({access_token:'synthetic-token',expires_in:3600});return {service,events,calls};
}

test('month creates separate all-day events with person, type and note',async()=>{
 const events=await dutyGoogleEvents(snapshot());
 assert.equal(events.length,31);assert.equal(events.at(-1).end.date,'2027-01-01');
 assert.equal(events[0].summary,'測試人員 · 上班');
 assert.match(events[0].description,/演練與勤務備註/);assert.match(events[0].description,/休息時間 4 小時/);
 assert.equal(events[2].summary,'測試人員 · 輪休');assert.equal(events[2].transparency,'transparent');
 assert.match(events[0].id,/^[a-v0-9]{5,1024}$/);
 assert.equal((await dutyGoogleEvents(snapshot('2028-02'))).length,29);
});

test('incomplete months and wrong dates cannot register a misleading schedule',async()=>{
 const incomplete=snapshot();incomplete.days.pop();await assert.rejects(dutyGoogleEvents(incomplete),/完整/);
 const duplicate=snapshot();duplicate.days[1].date=duplicate.days[0].date;await assert.rejects(dutyGoogleEvents(duplicate),/缺漏或重複/);
 const wrongType=snapshot();wrongType.days[0].type='unknown';await assert.rejects(dutyGoogleEvents(wrongType),/類型/);
});

test('calendar selection includes writable calendars and encodes the selected destination',async()=>{
 const {service,calls}=fakeCalendar();
 assert.deepEqual((await service.calendars()).map(calendar=>calendar.id),['primary@example.test','shared@example.test']);
 await service.register('shared@example.test',await dutyGoogleEvents(snapshot()));
 assert.ok(calls.filter(call=>call.url.pathname.includes('/events')).every(call=>call.url.pathname.includes('shared%40example.test')));
});

test('repeat registration stays idempotent and changed dates update only managed fields',async()=>{
 const {service,events,calls}=fakeCalendar(),data=snapshot();
 const first=await service.register('selected',await dutyGoogleEvents(data));assert.equal(first.created,31);
 const second=await service.register('selected',await dutyGoogleEvents(data));assert.equal(second.unchanged,31);assert.equal(events.size,31);
 const firstId=[...events.keys()][0];events.get(firstId).location='手動加入的地點';
 data.days[0].note='調整後的備註';const third=await service.register('selected',await dutyGoogleEvents(data));
 assert.equal(third.updated,1);assert.equal(events.get(firstId).location,'手動加入的地點');
 assert.equal(calls.filter(call=>call.method==='POST').length,31);assert.equal(calls.filter(call=>call.method==='DELETE').length,0);
});

test('conflicting insert responses recover using the same deterministic event id',async()=>{
 const original=await dutyGoogleEvents(snapshot()),records=new Map(original.map(event=>[event.id,event]));
 let creates=0;
 const service=new DutyGoogleCalendar(async(url,options={})=>{
  const parsed=new URL(url),id=parsed.pathname.split('/events/')[1];
  const status=options.method==='POST'?409:200;if(options.method==='POST')creates++;
  return {status,ok:status===200,json:async()=>id?records.get(id):{items:[]}};
 });
 service.setToken({access_token:'synthetic-token',expires_in:3600});
 const result=await service.register('selected',original);assert.equal(result.unchanged,31);assert.equal(creates,31);
});

test('an interrupted month reports saved progress and a retry fills only remaining dates',async()=>{
 const {service,events}=fakeCalendar(),fetcher=service.fetcher;let posts=0;
 service.fetcher=async(url,options={})=>{
  if(options.method==='POST'&&++posts===3)throw Error('network interrupted');
  return fetcher(url,options);
 };
 const data=await dutyGoogleEvents(snapshot());
 await assert.rejects(service.register('selected',data),error=>error.progress.created===2);
 service.fetcher=fetcher;const result=await service.register('selected',data);
 assert.equal(result.created,29);assert.equal(result.unchanged,2);assert.equal(events.size,31);
});

test('expired authorization and changing accounts prevent further writes',async()=>{
 const {service,calls}=fakeCalendar();service.disconnect();
 await assert.rejects(service.calendars(),/重新登入/);assert.equal(calls.length,0);
 service.setToken({access_token:'synthetic-token',expires_in:3600});
 service.fetcher=async()=>{service.disconnect();return {ok:true,status:200,json:async()=>({items:[]})};};
 await assert.rejects(service.calendars(),/帳號已變更/);
 assert.equal(validGoogleClientId('123-abc.apps.googleusercontent.com'),true);assert.equal(validGoogleClientId('https://wrong.test/'),false);
});
