export function matchesSource(row,value){
 if(!value)return true;
 const sources=row.sources||[row];
 return value.startsWith('group:')
  ? sources.some(source=>source.source_type==='LINE'&&source.subject===value.slice(6))
  : (row.source_types||[row.source_type]).includes(value);
}
export function sourceOptions(rows,emailType='Email',removed=[]){
 const groups=[...new Set(rows.flatMap(row=>row.sources||[row]).filter(source=>source.source_type==='LINE'&&source.subject&&!removed.includes(source.subject)).map(source=>source.subject))].sort();
 return [['','全部來源'],['LINE','全部 LINE 群組'],[emailType,'郵件'],...groups.map(name=>['group:'+name,'LINE · '+name])];
}
export function renderSourceOptions(select,rows,removed=[]){
 const previous=select.value;select.replaceChildren();
 for(const [value,label] of sourceOptions(rows,'Email',removed)){const option=select.ownerDocument.createElement('option');option.value=value;option.textContent=label;select.append(option);}
 if([...select.options].some(option=>option.value===previous))select.value=previous;
}
