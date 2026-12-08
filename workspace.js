import {taskUrgency,dueInstant} from './urgency.js?v=20261208-code-review1';

const PRIORITY_RANK = Object.freeze({
 P1: 0,
 P2: 1,
 P3: 2,
 P4: 3,
 '待確認': 4
});

export class AssignmentDrafts{
 constructor(){this.items=new Map();}
 setScope(scope){if(this.scope!==scope){this.items.clear();this.scope=scope;}}
 get size(){return this.items.size;}
 value(key,saved=''){return this.items.get(key)?.value??saved;}
 has(key){return this.items.has(key);}
 set(key,value,saved=''){
  const previous=this.items.get(key),base=previous?.base??saved;
  if(value===saved){this.items.delete(key);return;}
  this.items.set(key,{value,base,conflict:base!==saved});
 }
 reconcile(rows){
  for(const row of rows){const item=this.items.get(row.todo_key);if(!item)continue;
   if(item.value===(row.assignment||''))this.items.delete(row.todo_key);
   else item.conflict=item.base!==(row.assignment||'');
  }
 }
 conflict(key){return !!this.items.get(key)?.conflict;}
 discard(key){this.items.delete(key);}
 saved(key,value){const item=this.items.get(key);if(item?.value===value)this.items.delete(key);else if(item){item.base=value;item.conflict=false;}}
}

const priorityRank = priority => PRIORITY_RANK[priority] ?? 5;
const dueInstantValue = row => {
 const value = dueInstant(row);
 return Number.isFinite(value) ? value : Infinity;
};
const urgencyRank = (row, now) => {
 const value = taskUrgency(row, now);
 return value.kind ? value.rank : Number.isFinite(value.due) ? 2 : 3;
};

export function sortTasks(rows,mode='urgency',now=new Date()){
 return [...rows].sort((a,b)=>{
  const completed = Number(a.completed) - Number(b.completed);
  if (completed) return completed;

  const priorityDifference = priorityRank(a.priority) - priorityRank(b.priority);
  const deadlineDifference = (dueInstantValue(a) - dueInstantValue(b)) || 0;
  if (mode === 'priority') return priorityDifference || deadlineDifference || a.todo_key.localeCompare(b.todo_key);
  if (mode === 'deadline') return deadlineDifference || priorityDifference || a.todo_key.localeCompare(b.todo_key);

  return urgencyRank(a, now) - urgencyRank(b, now)
   || deadlineDifference
   || priorityDifference
   || a.todo_key.localeCompare(b.todo_key);
 });
}
export function resetFilters(doc){
 for (const id of ['search','source','priority','status']) {
  const item = doc.getElementById(id);
  if (item) item.value = '';
 }

 const completion = doc.getElementById('completion');
 if (completion) completion.value = 'pending';

 const sort = doc.getElementById('sort');
 if (sort) sort.value = 'urgency';

 const title = doc.getElementById('taskListTitle');
 if (title) title.textContent = '待辦清單';

 doc.querySelectorAll('#stats .stat,#deadlineTracking .stat').forEach(card=>card.setAttribute('aria-pressed','false'));
}

export function searchTerms(query){
 return String(query||'').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
}

export function rowSearchText(row){
 const sources=row.sources||[];
 return [
  row.task,row.subject,row.assigned_to,row.assignment,
  ...sources.flatMap(source=>[source.subject,source.task])
 ].filter(Boolean).join(' ').toLocaleLowerCase();
}

export function matchesSmartSearch(row,query){
 const terms=searchTerms(query);
 if(!terms.length)return true;
 const text=rowSearchText(row);
 return terms.every(term=>text.includes(term));
}
