import test from 'node:test';
import assert from 'node:assert/strict';
import {applyCrossMatches,crossSimilarity} from '../cross-match.js';
test('actual Email and LINE rows receive a bidirectional cross-source match',()=>{const rows=[{todo_key:'e',source_type:'Email',task:'消防署召開消防廳舍內部設施改善整修需求確認會議資料通知'},{todo_key:'l',source_type:'LINE',task:'參加消防廳舍內部設施改善整修需求線上會議'}];applyCrossMatches(rows);assert.equal(rows[0].cross_match.matched_key,'l');assert.equal(rows[1].cross_match.source,'郵件');});
test('unrelated short notices are not matched',()=>{const rows=[{todo_key:'e',source_type:'郵件',task:'會議通知'},{todo_key:'l',source_type:'LINE',task:'教育訓練通知'}];applyCrossMatches(rows);assert.equal(rows[0].cross_match,undefined);assert.ok(crossSimilarity(rows[0].task,rows[1].task)<.58);});
