import test from 'node:test';
import assert from 'node:assert/strict';
import {requestBoardConnection} from '../board-control.js';
import {ODIS_KEYS} from '../odis-protocol.js';

test('remote connect sends one bounded command and waits for its matching acknowledgement',async()=>{
 const original=setTimeout;globalThis.setTimeout=fn=>{queueMicrotask(fn);return 0;};
 let command,posts=0;
 const cloud={scope:()=> 'owner',checkScope:owner=>assert.equal(owner,'owner'),async request(path,options){
  if(options?.method==='POST'){posts++;command=JSON.parse(options.body.p_value);return null;}
  if(path.includes('todo_key=in.'))return [{todo_key:ODIS_KEYS.host,assignment_updated_at:new Date().toISOString(),assignment_status:'{}'}];
  return [{assignment_status:JSON.stringify({id:command.id,status:'success'})}];
 }};
 try{await requestBoardConnection(cloud,true);assert.equal(posts,1);assert.equal(command.command,'firemis_connect');assert.match(command.id,/^[a-f0-9]{32}$/);}
 finally{globalThis.setTimeout=original;}
});
test('offline host does not receive a connection command',async()=>{
 let posts=0;
 const cloud={scope:()=> 'owner',checkScope(){},async request(path,options){if(options)posts++;return [];}};
 await assert.rejects(requestBoardConnection(cloud,true),/未連線/);assert.equal(posts,0);
});
