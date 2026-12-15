import assert from 'node:assert/strict';
import test from 'node:test';
import {effective} from '../policy.js';
const start=new Date('2026-12-15T10:00:00+08:00');
for(const [day,clock,level] of [['14','10:00','P1'],['16','10:00','P1'],['16','10:01','P2'],['17','10:00','P2'],['17','10:01','P3']]){
 test('Taipei deadline '+day+' '+clock,()=>{
  const item={deadline:{day:'2026-12-'+day,clock},basePriority:'P3',originalPriority:'P3'};
  assert.equal(effective({...item},start).priority,level);
  assert.equal(effective({...item,completed:true},start).priority,'P3');
  assert.equal(effective({...item,locked:true,basePriority:'P4'},start).priority,'P4');
  assert.equal(effective({...item,basePriority:'P1'},start).priority,'P1');
 });
}
