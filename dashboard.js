const STATUS_FILTERS = Object.freeze({
 today: '今天到期',
 overdue: '已逾期',
 soon: '24小時內到期',
 tomorrow: '明日到期',
 next7: '7日內到期'
});

const VIEW_LABELS = Object.freeze({
 today: '今日待辦',
 overdue: '逾期未完成',
 soon: '24 小時內到期',
 pending: '未完成事項',
 done: '已完成事項',
 all: '全部事項',
 tomorrow: '明日到期',
 next7: '7 日內到期'
});

export function selectDashboardView(view, doc, render) {
 const get = id => doc.getElementById(id);

 for (const id of ['search', 'source', 'priority', 'status']) {
  const control = get(id);
  if (control) control.value = '';
 }

 const completion = get('completion');
 if (completion) {
  completion.value = view === 'done' ? 'done' : view === 'all' ? '' : 'pending';
 }

 const status = get('status');
 if (status) status.value = STATUS_FILTERS[view] || '';

 render();

 const title = get('taskListTitle');
 if (title) title.textContent = VIEW_LABELS[view] || '待辦清單';

 doc.querySelectorAll('#stats .stat,#deadlineTracking .stat')
  .forEach(card => card.setAttribute('aria-pressed', String(card.dataset.view === view)));

 const target = title || get('resultCount') || get('rows');
 if (!target) return;

 // Older home-screen WebViews may reject the options argument.
 try { target.focus?.({preventScroll: true}); } catch {}
 try { target.scrollIntoView({behavior: 'smooth', block: 'start'}); } catch { target.scrollIntoView?.(); }
}
