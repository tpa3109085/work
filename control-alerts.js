import {automationIsOld} from './automation.js?v=20261223-check1';
export function alerts(rows,report,now=new Date()){
 const open=rows.filter(r=>!r.completed);
 const soon=open.filter(r=>r.deadline.day).map(r=>({...r,at:Date.parse(r.deadline.day+'T'+(r.deadline.clock||'23:59:59')+'+08:00')})).filter(r=>r.at-Number(now)<=48*3600000).sort((a,b)=>a.at-b.at);
 const missing=open.filter(r=>!r.deadline.day);
 const issues=(report?.items||[]).filter(x=>['failed','partial','review','retry_wait'].includes(x.status));
 return {soon,missing,issues,stale:!report||!Number.isFinite(Date.parse(report.reported_at))||automationIsOld(report,+now)}
}
export function updateAlerts(anchor,rows,report,local,now){
 if(!anchor)return 0;
 const {soon}=alerts(rows,report,now);
 if(!soon.length){
  document.getElementById('workAlerts')?.remove();
  return 0;
 }
 let box=document.getElementById('workAlerts');
 if(!box){box=document.createElement('details');box.id='workAlerts';box.style.cssText='margin:12px 0;padding:12px 16px;background:#fff9eb;color:#503418;border:1px solid #e6cd98;border-radius:12px;overflow-wrap:anywhere;line-height:1.65';anchor.before(box)}
 const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;box.append(e);return e};
 const first=soon[0];
 const stamp=x=>x.deadline.day+' '+(x.deadline.clock||'時間待核對');
 const headline=(first.at<+now?'逾期 ':'最近期限 ')+stamp(first);
 const sig=JSON.stringify(soon.map(x=>[x.task,stamp(x),x.at<+now]));
 if(box._sig===sig)return soon.length;box._sig=sig;box.replaceChildren();
 add('summary',headline).style.cursor='pointer';
 for(const x of soon)add('p',(x.at<+now?'已逾期 · ':'')+stamp(x)+'　'+x.task);
 return soon.length;
}
