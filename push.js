export function vapidBytes(value){
  if(typeof value!=="string"||!/^[A-Za-z0-9_-]{87}$/.test(value))throw Error("PUSH_NOT_CONFIGURED");
  return Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
}
export function subscriptionArgs(subscription){
  const data=subscription.toJSON();
  return {p_endpoint:data.endpoint,p_p256dh:data.keys.p256dh,p_auth:data.keys.auth};
}
export function preferenceArgs(endpoint,{confirmed,cancelled,reminder,weekly}){
  const minutes=Number(reminder);
  if(![0,30,60,120].includes(minutes))throw Error("INVALID_PREFERENCES");
  return {p_endpoint:endpoint,p_confirmed:!!confirmed,p_cancelled:!!cancelled,p_reminder:minutes,p_weekly:!!weekly};
}
export function pushSupported(){return window.isSecureContext&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;}
export async function removeDevice(cloud){
  if(!pushSupported())return;
  const reg=await navigator.serviceWorker.getRegistration();
  const subscription=await reg?.pushManager.getSubscription();
  if(!subscription)return;
  // Invalidate browser delivery even if the server is temporarily unreachable.
  try{if(cloud.signedIn)await cloud.rpc("gym_push_remove",{p_endpoint:subscription.endpoint});}
  finally{await subscription.unsubscribe();}
}

export function quietTime(minutes){
  return [Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,"0")).join(":");
}
export function quietArgs(enabled,start,end){
  if(!enabled)return {p_start:null,p_end:null};
  const parse=value=>{
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error("INVALID_TIME");
    return Number(value.slice(0,2))*60+Number(value.slice(3));
  };
  if(start===end)throw Error("EMPTY_INTERVAL");
  return {p_start:parse(start),p_end:parse(end)};
}
