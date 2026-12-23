import {automationIsOld} from './automation.js?v=20261223-check1';
export function alerts(rows,report,now=new Date()){
 const open=rows.filter(r=>!r.completed);
 const soon=open.filter(r=>r.deadline.day).map(r=>({...r,at:Date.parse(r.deadline.day+'T'+(r.deadline.clock||'23:59:59')+'+08:00')})).filter(r=>r.at-Number(now)<=48*3600000).sort((a,b)=>a.at-b.at);
 const missing=open.filter(r=>!r.deadline.day);
 const issues=(report?.items||[]).filter(x=>['failed','partial','review','retry_wait'].includes(x.status));
 return {soon,missing,issues,stale:!report||!Number.isFinite(Date.parse(report.reported_at))||automationIsOld(report,+now)}
}
export function updateAlerts(anchor,rows,report,local,now){
 if(!anchor)return;
 const {soon,missing,issues,stale}=alerts(rows,report,now);
 let box=document.getElementById('workAlerts');
 if(!box){box=document.createElement('details');box.id='workAlerts';box.style.cssText='margin:12px 0;padding:12px 16px;background:#fff9eb;color:#503418;border:1px solid #e6cd98;border-radius:12px;overflow-wrap:anywhere;line-height:1.65';anchor.before(box)}
 const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;box.append(e);return e};
 const first=soon[0];
 const stamp=x=>x.deadline.day+' '+(x.deadline.clock||'時間待核對');
 const headline=[first?(first.at<+now?'逾期 ':'最近期限 ')+stamp(first):'48 小時內無到期事項','未設期限 '+missing.length,'待查 '+issues.length,stale?'同步回報待確認':''].filter(Boolean).join('　');
 const sig=JSON.stringify([headline,...soon.map(x=>[x.task,stamp(x),x.at<+now]),missing.map(x=>x.task),issues.map(x=>[x.name,x.status,x.at])]);
 if(box._sig===sig)return;box._sig=sig;box.replaceChildren();
 add('summary',headline).style.cursor='pointer';
 for(const x of soon)add('p',(x.at<+now?'已逾期 · ':'')+stamp(x)+'　'+x.task);
 for(const x of missing)add('p','未設期限 · '+x.task);
 if(stale)add('p','未取得近期同步回報。請確認電腦登入狀態，勿連續重送。');
 for(const x of issues)add('p',x.name+' · '+({failed:'失敗',partial:'部分完成',review:'待核對',retry_wait:'等待重試'})[x.status]+'　'+(x.note||'請查看自動化執行狀態'));
 const a=add('a',local?'開啟本機待核對中心':'查看系統回報');a.href=local?'./management.html#control-review':'./management.html';
}
