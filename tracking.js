import {taskUrgency} from './urgency.js?v=20261208-code-review1';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function taipeiDate(now) {
 const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Taipei',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
 }).formatToParts(now);
 const value = type => parts.find(part => part.type === type)?.value;
 return `${value('year')}-${value('month')}-${value('day')}`;
}

function offsetDate(date, days) {
 const instant = Date.parse(`${date}T00:00:00Z`) + days * 86400000;
 return new Date(instant).toISOString().slice(0, 10);
}

export function inDueWindow(row,window,now=new Date()){
 if(window==='soon')return taskUrgency(row,now).kind==='soon';
 if(row.completed)return false;
 const status=row.deadline?.status||row.status;
 if(status==='已逾期')return false;
 const day=row.deadline?.day||row.deadline_date||row.due;
 if(!DATE_PATTERN.test(day||''))return false;

 const today = taipeiDate(now);
 if(window==='tomorrow') return day===offsetDate(today,1);
 return day>=today&&day<=offsetDate(today,7);
}
export function matchesDueFilter(row,filter){
 if(filter==='24小時內到期')return inDueWindow(row,'soon');
 if(filter==='明日到期')return inDueWindow(row,'tomorrow');
 if(filter==='7日內到期')return inDueWindow(row,'next7');
 return !filter||(row.deadline?.status||row.status)===filter;
}
