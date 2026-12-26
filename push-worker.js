self.addEventListener('push',event=>{
 const data=event.data.json();
 event.waitUntil(self.registration.showNotification('管制事項到期',{
  body:data.body,tag:data.tag,icon:'./app-icon.svg',silent:false
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(self.clients.openWindow(new URL('./?view=todos',self.registration.scope).href));
});
