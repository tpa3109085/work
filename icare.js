const greenSelections=new WeakMap();
const openReviews=new WeakSet();
const lastSuccessfulRead=new WeakMap();
/* iCare「今日未填報」：只顯示本分隊 */
const ICARE_SOURCE_NAME='iCare';
const ICARE_SOURCE_URL='ttfd-icare.netlify.app';

const element=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};

function displayReviewTime(value){
 if(!value)return '—';
 if(/^\d{4}\//.test(value))return value;
 const date=new Date(value);
 return Number.isNaN(date.getTime())?value:date.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
}

export function renderIcare(data,root,onReview=null){
 if(!root)return;
 root.replaceChildren();
 if(!data?.ok||!data.review?.green_token)greenSelections.delete(root);
 const section=element('section',undefined,'board-icare');
 const head=element('div',undefined,'icare-head');
 const headTitle=element('h2','今日未填報｜iCare 生理健康管理');head.append(headTitle);
 const refresh=element('button','重新整理','icare-refresh');
 refresh.type='button';
 head.append(refresh);
 section.append(head);
 if(data?.ok&&data.generated_at)lastSuccessfulRead.set(root,data.generated_at);
 section.append(element('small','最後成功讀取：'+(lastSuccessfulRead.get(root)||'—'),'board-muted'));

 if(!data){section.append(element('p','正在讀取 iCare…','board-muted'));root.append(section);return refresh;}
 if(!data.ok){
  section.append(element('p',data.error||'iCare 暫時無法讀取','board-warning'));
  section.append(element('p','此區塊只讀取 iCare 的「今日未填報」及「主管審核」，不會寫入或代填任何資料。','board-muted'));
  root.append(section);return refresh;
 }

 const meta=element('p',undefined,'icare-meta');
 const parts=[`範圍：${data.unit}`];
 if(data.brigade)parts.push(data.brigade);
 if(data.cached)parts.push('使用上次成功讀數');
 meta.textContent=parts.join(' · ');
 section.append(meta);

 const review=data.review;
 const tabs=element('div',undefined,'icare-chips');
 const summary=element('button','今日填報','icare-refresh');
 const supervisor=element('button','主管查核｜'+(review?review.pending.length+' 筆待簽核':'待確認'),'icare-refresh');
 summary.type=supervisor.type='button';
 tabs.append(summary,supervisor);section.append(tabs);
 const panel=element('section');
 panel.append(element('h3','近 7 日待簽核紀錄'));
 if(review){
  panel.append(element('small','原站讀取時間 '+displayReviewTime(review.read_at),'board-muted'));
  const green=review.pending.filter(row=>row.green===true&&row.token&&review.green_token);
  const ordered=green.map(row=>row.token).sort();
  const prior=greenSelections.get(root);
  const selected=prior&&prior.token===review.green_token?prior.items:new Set();
  greenSelections.set(root,{token:review.green_token,items:selected});
  const boxes=[];
  const all=element('input');all.type='checkbox';
  all.style.cssText='width:18px;height:18px;vertical-align:middle;accent-color:#126459';
  const batch=element('button','','icare-refresh');batch.type='button';
  const update=()=>{
   all.checked=selected.size===green.length;
   all.indeterminate=selected.size>0&&!all.checked;
   batch.disabled=!selected.size;
   batch.textContent='簽核已選綠燈（'+selected.size+' 筆）';
   for(const [box,token] of boxes)box.checked=selected.has(token);
  };
  if(onReview&&green.length){
   const actions=element('div',undefined,'icare-chips');
   const selectAll=element('label',undefined,'icare-refresh');
   selectAll.append(all,element('span',' 全選綠燈（'+green.length+' 筆）'));
   all.onchange=()=>{
    selected.clear();
    if(all.checked)ordered.forEach(token=>selected.add(token));
    update();
   };
   batch.onclick=()=>{
    const rows=green.filter(row=>selected.has(row.token));
    if(!rows.length)return;
    const selection=ordered.map(token=>selected.has(token)?'1':'0').join('');
    const summary=rows.map(row=>row.name+' · '+displayReviewTime(row.timestamp)).join('\n');
    onReview({op:'icare_green',unit:data.unit,token:review.green_token,selection,light:'green',examples:review.options?.green},
      '近 7 日綠燈 '+rows.length+' 筆，以下紀錄會使用相同處置\n'+summary);
   };
   actions.append(selectAll,batch);panel.append(actions);
  }else if(!review.pending.length){
   panel.append(element('p','近 7 日沒有待簽核紀錄。','icare-allok'));
  }else if(onReview){
   panel.append(element('p','目前沒有可批次簽核的綠燈紀錄。','board-muted'));
  }
  const list=element('div',undefined,'icare-chips');
  const colors={red:['紅燈','#ffe3e9','#8a263e'],amber:['黃燈','#fff2c9','#744b00'],green:['綠燈','#e3f6ed','#125844']};
  for(const row of review.pending){
   const light=row.light||(row.green?'green':'unknown');
   const [title,bg,fg]=Object.hasOwn(colors,light)?colors[light]:['燈號待確認','#edf2f6','#374957'];
   const eligible=green.includes(row)&&onReview;
   const chip=element('span',undefined,eligible?'icare-chip':'icare-chip miss');
   chip.style.background=bg;chip.style.color=fg;chip.style.borderColor=fg+'44';
   if(eligible){
    const box=element('input');box.type='checkbox';box.style.cssText=all.style.cssText;
    const label=element('label');label.style.cursor='pointer';
    label.append(box,element('span',' 綠燈 · '+row.name));
    box.onchange=()=>{if(box.checked)selected.add(row.token);else selected.delete(row.token);update();};
    boxes.push([box,row.token]);chip.append(label,element('small',displayReviewTime(row.timestamp)));
   }else{
    chip.append(element('span',title+' · '+(row.name||'未具名')),element('small',displayReviewTime(row.timestamp)));
   }
   if(onReview&&row.token){
    const button=element('button','簽核','icare-refresh');button.type='button';
    button.onclick=()=>onReview({op:'icare',unit:data.unit,token:row.token,light,examples:review.options?.[light]},title+' · '+row.name+' '+displayReviewTime(row.timestamp));
    chip.append(button);
   }
   list.append(chip);
  }
  update();panel.append(list);
  if(review.older)panel.append(element('p','原站另有較早的待簽核紀錄，請至原站載入全部。','board-warning'));
 }else panel.append(element('p','尚未取得主管審核資料，請重新整理或至原站確認。','board-warning'));
 const link=element('a','開啟 iCare 原站，登入後選「主管審核」');
 link.href='https://'+ICARE_SOURCE_URL+'/';link.target='_blank';link.rel='noopener noreferrer';
 panel.append(link);section.append(panel);

 const reports=element('section');
 const showReview=active=>{
  if(active)openReviews.add(root);else openReviews.delete(root);
  summary.disabled=!active;supervisor.disabled=active;
  panel.hidden=!active;reports.hidden=active;
  headTitle.textContent=(active?'主管查核':'今日未填報')+'｜iCare 生理健康管理';
 };
 summary.onclick=()=>showReview(false);
 supervisor.onclick=()=>showReview(true);
 showReview(openReviews.has(root));
 section.append(reports);
 if(data.roster_stale){
  reports.append(element('p',`⚠️ iCare 的「當日上班」名單同步日期為 ${data.roster_date||'未知'}，不是今天（${data.date||'—'}），以下結果僅供參考。`,'board-warning'));
 }

 const kpi=element('div',undefined,'icare-kpi');
 for(const [label,value,cls] of [['應填（上班）',data.total,''],['已填',data.filled,'ok'],['未填',data.missing,data.missing?'bad':'ok']]){
  const card=element('div',undefined,'icare-kpi-item '+(cls||''));
  card.append(element('b',String(value)),element('span',label));
  kpi.append(card);
 }
 reports.append(kpi);

 if(!data.total){
  reports.append(element('p',data.note||'今日名單中沒有本分隊的人員','board-muted'));
 }else if(data.missing){
  const chips=element('div',undefined,'icare-chips');
  for(const person of data.unfilled||[]){
   const chip=element('span',undefined,'icare-chip miss');
   chip.append(element('span',person.name));
   if(person.maybe)chip.append(element('small','可能是「'+person.maybe+'」打錯字'));
   chips.append(chip);
  }
  reports.append(element('h3','未填報人員'),chips);
 }else{
  reports.append(element('p','✓ 本分隊今日全部已填報','icare-allok'));
 }

 if(data.filled_people?.length){
  const detail=element('details',undefined,'icare-filled');
  detail.append(element('summary',`已填 ${data.filled_people.length} 人`));
  const chips=element('div',undefined,'icare-chips');
  for(const person of data.filled_people){
   const chip=element('span',undefined,'icare-chip');
   chip.append(element('span',person.name));
   if(person.time)chip.append(element('small',person.time+(person.note?' '+person.note:'')));
   chips.append(chip);
  }
  detail.append(chips);
  reports.append(detail);
 }

 if(data.extra?.length){
  const detail=element('details',undefined,'icare-filled');
  detail.append(element('summary',`今天有填報、但不在上班名單的人（${data.extra.length} 人）`));
  const chips=element('div',undefined,'icare-chips');
  for(const person of data.extra){
   const chip=element('span',undefined,'icare-chip');
   chip.append(element('span',person.name));
   chip.append(element('small',[person.unit,person.time].filter(Boolean).join(' ')));
   chips.append(chip);
  }
  detail.append(chips);
  reports.append(detail);
 }

 section.append(element('p',`資料來源：${ICARE_SOURCE_NAME}（${ICARE_SOURCE_URL}）· ${onReview?'綠燈可批次簽核，其餘請逐筆核對':'唯讀，簽核請至原站'}。`,'board-note'));
 root.append(section);
 return refresh;
}
