const EMAIL_TYPES=new Set(['email','郵件','信箱']);
const STOP_PHRASES=['請辦理','請查照','依規定辦理','有關','轉知','通知'];
const PRIORITY_ORDER={P1:0,P2:1,P3:2,P4:3,'待確認':4};
const DEFAULT_THRESHOLD=.58;
const EMPTY_DEADLINE_DAY='9999-99-99';
const EMPTY_DEADLINE_CLOCK='23:59';
const REVIEW_SOURCE_MAIL='郵件';
const REVIEW_SOURCE_LINE='LINE';
const normalize=value=>{let text=String(value||'').normalize('NFKC').toLowerCase();for(const phrase of STOP_PHRASES)text=text.replaceAll(phrase,'');return text.replace(/[^0-9a-z\u4e00-\u9fff]+/g,'');};
const grams=text=>{const result=new Set();if(text.length<2){if(text)result.add(text);return result;}for(let i=0;i<text.length-1;i++)result.add(text.slice(i,i+2));return result;};
const unique=values=>[...new Set(values.filter(value=>typeof value==='string'&&value.trim()&&value!=='—'&&value!=='待確認'))];

export function crossSimilarity(left,right){
 left=normalize(left);right=normalize(right);
 if(!left||!right)return 0;
 if(left===right)return 1;
 const [shorter,longer]=[left,right].sort((a,b)=>a.length-b.length);
 const containment=shorter.length>=8&&longer.includes(shorter)?shorter.length/longer.length:0;
 const a=grams(left),b=grams(right);let common=0;
 for(const value of a)if(b.has(value))common++;
 const dice=a.size&&b.size?2*common/(a.size+b.size):0;
 return Math.max(containment,dice);
}

function documentNumbers(value){
 const text=normalize(value),references=new Set();
 for(const match of text.matchAll(/([\u4e00-\u9fffA-Za-z0-9]{2,24})(?:字|函|簽|令)第(\d{2,4}[\d-]{0,16}號)/g)){
  const prefix=match[1],number=match[2];
  for(let size=3;size<=Math.min(prefix.length,8);size++)references.add(prefix.slice(-size)+number);
 }
 return references;
}

function quotedTitles(value){
 const titles=new Set();
 for(const match of String(value||'').matchAll(/[「『“"]([^」』”"]{8,})[」』”"]/g)){
  const title=normalize(match[1]);
  if(title.length>=8)titles.add(title);
 }
 return titles;
}

function explicitEvidence(email,line){
 const references=new Set([...documentNumbers(email.subject),...documentNumbers(email.task)]);
 for(const reference of documentNumbers(line.task))if(references.has(reference))return '公文文號一致';
 const subject=normalize(email.subject),lineTask=normalize(line.task),emailTask=normalize(email.task);
 for(const title of [...quotedTitles(email.subject),...quotedTitles(email.task)])if(lineTask.includes(title))return '公文標題一致';
 for(const title of quotedTitles(line.task))if(subject.includes(title)||emailTask.includes(title))return '公文標題一致';
 if(subject.length>=12&&subject===lineTask)return '公文標題一致';
 if(emailTask.length>=16&&emailTask===lineTask)return '交辦內容一致';
 return '';
}

function sourceRows(email,line){
 return [email,line].map(row=>({
  todo_key:row.todo_key,
  source_type:row.source_type,
  subject:row.subject||'',
  task:row.task,
  source_url:row.source_url||'',
  original_text:row.original_text
 }));
}

function deadlineOrder(row){
 const day=row.deadline?.day||EMPTY_DEADLINE_DAY;
 const clock=row.deadline?.clock||EMPTY_DEADLINE_CLOCK;
 return `${day}T${clock}`;
}

function mergePair({email,line,score,evidence}){
 const sources=sourceRows(email,line);
 const lead=[email,line].sort((a,b)=>(PRIORITY_ORDER[a.priority]??5)-(PRIORITY_ORDER[b.priority]??5))[0];
 const manual=[email,line].filter(row=>row.deadline?.manual).sort((a,b)=>deadlineOrder(a).localeCompare(deadlineOrder(b)));
 const analysis=[email,line].filter(row=>row.analysis_date).sort((a,b)=>deadlineOrder(a).localeCompare(deadlineOrder(b)));
 const deadlineSource=manual[0]||analysis[0]||email;
 const assignments=unique([email.assignment,line.assignment]);
 const owners=unique([email.assigned_to,line.assigned_to]);
 const completed=Boolean(email.completed&&line.completed);
 const keys=unique([email.todo_key,line.todo_key]);
 return {
  ...email,
  category:lead.category,categoryName:lead.categoryName,reply:email.reply||line.reply,
  escalation:lead.escalation,reason:lead.reason,basePriority:lead.basePriority,locked:lead.locked,
  originalPriority:lead.originalPriority,deadline:deadlineSource.deadline,
  todo_key:email.todo_key,
  task:unique([email.task,line.task]).join(' ／ '),
  source_type:'Email+LINE',
  source_types:['Email','LINE'],
  linked_todo_keys:keys,
  sources,
  related_tasks:unique([email.task,line.task]),
  assigned_to:owners.join('、')||'待確認',
  assignment:assignments.join('\n'),
  priority:[email.priority,line.priority].sort((a,b)=>(PRIORITY_ORDER[a]??5)-(PRIORITY_ORDER[b]??5))[0]||'待確認',
  state:{...(deadlineSource.state||{})},
  analysis_date:analysis[0]?.analysis_date||null,
  analysis_time:analysis[0]?.analysis_time||null,
  analysis_note:analysis[0]?.analysis_note||'',
  due:analysis[0]?.due||'',
  completed,
  source_completed:completed,
  cross_match:{
   state:'merged',
   source:'郵件 + LINE',
   similarity:Number(score.toFixed(2)),
   evidence
  }
 };
}

export function applyCrossMatches(rows,threshold=DEFAULT_THRESHOLD){
 for(const row of rows)delete row.cross_match;
 const emails=rows.filter(row=>EMAIL_TYPES.has(String(row.source_type||'').normalize('NFKC').trim().toLowerCase())&&row.todo_key);
 const lines=rows.filter(row=>String(row.source_type||'').normalize('NFKC').trim().toLowerCase()==='line'&&row.todo_key);
 const candidates=[];
 for(const email of emails)for(const line of lines){
  const taskScore=crossSimilarity(email.task,line.task);
  const score=Math.max(taskScore,crossSimilarity(email.subject,line.task));
  const evidence=explicitEvidence(email,line);
  const sameDay=email.deadline?.day&&email.deadline.day===line.deadline?.day;
  const conflict=email.deadline?.day&&line.deadline?.day&&!sameDay;
  const ids=t=>new Set(normalize(t).match(/[0-9]{2,}/g)||[]);
  const left=ids(email.task),right=ids(line.task);
  const different=left.size&&right.size&&![...left].some(i=>right.has(i));
  const enough=Math.min(normalize(email.task).length,normalize(line.task).length)>=8;
  const strong=enough&&(taskScore>=.78||(sameDay&&taskScore>=.60));
  // A long shared form title can identify the same file even when actions differ.
  const titleMatch=(score>=threshold||evidence==='公文標題一致')&&Array.from(normalize(line.task).matchAll(/(?=([\u4e00-\u9fff]{14,32}?(?:清冊|調查表|申請表|計畫書|名冊)))/g)).some(m=>normalize(email.task+' '+email.subject).includes(m[1]));
  const doc=evidence==='公文文號一致';
  const compatibleState=Boolean(email.completed)===Boolean(line.completed);
  const automatic=doc||(!different&&!conflict&&compatibleState&&(strong||titleMatch||Boolean(evidence&&taskScore>=threshold)));
  if(evidence||score>=threshold)candidates.push({score,email,line,evidence:evidence||(automatic?'交辦內容高度相似':''),automatic});
 }
 candidates.sort((a,b)=>Number(b.automatic)-Number(a.automatic)||b.score-a.score);
 const used=new Set(),merged=new Map(),removed=new Set();
 for(const candidate of candidates){
  const {email,line}=candidate;
  if(used.has(email.todo_key)||used.has(line.todo_key))continue;
  used.add(email.todo_key);used.add(line.todo_key);
  if(candidate.automatic){
   merged.set(email.todo_key,mergePair(candidate));
   removed.add(line.todo_key);
  }else{
   email.cross_match={state:'review',matched_key:line.todo_key,source:REVIEW_SOURCE_LINE,similarity:Number(candidate.score.toFixed(2))};
   line.cross_match={state:'review',matched_key:email.todo_key,source:REVIEW_SOURCE_MAIL,similarity:Number(candidate.score.toFixed(2))};
  }
 }
 return rows.filter(row=>!removed.has(row.todo_key)).map(row=>merged.get(row.todo_key)||row);
}

export async function updateLinkedKeys(row,update){
 const keys=[...new Set(row.linked_todo_keys?.length?row.linked_todo_keys:[row.todo_key])];
 const results=await Promise.allSettled(keys.map(update)),failed=results.filter(result=>result.status==='rejected');
 if(failed.length)throw Error(`有 ${failed.length} 個來源狀態未更新；請重新操作以同步全部來源。${failed[0].reason?.message||''}`);
}

