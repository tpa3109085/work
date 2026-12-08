import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareImagePanel} from '../panel-layout.js';
import {renderAutomation} from '../automation.js';
import {renderImages} from '../images.js';
import {readFileSync} from 'node:fs';

class Element{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.textContent='';this.className='';this.dataset={};this.children=[];this.open=false;}
 remove(){if(this.parentNode){const list=this.parentNode.children;list.splice(list.indexOf(this),1);this.parentNode=null;}}
 append(...items){for(const item of items){item.remove();this.children.push(item);item.parentNode=this;}}
 prepend(...items){for(const item of [...items].reverse()){item.remove();this.children.unshift(item);item.parentNode=this;}}
 replaceChildren(...items){for(const item of [...this.children])item.remove();this.append(...items);}
 matches(selector){
  if(selector==='details[id="imagesPanel"]')return this.tagName==='DETAILS'&&this.id==='imagesPanel';
  if(selector==='details[open][data-disclosure]')return this.tagName==='DETAILS'&&this.open&&!!this.dataset.disclosure;
  if(selector.startsWith('#'))return this.id===selector.slice(1);
  if(selector.startsWith('.'))return this.className.split(' ').includes(selector.slice(1));
  return this.tagName===selector.toUpperCase();
 }
 querySelectorAll(selector){return this.children.flatMap(child=>[...(child.matches(selector)?[child]:[]),...child.querySelectorAll(selector)]);}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 closest(selector){return this.matches(selector)?this:this.parentNode?.closest(selector)||null;}
 addEventListener(){}
}
function fixture(){
 const doc=new Element('document');doc.createElement=tag=>new Element(tag);doc.getElementById=id=>doc.querySelector('#'+id);
 const automation=new Element('details');automation.id='automationPanel';
 const summary=new Element('summary'),body=new Element();body.className='automation-body';automation.append(summary,body);doc.append(automation);
 const gallery=new Element('details');gallery.id='imagesPanel';gallery.dataset.flow='line-image-download';gallery.append(new Element('summary'));body.append(gallery);
 return {doc,automation,body,gallery};
}
const report={reported_at:new Date().toISOString(),items:[{name:'LINE 圖片下載',status:'failed',note:'測試下載紀錄'},{name:'郵件同步與分析',status:'success'}]};
const images=Array.from({length:14},(_,i)=>({image_key:String(i),group_name:'隔離測試群組',sender:'測試人員',status:'success',ocr_text:'測試辨識文字',tasks:[]}));

test('markup contains one collapsed gallery inside automation, with no standalone or duplicate IDs',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);assert.equal(ids.length,new Set(ids).size);
 const tag=html.match(/<details\b[^>]*\bid="imagesPanel"[^>]*>/)?.[0];assert.ok(tag);assert.ok(!/\bopen(?:\s|>)/.test(tag));
 const start=html.indexOf('<details class="automation-panel"');assert.ok(html.indexOf('id="imagesPanel"')>start);
 assert.ok(!html.slice(0,start).includes('id="imagesPanel"'));
});
test('phase-one markup keeps all tools collapsed and core list before no extra section',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const tools=html.match(/<details\b[^>]*\bid="toolsPanel"[^>]*>/)?.[0];
 assert.ok(tools);assert.ok(!/\bopen(?:\s|>)/.test(tools));
 assert.ok(html.indexOf('id="toolsPanel"')<html.indexOf('id="taskListTitle"'));
 assert.equal(html.includes('id="remoteControl" open'),false);
 assert.equal(html.includes('id="automationPanel" open'),false);
 assert.equal(html.includes('id="groupSettingsPanel" open'),false);
});
test('phase-one mobile toolbar is sticky and never grants horizontal overflow',()=>{
 const css=readFileSync(new URL('../workspace.css',import.meta.url),'utf8');
 assert.match(css,/@media\(max-width:760px\)[\s\S]*\.toolbar\{position:sticky;top:8px;z-index:12/);
 assert.match(css,/\.toolbar select\{flex:1 1 calc\(50% - 8px\);[^}]*min-width:0/);
});
test('bulk controls and smart search markup are present',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/id="bulkActions"/);
 assert.match(html,/id="bulkComplete"/);
 assert.match(html,/id="selectAll"/);
 assert.match(html,/智慧搜尋：例如 LINE 報告/);
 assert.doesNotMatch(html,/標籤可用 #緊急/);
});
test('cached standalone and duplicate galleries become one collapsed download flow inside automation',()=>{
 const {doc,body,gallery}=fixture();
 const standalone=new Element('details');standalone.id='imagesPanel';standalone.open=true;doc.prepend(standalone);
 assert.equal(prepareImagePanel(doc),standalone);
 assert.equal(standalone.parentNode,body);assert.equal(standalone.open,false);
 assert.equal(standalone.dataset.flow,'line-image-download');assert.equal(gallery.parentNode,null);
 assert.equal(doc.querySelectorAll('details[id="imagesPanel"]').length,1);
});
test('a nested gallery stays inside automation and begins closed',()=>{
 const {doc,body,gallery}=fixture();gallery.open=true;
 prepareImagePanel(doc);assert.equal(gallery.parentNode,body);assert.equal(gallery.open,false);
});
test('all fourteen image results appear under the actual LINE download disclosure',()=>{
 const {doc,automation,body,gallery}=fixture();const previous=globalThis.document;globalThis.document=doc;
 try{
  prepareImagePanel(doc);renderImages(images,gallery);renderAutomation(report,automation);
  assert.equal(gallery.parentNode,body);assert.equal(gallery.open,false);
  assert.equal(gallery.querySelector('summary').children[0].textContent,'LINE 圖片下載');
  assert.equal(gallery.querySelector('.automation-image-count').textContent,'14 張');
  assert.equal(gallery.querySelectorAll('.image-card').length,14);
  assert.equal(gallery.querySelector('.image-gallery-heading').textContent,'圖片與辨識結果 · 14 張');
  assert.ok(gallery.querySelector('.automation-download-report').children.some(item=>item.textContent==='測試下載紀錄'));
 }finally{globalThis.document=previous;}
});
test('refresh keeps the same gallery, fourteen cards and the user-selected open state',()=>{
 const {doc,automation,gallery}=fixture();const previous=globalThis.document;globalThis.document=doc;
 try{
  prepareImagePanel(doc);renderImages(images,gallery);renderAutomation(report,automation);gallery.open=true;
  renderAutomation(report,automation);assert.equal(doc.getElementById('imagesPanel'),gallery);assert.equal(gallery.open,true);
  assert.equal(gallery.querySelectorAll('.image-card').length,14);
  gallery.open=false;renderAutomation(report,automation);assert.equal(gallery.open,false);
 }finally{globalThis.document=previous;}
});
test('automation summary follows the latest LINE export and analysis result despite another flow failure',()=>{
 const {doc,automation}=fixture();const previous=globalThis.document;globalThis.document=doc;
 try{
  renderAutomation({reported_at:new Date().toISOString(),items:[{name:'LINE 圖片下載',status:'failed'},{name:'LINE 匯出與分析',status:'success'}]},automation);
  const status=automation.querySelector('summary').children[1];
  assert.equal(status.textContent,'最近匯出與分析：成功');assert.equal(status.className,'automation-hint');
 }finally{globalThis.document=previous;}
});
test('automation summary reports the latest LINE export and analysis failure',()=>{
 const {doc,automation}=fixture();const previous=globalThis.document;globalThis.document=doc;
 try{
  renderAutomation({reported_at:new Date().toISOString(),items:[{name:'郵件同步與分析',status:'success'},{name:'LINE 匯出與分析',status:'partial'}]},automation);
  const status=automation.querySelector('summary').children[1];
  assert.equal(status.textContent,'最近匯出與分析：部分失敗');assert.equal(status.className,'automation-alert');
 }finally{globalThis.document=previous;}
});
test('image content remains accessible when there is no download status report',()=>{
 const {doc,automation,gallery}=fixture();const previous=globalThis.document;globalThis.document=doc;
 try{
  prepareImagePanel(doc);renderImages(images,gallery);renderAutomation(null,automation);
  assert.equal(doc.getElementById('imagesPanel'),gallery);assert.equal(gallery.querySelectorAll('.image-card').length,14);
  assert.match(gallery.querySelector('.automation-download-report').children.at(-1).textContent,/仍可查看已同步/);
 }finally{globalThis.document=previous;}
});
