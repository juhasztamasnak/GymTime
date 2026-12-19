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
