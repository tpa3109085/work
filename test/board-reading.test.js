import test from 'node:test';
import assert from 'node:assert/strict';
import {readingProgress} from '../board-reading.js';
import {boardView} from '../board-data.js';
import {renderDutyCards} from '../duty-cards.js';
import {renderIcare} from '../icare.js';
import {requestBoardConnection} from '../board-control.js';
import {ODIS_KEYS} from '../odis-protocol.js';

const old='2026-12-13T10:00:00+08:00';
const current='2026-12-13T14:00:00+08:00';
const request={previous:old,started:Date.parse(current)};

test('讀取要求以新的來源時間確認完成，舊的成功讀數繼續等待',()=>{
 assert.equal(readingProgress({captured_at:old,collector:{status:'ready'}},request).done,false);
 assert.equal(readingProgress({captured_at:current},request).done,true);
 assert.equal(readingProgress(null,request).done,false);
});
test('顯示登入、讀取和失敗，舊失敗不影響新要求',()=>{
 assert.match(readingProgress({collector:{status:'needs_login'}},request).text,/等待.*登入/);
 assert.equal(readingProgress({collector:{status:'reading',message:'讀取車輛'}},request).text,'讀取車輛');
 assert.equal(readingProgress({collector:{status:'failed',at:current}},request).failed,true);
 assert.equal(readingProgress({collector:{status:'failed',at:old}},request).done,false);
});

class Element {
 constructor(tag){this.tag=tag;this.children=[];this.ownText='';}
 set textContent(value){this.ownText=String(value);}
 get textContent(){return this.ownText+this.children.map(x=>typeof x==='string'?x:x.textContent).join('');}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;}
 setAttribute(){}
}

test('本機和雲端各區呈現各自來源時間，iCare 失敗仍保留成功時間',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:tag=>new Element(tag)};
 try{
  const duty={status:'ready',date:'2026-12-13',captured_at:current,roster_valid:true,people:[],
   daily_duty:{confirmed:true,captured_at:old,items:[]},unit_status:{confirmed:true,captured_at:current},
   source_times:{vehicles:old,equipment:current,roster:old},fleet:{total:0,items:[]}};
  for(const data of [duty,boardView({kind:'mc_duty_board_v1',duty},new Date(current)).duty]){
   const root=new Element('main');renderDutyCards(data,root,{local:true});
   assert.ok(root.textContent.split('最後成功讀取').length>=6);
   assert.match(root.textContent,/10:00:00/);assert.match(root.textContent,/14:00:00/);
  }
  const root=new Element('section');renderIcare({ok:true,generated_at:old,total:0},root);
  renderIcare({ok:false,error:'暫時離線'},root);assert.ok(root.textContent.includes(old));
 }finally{globalThis.document=previous;}
});

test('雲端立即讀取要求送出正確命令並持續回報等待進度',async()=>{
 const timeout=globalThis.setTimeout;globalThis.setTimeout=callback=>{callback();return 0;};
 let command;
 const updates=[];
 const cloud={scope:()=> 'test-owner',checkScope(){},async request(path,options){
  if(options){command=JSON.parse(options.body.p_value);return {};}
  if(path.includes('todo_key=in.'))return [{todo_key:ODIS_KEYS.host,assignment_updated_at:new Date().toISOString(),assignment_status:'{}'}];
  return [{assignment_status:JSON.stringify({id:command.id,status:'success'})}];
 }};
 try{await requestBoardConnection(cloud,false,text=>updates.push(text));}
 finally{globalThis.setTimeout=timeout;}
 assert.equal(command.command,'firemis_refresh');assert.ok(updates.length>=2);
});
