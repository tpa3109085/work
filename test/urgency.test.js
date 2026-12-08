import test from 'node:test';
import assert from 'node:assert/strict';
import {taskUrgency,dueInstant,urgencyCounts,paintUrgency} from '../urgency.js';
import {sortTasks,matchesSmartSearch,searchTerms} from '../workspace.js';
import {inDueWindow} from '../tracking.js';
import {selectDashboardView} from '../dashboard.js';

const now=new Date('2026-12-03T18:00:00+08:00');
const row=(key,day,clock,extra={})=>({todo_key:key,priority:'P2',completed:false,deadline:{day,clock,status:'未到期'},...extra});

test('24-hour threshold includes the next calendar day and excludes later seconds',()=>{
 assert.equal(taskUrgency(row('x','2026-12-04','17:59'),now).kind,'soon');
 assert.equal(taskUrgency(row('x','2026-12-04','18:00'),now).kind,'soon');
 assert.equal(taskUrgency(row('x','2026-12-04','18:01'),now).kind,'');
 assert.equal(inDueWindow(row('x','2026-12-04','17:59'),'soon',now),true);
});
test('deadline instant is Taipei time, including date-only end of day',()=>{
 assert.equal(dueInstant(row('x','2026-12-03','19:00')),Date.parse('2026-12-03T11:00:00Z'));
 assert.equal(dueInstant(row('x','2026-12-03','')),Date.parse('2026-12-03T15:59:59Z'));
 assert.equal(taskUrgency(row('x','2026-12-03',''),now).kind,'soon');
 assert.equal(taskUrgency(row('x','2026-12-04',''),now).kind,'');
});
test('expiry transitions without a server fetch; deadline itself is not already overdue',()=>{
 const item=row('x','2026-12-03','18:00');
 assert.match(taskUrgency(item,now).label,/現在截止/);
 assert.equal(taskUrgency(item,new Date(+now+1)).kind,'overdue');
 assert.match(taskUrgency(item,new Date(+now+61*60000)).label,/已逾期 · 1 小時 1 分/);
});
test('completed, cleared and invalid deadlines never create urgency alerts',()=>{
 assert.equal(taskUrgency(row('x','2026-12-01','09:00',{completed:true}),now).kind,'');
 assert.equal(taskUrgency(row('x','','',{analysis_date:'2026-12-01',state:{deadline_mode:'manual'}}),now).kind,'');
 for(const item of [row('x','2026-02-30','09:00'),row('x','2026-12-03','25:00'),row('x','','')])assert.equal(taskUrgency(item,now).kind,'');
});
test('manual effective deadline wins over the analysis date, including legacy API shape',()=>{
 const item=row('x','2026-12-05','09:00',{analysis_date:'2026-12-01'});
 assert.equal(taskUrgency(item,now).kind,'');
 assert.equal(taskUrgency({deadline_date:'2026-12-04',deadline_time:'09:00',completed:false},now).kind,'soon');
 assert.equal(taskUrgency({deadline_date:'',deadline_time:'',due:'2026-12-01'},now).kind,'');
});
test('default sort pins overdue and imminent tasks before a nonurgent P1; completed stays last',()=>{
 const rows=[row('future','2026-12-06','09:00',{priority:'P1'}),row('soon','2026-12-04','09:00',{priority:'P4'}),row('late','2026-12-02','09:00',{priority:'P4'}),row('none','',''),row('done','2026-12-01','09:00',{completed:true})];
 assert.deepEqual(sortTasks(rows,'urgency',now).map(x=>x.todo_key),['late','soon','future','none','done']);
 assert.equal(sortTasks(rows,'priority',now)[0].todo_key,'future');
 assert.deepEqual(urgencyCounts(rows,now),{overdue:1,soon:1});
});
test('same-day urgent tasks sort by the actual clock, then a stable key',()=>{
 const rows=[row('b','2026-12-03','21:00'),row('c','2026-12-03','19:00'),row('a','2026-12-03','19:00')];
 assert.deepEqual(sortTasks(rows,'urgency',now).map(x=>x.todo_key),['a','c','b']);
});
test('painting an indicator preserves the existing row and changes only its badge',()=>{
 const badge={};const element={dataset:{},querySelector:()=>badge};
 const item=row('x','2026-12-03','18:00');
 paintUrgency(element,item,now);assert.equal(element.dataset.urgency,'soon');assert.equal(badge.hidden,false);
 paintUrgency(element,item,new Date(+now+60000));assert.equal(element.dataset.urgency,'overdue');assert.match(badge.textContent,/已逾期/);
 item.completed=true;paintUrgency(element,item,now);assert.equal(badge.hidden,true);
});
test('urgent banner selection clears unrelated filters and selects pending 24-hour tasks',()=>{
 const elements=Object.fromEntries(['search','source','priority','status','completion','taskListTitle'].map(id=>[id,{value:'old',focus(){},scrollIntoView(){}}]));
 let rendered=0;selectDashboardView('soon',{getElementById:id=>elements[id],querySelectorAll:()=>[]},()=>rendered++);
 assert.equal(elements.status.value,'24小時內到期');assert.equal(elements.completion.value,'pending');
 assert.equal(elements.source.value,'');assert.equal(elements.taskListTitle.textContent,'24 小時內到期');assert.equal(rendered,1);
});
test('smart search uses AND terms against visible text',()=>{
 const item={task:'LINE 報告需要跨單位協助',subject:'例行公文',assigned_to:'王小明',assignment:'已交辦'};
 assert.deepEqual(searchTerms('LINE 報告'),['line','報告']);
 assert.equal(matchesSmartSearch(item,'LINE 報告'),true);
 assert.equal(matchesSmartSearch(item,'LINE 會議'),false);
});
