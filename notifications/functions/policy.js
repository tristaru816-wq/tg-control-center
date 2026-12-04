'use strict';
function issues(doc,now){
 const result={}; const st=doc.desktopStatus||{};
 if(Number(st.lastSeen)>0 && (!st.online || now-Number(st.lastSeen)>120)) result.worker={title:'電腦執行器已離線',body:'超過 2 分鐘未正常回報，請檢查電腦及網路。'};
 for(const a of (doc.dashboard?.accounts||[]).slice(0,50)){
  const row=st.accounts?.[a.id];
  if(row?.blocked || row?.status==='unknown') result['account:'+a.id]={title:'TG 帳號異常',body:String(a.name||'未命名帳號').slice(0,80)+'：結果待確認，請開啟後台查看。'};
 }
 return result;
}
function transitions(previous, current){
 const events=[];
 for(const [key,value] of Object.entries(current)) if(!previous[key])events.push({key,...value});
 for(const key of Object.keys(previous))if(!current[key])events.push({key,title:key==='worker'?'電腦執行器已恢復連線':'TG 帳號異常已解除',body:key==='worker'?'已收到新的正常回報。':'帳號已解除異常狀態，請查看排程是否啟用。'});
 return events;
}
module.exports={issues,transitions};
