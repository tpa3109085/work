// 入口分流：預設顯示卡片入口；?view=todos 進管制事項；?view=duty 進即時看板；?view=odis 進公文系統
const VERSION = '20261215-cloudpolicy3';
const CALENDAR_VERSION = 'mobile5';
const ODIS_VERSION = '20261211-remove-birthdays1';
const params = new URLSearchParams(location.search);
const view = params.get('view');

if (view === 'duty' || location.hash === '#firemisSection') {
  await import(`./duty-board.js?v=20261221-p12`);
} else if (view === 'calendar') {
  await import(`./duty-calendar.js?v=${CALENDAR_VERSION}`);
} else if (view === 'odis') {
  location.replace(`./odis.html?v=${ODIS_VERSION}`);
} else if (view === 'attendance') {
  location.replace(`./attendance.html?v=20261218-review3`);
} else if (view === 'todos') {
  document.body.className = 'todos-page';
  const automationStyle=document.querySelector('link[href*="automation.css"]');
  if(automationStyle)automationStyle.href=`./automation.css?v=${VERSION}`;
  const todosStyle=document.querySelector('link[href*="todos-theme.css"]');
  if(todosStyle)todosStyle.href=`./todos-theme.css?v=${VERSION}`;
  if (!document.querySelector('link[href*="urgency.css"]')) {
    const style = document.createElement('link'); style.rel = 'stylesheet';
    style.href = `./urgency.css?v=${VERSION}`; document.head.append(style);
  }
  await import(`./app.js?v=20261227-mobile1`);
} else {
  // 首頁固定顯示四個入口；工作清單及登入表單只在管制事項頁載入。
  document.body.className = 'home-page';
  document.body.innerHTML = '<main class="home-shell"><div id="homeEntry"></div></main>';
  const {watchVersion}=await import('./page-update.js?v=20261227-mobile1');
  watchVersion('home');
  await import(`./home.js?v=20261223-check1`);
}
