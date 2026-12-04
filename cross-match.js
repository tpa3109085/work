const EMAIL_TYPES=new Set(['email','郵件','信箱']);
const STOP_PHRASES=['請辦理','請查照','依規定辦理','有關','轉知','通知'];
const normalize=value=>{let text=String(value||'').normalize('NFKC').toLowerCase();for(const phrase of STOP_PHRASES)text=text.replaceAll(phrase,'');return text.replace(/[^0-9a-z\u4e00-\u9fff]+/g,'');};
const grams=text=>{const result=new Set();if(text.length<2){if(text)result.add(text);return result;}for(let i=0;i<text.length-1;i++)result.add(text.slice(i,i+2));return result;};
export function crossSimilarity(left,right){left=normalize(left);right=normalize(right);if(!left||!right)return 0;if(left===right)return 1;const [shorter,longer]=[left,right].sort((a,b)=>a.length-b.length);const containment=shorter.length>=8&&longer.includes(shorter)?shorter.length/longer.length:0;const a=grams(left),b=grams(right);let common=0;for(const value of a)if(b.has(value))common++;const dice=a.size&&b.size?2*common/(a.size+b.size):0;return Math.max(containment,dice);}
export function applyCrossMatches(rows,threshold=.58){
 for(const row of rows)delete row.cross_match;
 const emails=rows.filter(row=>EMAIL_TYPES.has(String(row.source_type||'').normalize('NFKC').trim().toLowerCase())&&row.todo_key),lines=rows.filter(row=>String(row.source_type||'').trim().toLowerCase()==='line'&&row.todo_key),candidates=[];
 for(const email of emails)for(const line of lines){const score=crossSimilarity(email.task,line.task);if(score>=threshold)candidates.push({score,email,line});}
 const usedEmail=new Set(),usedLine=new Set();
 for(const {score,email,line} of candidates.sort((a,b)=>b.score-a.score)){if(usedEmail.has(email.todo_key)||usedLine.has(line.todo_key))continue;usedEmail.add(email.todo_key);usedLine.add(line.todo_key);email.cross_match={matched_key:line.todo_key,source:'LINE',similarity:Number(score.toFixed(2))};line.cross_match={matched_key:email.todo_key,source:'郵件',similarity:Number(score.toFixed(2))};}
 return rows;
}
