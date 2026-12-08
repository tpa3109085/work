// Effective deadlines are interpreted in Taipei time, independently of the device's zone.
export const URGENT_WINDOW_MS = 24 * 60 * 60 * 1000;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;
const OVERDUE_KIND = 'overdue';
const SOON_KIND = 'soon';

export function dueInstant(row) {
 const effective = row.deadline;
 const day = effective ? effective.day : row.deadline_date ?? row.due;
 const clock = effective ? effective.clock : row.deadline_time;
 if (!DATE_PATTERN.test(day || '')) return NaN;
 const date = new Date(day + 'T00:00:00Z');
 if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== day) return NaN;
 if (clock && !CLOCK_PATTERN.test(clock)) return NaN;
 return Date.parse(`${day}T${clock ? clock + ':00' : '23:59:59'}+08:00`);
}

export function taskUrgency(row, now = new Date()) {
 const due = dueInstant(row), remaining = due - Number(now);
 if (row.completed || !Number.isFinite(remaining)) return {kind: '', rank: 2, label: '', due, remaining};
 const kind = remaining < 0 ? OVERDUE_KIND : remaining <= URGENT_WINDOW_MS ? SOON_KIND : '';
 const minutes = Math.max(1, Math.ceil(Math.abs(remaining) / 60000));
 const days = Math.floor(minutes / MINUTES_PER_DAY), hours = Math.floor(minutes % MINUTES_PER_DAY / MINUTES_PER_HOUR), rest = minutes % MINUTES_PER_HOUR;
 const duration = days ? `${days} 天${hours ? ` ${hours} 小時` : ''}` : hours ? `${hours} 小時${rest ? ` ${rest} 分` : ''}` : `${minutes} 分`;
 const label = kind === 'overdue' ? `已逾期 · ${duration}` : kind === 'soon' ? `24 小時內到期 · ${remaining === 0 ? '現在截止' : '剩 ' + duration}` : '';
 return {kind, rank: kind === 'overdue' ? 0 : kind === 'soon' ? 1 : 2, label, due, remaining};
}

export function urgencyCounts(rows, now = new Date()) {
 const counts = {overdue: 0, soon: 0};
 for (const row of rows) { const {kind} = taskUrgency(row, now); if (kind) counts[kind]++; }
 return counts;
}

export function paintUrgency(element, row, now = new Date()) {
 const urgency = taskUrgency(row, now);
 element.dataset.urgency = urgency.kind;
 const badge = element.querySelector('.urgency-badge');
 if (badge) {
  badge.hidden = !urgency.kind;
  badge.textContent = urgency.label;
  badge.className = 'urgency-badge urgency-' + urgency.kind;
  badge.title = urgency.kind ? `依目前${row.deadline?.manual ? '手動設定' : '採用'}的期限提醒；台北時間` : '';
 }
 return urgency;
}

export function renderUrgencySummary(panel, rows, onSelect, now = new Date()) {
 if (!panel) return;
 if (!panel.querySelector('.urgency-actions')) {
  const doc = panel.ownerDocument;
  const make = (tag, text, cls) => { const e = doc.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
  const heading = make('h2', '', 'urgency-heading');
  const hint = make('p', '僅提醒未完成事項；未指定時間的期限，以台北時間當日結束計算。', 'urgency-hint');
  const actions = make('div', '', 'urgency-actions');
  for (const [kind, view] of [['overdue', 'overdue'], ['soon', 'soon']]) {
   const button = make('button', '', 'urgency-action urgency-action-' + kind);
   button.type = 'button'; button.dataset.kind = kind;
   button.addEventListener('click', () => onSelect(view)); actions.append(button);
  }
  panel.replaceChildren(heading, hint, actions, make('p', '', 'urgency-priority'));
  panel.classList.add('urgency-strip'); panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', '緊急交辦提醒');
 }
 const counts = urgencyCounts(rows, now), p1 = rows.filter(row => !row.completed && row.priority === 'P1').length;
 panel.hidden = !(counts.overdue || counts.soon || p1);
 panel.dataset.urgent = String(!!(counts.overdue || counts.soon));
 panel.querySelector('.urgency-heading').textContent = counts.overdue || counts.soon ? '緊急交辦優先處理' : '優先交辦提醒';
 for (const [kind, label] of [['overdue', '已逾期'], ['soon', '24 小時內到期']]) {
  const button = panel.querySelector(`[data-kind="${kind}"]`);
  button.textContent = `${label} ${counts[kind]} 項 →`; button.disabled = !counts[kind];
 }
 panel.querySelector('.urgency-priority').textContent = `P1 未完成 ${p1} 項 · 點選上方按鈕可查看全部相關事項`;
}
