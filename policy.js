export function effective(row,now=new Date()){
 if(!row.basePriority)return row;
 const {day,clock}=row.deadline;
 const remaining=day?Date.parse(day+'T'+(clock?clock+':00':'23:59:59')+'+08:00')-now.getTime():Infinity;
 row.priority=row.completed?row.originalPriority:row.basePriority;
 row.escalation='';
 if(!row.completed&&!row.locked&&remaining<=172800000){
  const next=remaining<=86400000?'P1':'P2';
  if(row.priority>next){
   row.priority=next;
   row.escalation=remaining<0?'已逾期':next==='P1'?'24小時內到期':'48小時內到期';
  }
 }
 return row;
}
