import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../duty-calendar.js',import.meta.url),'utf8');

test('salary settings are placed in a closed disclosure',()=>{
 assert.match(source,/const salaryDisclosure=document\.createElement\('details'\)/);
 assert.match(source,/salarySummary\.textContent='公務人員（消防）超勤時薪'/);
 assert.match(source,/salarySettings\.parentNode\.insertBefore\(salaryDisclosure,salarySettings\)/);
 assert.match(source,/salaryDisclosure\.append\(salarySummary,salarySettings\)/);
 assert.doesNotMatch(source,/salaryDisclosure\.open\s*=/);
});
