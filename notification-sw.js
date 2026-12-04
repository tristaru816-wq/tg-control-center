'use strict';
// No fetch handler or offline cache: existing Firebase/login traffic is unchanged.
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{};}catch{}
 event.waitUntil(self.registration.showNotification(String(data.title||'TG 狀態通知').slice(0,120),{
  body:String(data.body||'請開啟後台查看狀態。').slice(0,300),tag:String(data.tag||'tg-status').slice(0,100),
  icon:new URL('notification-icon.svg',self.registration.scope).href,
  data:{url:self.registration.scope},renotify:false
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const url=self.registration.scope;
 event.waitUntil((async()=>{const windows=await clients.matchAll({type:'window',includeUncontrolled:true});for(const w of windows)if(w.url.startsWith(url)){await w.focus();return;}await clients.openWindow(url);})());
});
