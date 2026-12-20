import test from 'node:test';
import assert from 'node:assert/strict';
import {applyCrossMatches,crossSimilarity,updateLinkedKeys} from '../cross-match.js';
import {matchesSource,sourceOptions} from '../sources.js';

test('matching official document numbers creates one shared control item',()=>{
 const rows=[
  {todo_key:'e',source_type:'Email',subject:'府消預字第1150001234號消防安全設備改善通知',task:'完成消防安全設備改善資料彙整',priority:'P3',assigned_to:'—',completed:false,assignment:'郵件追蹤',analysis_date:'2026-12-10',state:{deadline_updated_at:'2026-12-01',deadline_mode:'manual',manual_date:'2026-12-10'},deadline:{manual:true,day:'2026-12-10',clock:''},source_url:'/email/1'},
  {todo_key:'l',source_type:'LINE',subject:'主管群組',task:'依府消預字第1150001234號函完成消防安全設備改善資料彙整',priority:'P1',assigned_to:'各分隊',completed:true,assignment:'已回報',analysis_date:'2026-12-08',state:{deadline_updated_at:'2026-12-02',deadline_mode:'manual',manual_date:'2026-12-08'},deadline:{manual:true,day:'2026-12-08',clock:''},source_url:'/line/1'}
 ];
 const result=applyCrossMatches(rows);
 assert.equal(result.length,1);
 assert.deepEqual(result[0].linked_todo_keys,['e','l']);
 assert.deepEqual(result[0].source_types,['Email','LINE']);
 assert.equal(result[0].cross_match.state,'merged');
 assert.equal(result[0].priority,'P1');
 assert.equal(result[0].completed,false);
 assert.equal(result[0].assignment,'郵件追蹤\n已回報');
 assert.equal(result[0].state.manual_date,'2026-12-08');
 assert.equal(matchesSource(result[0],'Email'),true);
 assert.equal(matchesSource(result[0],'LINE'),true);
 assert.equal(matchesSource(result[0],'group:主管群組'),true);
 assert.ok(sourceOptions(result).some(([value])=>value==='group:主管群組'));
});

test('similar task wording is only marked for review and stays as separate rows',()=>{
 const rows=[
  {todo_key:'e',source_type:'Email',task:'消防署召開消防廳舍內部設施改善整修需求確認會議資料通知',subject:'會議資料通知'},
  {todo_key:'l',source_type:'LINE',task:'參加消防廳舍內部設施改善整修需求線上會議',subject:'主管群組'}
 ];
 const result=applyCrossMatches(rows);
 assert.equal(result.length,2);
 assert.equal(result[0].cross_match.state,'review');
 assert.equal(result[1].cross_match.state,'review');
 assert.ok(crossSimilarity(rows[0].task,rows[1].task)>=.58);
});

test('a quoted official title repeated in a LINE task is strong merge evidence',()=>{
 const rows=[
  {todo_key:'e',source_type:'Email',subject:'消防署召開「消防廳舍內部設施改善整修需求」確認會議',task:'參加消防廳舍內部設施改善整修需求線上會議'},
  {todo_key:'l',source_type:'LINE',subject:'主管群組',task:'參加消防廳舍內部設施改善整修需求線上會議'}
 ];
 const result=applyCrossMatches(rows);
 assert.equal(result.length,1);
 assert.equal(result[0].cross_match.evidence,'公文標題一致');
});

test('a shared event title with different actions stays pending review',()=>{
 const rows=[
  {todo_key:'e',source_type:'Email',subject:'辦理「115年國家防災日大規模震災救災動員演練」實際出力人員敘獎',task:'填報敘獎人員調查名冊'},
  {todo_key:'l',source_type:'LINE',subject:'主管群組',task:'填寫115年國家防災日大規模震災救災動員演練事件後會議出席表'}
 ];
 const result=applyCrossMatches(rows);
 assert.equal(result.length,2);
 assert.equal(result[0].cross_match.state,'review');
 assert.equal(result[1].cross_match.state,'review');
});

test('unrelated short notices are not cross-matched',()=>{
 const rows=[
  {todo_key:'e',source_type:'郵件',task:'會議通知'},
  {todo_key:'l',source_type:'LINE',task:'教育訓練通知'}
 ];
 assert.equal(applyCrossMatches(rows).some(row=>row.cross_match),false);
 assert.ok(crossSimilarity(rows[0].task,rows[1].task)<.58);
});

test('each row is linked to at most one counterpart',()=>{
 const rows=[
  {todo_key:'e1',source_type:'Email',task:'完成防火宣導成果表及照片上傳',subject:'府消預字第1150001234號'},
  {todo_key:'e2',source_type:'Email',task:'完成防火宣導成果表及照片上傳',subject:'府消預字第1150001234號'},
  {todo_key:'l',source_type:'LINE',task:'完成防火宣導成果表及照片上傳，依府消預字第1150001234號辦理',subject:'主管群組'}
 ];
 const result=applyCrossMatches(rows);
 assert.equal(result.filter(row=>row.cross_match?.state==='merged').length,1);
 assert.equal(result.length,2);
});

test('shared state updates every source key, including when one update fails',async()=>{
 const keys=[];
 await assert.rejects(updateLinkedKeys({todo_key:'e',linked_todo_keys:['e','l']},async key=>{
  keys.push(key);
  if(key==='l')throw Error('offline');
 }),/1 個來源狀態未更新/);
 assert.deepEqual(keys,['e','l']);
});

test('merged steps retain separate completion and stay grouped after reload',()=>{
 const rows=[
  {todo_key:'e',source_type:'Email',task:'完成消防安全設備改善資料彙整並上傳',completed:false},
  {todo_key:'l',source_type:'LINE',task:'完成消防安全設備改善資料彙整並上傳',completed:true}
 ];
 const [item]=applyCrossMatches(rows);
 assert.deepEqual(item.sources.map(step=>step.completed),[false,true]);
 assert.equal(item.completed,false);
 assert.equal(applyCrossMatches(rows.map(row=>({...row,completed:true})))[0].completed,true);
});
