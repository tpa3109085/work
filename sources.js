const GROUP_PREFIX = 'group:';
const LINE_SOURCE = 'LINE';
const EMAIL_SOURCE = 'Email';

function rowSources(row) {
 return row.sources || [row];
}

export function matchesSource(row, value) {
 if (!value) return true;

 const sources = rowSources(row);
 if (value.startsWith(GROUP_PREFIX)) {
  const groupName = value.slice(GROUP_PREFIX.length);
  return sources.some(source =>
   source.source_type === LINE_SOURCE && source.subject === groupName
  );
 }

 return (row.source_types || [row.source_type]).includes(value);
}

export function sourceOptions(rows, emailType = EMAIL_SOURCE, removed = []) {
 const removedSet = new Set(removed);
 const groups = [...new Set(
  rows.flatMap(rowSources)
   .filter(source =>
    source.source_type === LINE_SOURCE
    && source.subject
    && !removedSet.has(source.subject)
   )
   .map(source => source.subject)
 )].sort();

 return [
  ['', '全部來源'],
  [LINE_SOURCE, '全部 LINE 群組'],
  [emailType, '郵件'],
  ['手動','手動新增'],
  ...groups.map(name => [`${GROUP_PREFIX}${name}`, `LINE · ${name}`])
 ];
}

export function renderSourceOptions(select, rows, removed = []) {
 const previous = select.value;
 select.replaceChildren();

 for (const [value, label] of sourceOptions(rows, EMAIL_SOURCE, removed)) {
  const option = select.ownerDocument.createElement('option');
  option.value = value;
  option.textContent = label;
  select.append(option);
 }

 if ([...select.options].some(option => option.value === previous)) {
  select.value = previous;
 }
}
