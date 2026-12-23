import test from 'node:test';
import assert from 'node:assert/strict';
import {alerts} from '../control-alerts.js';
test('Taipei 48h reminders, no deadline and stale sync',()=>{
 const now=new Date('2026-12-23T08:00:00+08:00');
 const row=(day,clock,completed=false)=>({deadline:{day,clock},completed});
 const a=alerts([row('2026-12-24','10:30'),row('2026-12-22','10:00',true),row('',''),row('2026-12-25','08:01')],null,now);
 assert.equal(a.soon.length,1);assert.equal(a.soon[0].deadline.clock,'10:30');assert.equal(a.missing.length,1);assert.ok(a.stale)
});
test('only actionable errors',()=>assert.equal(alerts([],{items:[{status:'partial'},{status:'success'}]}).issues.length,1));

import {readAutomation,AUTOMATION_KEY} from '../automation.js';
test('current counts distinguish repaired analysis from failed mail',()=>{
 const item={name:'郵件同步與分析',status:'partial',note:'郵件已同步，分析未全部完成；已分析 190/190 封；待分析 0 封；分析失敗 0 封；19 封原信、附件或 OCR 待人工核對。'};
 const check=()=>readAutomation([{todo_key:AUTOMATION_KEY,assignment_status:JSON.stringify({version:1,items:[item]})}]).items[0].status;
 assert.equal(check(),'review');item.note=item.note.replace('190/190','189/190');assert.equal(check(),'partial')
});
