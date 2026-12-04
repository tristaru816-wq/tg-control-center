'use strict';
const {onRequest}=require('firebase-functions/v2/https');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
const push=require('web-push'); const crypto=require('node:crypto');
const {issues,transitions}=require('./policy');
initializeApp();const db=getFirestore();
const UID='3bYS2rcw9jOf4A5sIvdO5DejMKP2', ORIGIN='https://tristaru816-wq.github.io';
const PAGE=ORIGIN+'/tg-control-center/';
const base=db.collection('tgNotificationPrivate').doc(UID),subs=base.collection('subscriptions'),queue=base.collection('outbox');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
async function keys(){
 const ref=base.collection('secrets').doc('vapid');let snap=await ref.get();
 if(!snap.exists){try{await ref.create(push.generateVAPIDKeys());}catch(e){if(e.code!==6)throw e;}snap=await ref.get();}
 return snap.data();
}
function validSubscription(s){
 if(!s || typeof s.endpoint!=='string'||s.endpoint.length>4096)throw Error('invalid-subscription');
 const url=new URL(s.endpoint),h=url.hostname;
 if(url.protocol!=='https:'||url.username||url.password||url.port||!(h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.web.push.apple.com')))throw Error('invalid-endpoint');
 if(!/^[A-Za-z0-9_-]{80,100}$/.test(s.keys?.p256dh||'')||!/^[A-Za-z0-9_-]{20,30}$/.test(s.keys?.auth||''))throw Error('invalid-keys');
 return {endpoint:s.endpoint,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}};
}
async function send(subscription,payload,k){
 return push.sendNotification(subscription,JSON.stringify({...payload,url:PAGE}),{vapidDetails:{subject:'mailto:trista.ru.816@gmail.com',publicKey:k.publicKey,privateKey:k.privateKey},TTL:300,timeout:10000});
}
exports.tgNotifyApi=onRequest({region:'asia-east1',maxInstances:2,timeoutSeconds:60,cors:[ORIGIN]},async(req,res)=>{
 res.set('Cache-Control','no-store');
 try{
  const token=(req.headers.authorization||'').match(/^Bearer (.+)$/)?.[1];
  if(!token)return res.status(401).json({error:'請先登入管理員'});
  let user;try{user=await getAuth().verifyIdToken(token,true);}catch{return res.status(401).json({error:'登入已失效，請重新登入'});}
  if(user.uid!==UID)return res.status(403).json({error:'沒有管理員權限'});
  if(req.rawBody?.length>16384)return res.status(413).json({error:'資料過大'});
  const path=req.path.replace(/\/$/,'')||'/';
  if(req.method==='GET'&&path==='/config'){
   const k=await keys(),monitor=await base.get();
   return res.json({publicKey:k.publicKey,lastMonitorAt:monitor.data()?.lastMonitorAt||null,thresholdSeconds:120});
  }
  if(req.method==='POST'&&path==='/subscribe'){
   const sub=validSubscription(req.body?.subscription),id=hash(sub.endpoint);
   if((await subs.limit(20).get()).size>=20 && !(await subs.doc(id).get()).exists)return res.status(409).json({error:'訂閱裝置已達上限，請先移除舊裝置'});
   await subs.doc(id).set({subscription:sub,updatedAt:Date.now()}, {merge:true});return res.json({ok:true});
  }
  if(req.method==='POST'&&path==='/unsubscribe'){
   const endpoint=req.body?.endpoint;if(typeof endpoint!=='string')return res.status(400).json({error:'缺少裝置資料'});
   await subs.doc(hash(endpoint)).delete();return res.json({ok:true});
  }
  if(req.method==='POST'&&path==='/test'){
   const sub=validSubscription(req.body?.subscription),ref=subs.doc(hash(sub.endpoint));
   const allowed=await db.runTransaction(async t=>{const s=await t.get(ref);if(!s.exists)return false;if(Date.now()-(s.data().lastTestAt||0)<30000)return false;t.update(ref,{lastTestAt:Date.now()});return true;});
   if(!allowed)return res.status(429).json({error:'請先開啟通知，測試間隔至少 30 秒'});
   await send(sub,{title:'TG 通知測試',body:'此手機已可接收通知。離線監測是否運作請查看頁面狀態。',tag:'tg-notification-test'},await keys());return res.json({ok:true});
  }
  return res.status(404).json({error:'找不到操作'});
 }catch(e){
  const invalid=String(e.message).startsWith('invalid-');
  console.warn('Notification API failure',invalid?'invalid-input':String(e.code||e.statusCode||'internal'));
  return res.status(invalid?400:500).json({error:invalid?'裝置訂閱資料無效':'通知服務暫時無法完成，請稍後重試'});
 }
});
exports.tgNotifyMonitor=onSchedule({region:'asia-east1',schedule:'every 1 minutes',timeZone:'Asia/Taipei',maxInstances:1,concurrency:1,timeoutSeconds:120,retryCount:0},async()=>{
 const devices=await subs.get();if(devices.empty){await base.set({lastMonitorAt:Date.now()},{merge:true});return;}
 const now=Date.now();
 await db.runTransaction(async t=>{
  const sourceRef=db.collection('adminData').doc(UID);
  const [source,last]=await Promise.all([t.get(sourceRef),t.get(base)]);
  if(!source.exists)return;
  const current=issues(source.data(),now/1000),old=last.data()||{},events=transitions(old.issues||{},current),generation=(old.generation||0)+1;
  for(let i=0;i<events.length;i++)t.create(queue.doc(generation+'-'+i),{...events[i],createdAt:now,status:'pending',delivered:{}});
  t.set(base,{issues:current,generation,lastMonitorAt:now},{mergeFields:['issues','generation','lastMonitorAt']});
 });
 const jobs=await queue.where('status','==','pending').limit(30).get();const k=await keys();
 for(const job of jobs.docs){
  const value=job.data();if(now-value.createdAt>300000){await job.ref.update({status:'expired'});continue;}
  let done=true;
  for(const device of devices.docs){
   if(value.delivered?.[device.id])continue;
   const claimId=crypto.randomUUID();
   const claimed=await db.runTransaction(async t=>{
    const fresh=await t.get(job.ref),entry=fresh.data();
    if(entry?.status!=='pending'||entry.delivered?.[device.id])return false;
    if((entry.claims?.[device.id]?.until||0)>Date.now())return false;
    t.update(job.ref,{['claims.'+device.id]:{id:claimId,until:Date.now()+120000}});return true;
   });
   if(!claimed){done=false;continue;}
   try{
    await send(device.data().subscription,{title:value.title,body:value.body,tag:'tg-'+job.id},k);
    await job.ref.update({['delivered.'+device.id]:true});
   }catch(e){
    if([404,410].includes(e.statusCode)){await device.ref.delete();await job.ref.update({['delivered.'+device.id]:true});}
    else{done=false;await job.ref.update({['claims.'+device.id]:{until:0}});console.warn('Push temporarily failed',String(e.statusCode||e.code||'network'));}
   }
  }
  if(done)await job.ref.update({status:'sent'});
 }
 // Bound event storage; no data from adminData is changed.
 const old=await queue.where('createdAt','<',now-7*86400000).limit(100).get();
 if(!old.empty){const batch=db.batch();old.docs.forEach(d=>batch.delete(d.ref));await batch.commit();}
});
