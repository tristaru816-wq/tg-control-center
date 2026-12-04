(()=>{'use strict';
const API='https://asia-east1-tg-control-center.cloudfunctions.net/tgNotifyApi';
const panel=document.getElementById('notificationSettings'),status=document.getElementById('notificationStatus');
const enable=document.getElementById('notificationEnable'),disable=document.getElementById('notificationDisable'),test=document.getElementById('notificationTest');
let ready=false,busy=false,config=null,registration=null,authEpoch=0;
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isiOS=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function say(text){status.textContent=text;}
async function request(path,method='GET',body){
 const token=await window.getTgIdToken();const control=new AbortController(),timer=setTimeout(()=>control.abort(),15000);
 try{const r=await fetch(API+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:control.signal});
 let value;try{value=await r.json();}catch{throw Error('雲端通知服務尚未啟用，鎖屏通知目前不可用。');}
 if(!r.ok)throw Error(value.error||'通知服務暫時無法連線');return value;
 }finally{clearTimeout(timer);}
}
function keyBytes(key){return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));}
async function reg(){if(!registration)registration=await navigator.serviceWorker.register('notification-sw.js',{scope:'./'});await navigator.serviceWorker.ready;return registration;}
function supported(){return 'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;}
function buttons(){enable.disabled=busy||!ready||!config;test.disabled=busy||!ready||!config;disable.disabled=busy||!ready||!config;}
async function initialise(){const epoch=++authEpoch;ready=true;panel.classList.remove('hide');config=null;buttons();
 if(isiOS()&&!standalone()){say('iPhone 請從 Safari「加入主畫面」，再從主畫面圖示開啟通知。');return;}
 if(!supported()){say('此瀏覽器不支援手機推播；請使用已加入主畫面的最新版 Safari 網頁 App。');return;}
 say('檢查雲端通知服務…');
 try{const c=await request('/config');if(epoch!==authEpoch)return;config=c;const r=await reg(),sub=await r.pushManager.getSubscription();if(epoch!==authEpoch)return;
 const running=c.lastMonitorAt&&Date.now()-c.lastMonitorAt<180000;
 say((sub&&Notification.permission==='granted'?'此手機已訂閱通知。':'請按「開啟通知」授權此手機。')+(running?'雲端監測運作中，每分鐘檢查；離線超過 2 分鐘後通知。':'雲端監測尚未確認運作，請完成部署後重新檢查。'));
 }catch(e){if(epoch===authEpoch)say('雲端通知服務尚未啟用或無法連線；目前沒有鎖屏通知。原本排程不受影響。');}finally{buttons();}
}
async function work(fn){if(busy)return;busy=true;buttons();try{await fn();}catch(e){say(e.message||'操作未完成，請重試');}finally{busy=false;buttons();}}
enable.onclick=()=>work(async()=>{
 // Called directly from the user tap, before any network await.
 const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('尚未允許通知。請到 iPhone「設定 → 通知」允許此網頁 App 的通知。');
 const r=await reg();let sub=await r.pushManager.getSubscription();if(!sub)sub=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(config.publicKey)});
 await request('/subscribe','POST',{subscription:sub.toJSON()});say('此手機已訂閱。請按「測試通知」確認可收到；雲端每分鐘檢查，短暫波動不會立即提醒。');
});
test.onclick=()=>work(async()=>{const sub=await(await reg()).pushManager.getSubscription();if(!sub)throw Error('請先開啟通知');await request('/test','POST',{subscription:sub.toJSON()});say('測試通知已送交推播服務；若未顯示，請檢查系統通知權限、網路及專注模式。');});
disable.onclick=()=>work(async()=>{const sub=await(await reg()).pushManager.getSubscription();if(sub){await request('/unsubscribe','POST',{endpoint:sub.endpoint});await sub.unsubscribe();}say('已關閉此手機的推播通知，其他裝置不受影響。');});
document.getElementById('notificationRefresh').onclick=()=>{if(ready&&!busy)initialise();};
window.addEventListener('tg-notification-auth',e=>{if(e.detail?.ready)initialise();else{authEpoch++;ready=false;config=null;panel.classList.add('hide');buttons();}});
})();
