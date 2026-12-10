// 入口分流：預設顯示卡片入口；?view=todos 進管制事項；?view=duty 進即時看板；?view=odis 進公文系統
const VERSION = '20261211-birthday-greetings2';
const CALENDAR_VERSION = '20261211-birthday-greetings2';
const ODIS_VERSION = '20261211-birthday-greetings2';
const params = new URLSearchParams(location.search);
const view = params.get('view');

if (view === 'duty' || location.hash === '#firemisSection') {
  await import(`./duty-board.js?v=${VERSION}`);
} else if (view === 'calendar') {
  await import(`./duty-calendar.js?v=${CALENDAR_VERSION}`);
} else if (view === 'odis') {
  location.replace(`./odis.html?v=${ODIS_VERSION}`);
} else if (view === 'birthdays') {
  location.replace(`./birthdays.html?v=${VERSION}`);
} else if (view === 'attendance') {
  location.replace(`./attendance.html?v=${VERSION}`);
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
  await import(`./app.js?v=${VERSION}`);
} else {
  // 首頁固定顯示四個入口；工作清單及登入表單只在管制事項頁載入。
  document.body.className = 'home-page';
  document.body.innerHTML = '<main class="home-shell"><div id="homeEntry"></div></main>';
  await import(`./home.js?v=${VERSION}`);
}
