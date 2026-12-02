import test from 'node:test';
import assert from 'node:assert/strict';
import {dutyGoogleEvents,googleDraftUrl,dutyCalendarFile,GOOGLE_CALENDAR_URL} from '../duty-google.js';

function snapshot(month='2026-12',name='測試人員') {
 const [year,number]=month.split('-').map(Number);
 return {personName:name,month,days:Array.from({length:new Date(Date.UTC(year,number,0)).getUTCDate()},(_,index)=>({date:month+'-'+String(index+1).padStart(2,'0'),type:index%4<2?'duty':'off',work:index%4<2?20:0,credit:0,rest:index%4<2?4:0,note:index===0?'演練與勤務備註':''}))};
}

test('full months preserve duty details and exclusive end dates',async()=>{
 const events=await dutyGoogleEvents(snapshot());
 assert.equal(events.length,31);assert.equal(events.at(-1).end.date,'2027-01-01');
 assert.equal(events[0].summary,'測試人員 · 上班');assert.match(events[0].description,/演練與勤務備註/);
 assert.equal(events[2].summary,'測試人員 · 輪休');assert.equal((await dutyGoogleEvents(snapshot('2028-02'))).length,29);
});

test('invalid or incomplete months cannot become calendar data',async()=>{
 const data=snapshot();data.days.pop();await assert.rejects(dutyGoogleEvents(data),/完整/);
 const duplicate=snapshot();duplicate.days[1].date=duplicate.days[0].date;await assert.rejects(dutyGoogleEvents(duplicate),/缺漏或重複/);
 const wrong=snapshot();wrong.days[0].type='unknown';await assert.rejects(dutyGoogleEvents(wrong),/類型/);
 assert.throws(()=>dutyCalendarFile([]),/沒有可匯出/);
});

test('Google webpage link carries one editable day with safely encoded text',async()=>{
 const data=snapshot();data.days[0].note='備註 & dates=invalid\n特殊字元 ? #';
 const event=(await dutyGoogleEvents(data))[0],url=new URL(googleDraftUrl(event));
 assert.equal(GOOGLE_CALENDAR_URL,'https://calendar.google.com/calendar/');
 assert.equal(url.origin,'https://calendar.google.com');assert.equal(url.searchParams.get('action'),'TEMPLATE');
 assert.equal(url.searchParams.get('ctz'),'Asia/Taipei');assert.equal(url.searchParams.get('dates'),'20261201/20261202');
 assert.equal(url.searchParams.get('text'),event.summary);assert.equal(url.searchParams.get('details'),event.description);
 assert.equal(url.searchParams.has('client_id'),false);assert.equal(url.searchParams.has('access_token'),false);
});

test('ICS contains one event per day, stable UIDs, CRLF and correct boundaries',async()=>{
 const first=await dutyGoogleEvents(snapshot()),second=await dutyGoogleEvents(snapshot());
 assert.deepEqual(first.map(event=>event.id),second.map(event=>event.id));
 const file=dutyCalendarFile(first,new Date('2026-12-02T01:02:03Z'));
 assert.ok(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
 assert.ok(file.endsWith('END:VCALENDAR\r\n'));assert.equal((file.match(/BEGIN:VEVENT\r\n/g)||[]).length,31);
 assert.match(file,/DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/);
 assert.match(file,/DTSTAMP:20261202T010203Z/);assert.equal(file.replaceAll('\r\n','').includes('\n'),false);
});

test('ICS text cannot inject events and UTF-8 folds preserve whole characters',async()=>{
 const events=await dutyGoogleEvents(snapshot());
 events[0].summary='測試😀'.repeat(50);
 events[0].description='反斜線 \\ 分號 ; 逗號 ,\r\nBEGIN:VEVENT\n結束';
 const file=dutyCalendarFile(events),unfolded=file.replace(/\r\n[ \t]/g,'');
 assert.equal((file.match(/BEGIN:VEVENT\r\n/g)||[]).length,31);
 assert.ok(unfolded.includes('SUMMARY:'+events[0].summary+'\r\n'));
 assert.ok(unfolded.includes('DESCRIPTION:反斜線 \\\\ 分號 \\; 逗號 \\,\\nBEGIN:VEVENT\\n結束\r\n'));
 for(const line of file.split('\r\n'))assert.ok(new TextEncoder().encode(line).length<=75);
 assert.equal(file.includes('\ufffd'),false);
});
