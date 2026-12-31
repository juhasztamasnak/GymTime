import {quietArgs,quietTime,vapidBytes,subscriptionArgs,preferenceArgs,pushSupported,removeDevice} from "./push.js";
const $=id=>document.getElementById(id);
let cloud,reg,subscription,state,busy=false,generation=0;
const status=text=>{$("push-status").textContent=text;};
function render(){
  const ready=!!state?.public_key&&!!state?.member&&!!reg&&Notification.permission!=="denied";
  const enabled=!!state?.enabled&&!!subscription&&Notification.permission==="granted";
  $("push-enable").hidden=!ready||enabled;
  $("push-disable").hidden=!subscription;
  $("push-options").hidden=!enabled;
  for(const element of $("push-panel").querySelectorAll("button,input,select"))element.disabled=busy;
  if(enabled){
    $("quiet-panel").hidden=!("quiet_start" in state);
    $("quiet-active").checked=state.quiet_start!=null;
    $("quiet-start").value=quietTime(state.quiet_start??1320);
    $("quiet-end").value=quietTime(state.quiet_end??420);
    syncQuiet();
    $("push-confirmed").checked=state.confirmed;$("push-cancelled").checked=state.cancelled;
    $("push-reminder").value=String(state.reminder_minutes);$("push-weekly").checked=state.weekly;
  }
}
function syncQuiet(){
  $("quiet-start").disabled=$("quiet-end").disabled=busy||!$("quiet-active").checked;
}
$("quiet-active").onchange=syncQuiet;
function errorMessage(e){
  if(e.message==="DEVICE_LIMIT")return "Elérted a 10 eszközös korlátot.";
  if(e.message==="ENDPOINT_IN_USE")return "Az eszköz már másik fiókhoz tartozik. Kapcsold ki, majd engedélyezd újra az értesítéseket.";
  if(e.status===404||e.code==="PGRST202"||e.message==="PUSH_NOT_CONFIGURED")return "Az értesítési szolgáltatás még nem érhető el.";
  return "Az értesítési művelet nem sikerült. Ellenőrizd az internetet és próbáld újra.";
}
async function readState(){
  subscription=await reg?.pushManager.getSubscription()??null;
  state=await cloud.rpc("gym_push_state",{p_endpoint:subscription?.endpoint??null});
}
export async function refreshPush(){
  if(busy)return;
  const current=++generation;
  state=null;subscription=null;reg=null;
  $("push-panel").hidden=!cloud.configured;
  $("push-enable").hidden=true;$("push-disable").hidden=true;$("push-options").hidden=true;
  if(!cloud.configured)return;
  if(!cloud.signedIn){status("Jelentkezz be az értesítések beállításához.");return;}
  if(!pushSupported()){status("Az értesítések itt nem támogatottak. iPhone-on iOS 16.4+ és a főképernyőre telepített GymTime szükséges.");return;}
  status("Értesítések ellenőrzése…");
  try{
    const registration=await navigator.serviceWorker.getRegistration();
    if(current!==generation)return;
    if(!registration?.active){status("A PWA még nem áll készen. Frissítsd az alkalmazást, majd próbáld újra.");return;}
    const sub=await registration.pushManager.getSubscription();
    const data=await cloud.rpc("gym_push_state",{p_endpoint:sub?.endpoint??null});
    if(current!==generation||!cloud.signedIn)return;
    reg=registration;subscription=sub;state=data;
    status(Notification.permission==="denied"?"Az értesítéseket a rendszer letiltotta. A böngésző vagy a telefon beállításaiban engedélyezheted.":!state.public_key?"Az értesítési szolgáltatás még nincs beállítva.":!state.member?"Csatlakozz egy edzőcsoporthoz az értesítésekhez.":state.enabled&&subscription&&Notification.permission==="granted"?"Az értesítések aktívak ezen az eszközön.":"Engedélyezd az értesítéseket ezen az eszközön.");
    render();
  }catch(e){if(current===generation)status(errorMessage(e));}
}
async function run(action){
  if(busy)return;
  busy=true;++generation;render();
  try{await action();}catch(e){status(errorMessage(e));}
  finally{busy=false;render();}
}
export function setupPush(client){
  cloud=client;
  $("push-enable").onclick=()=>run(async()=>{
    if(!state?.public_key||!reg||!cloud.signedIn)return;
    // Permission request is initiated directly from the user's click.
    const permission=await Notification.requestPermission();
    if(permission!=="granted"){status("Az értesítéseket nem engedélyezted.");return;}
    if(!cloud.signedIn)return;
    // A previous account or failed registration may have left an orphan subscription.
    if(subscription&&!state.enabled){await subscription.unsubscribe();subscription=null;}
    subscription=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:vapidBytes(state.public_key)});
    try{await cloud.rpc("gym_push_register",subscriptionArgs(subscription));}
    catch(e){await subscription.unsubscribe().catch(()=>{});subscription=null;throw e;}
    await readState();status("Az értesítések aktívak ezen az eszközön.");
  });
  $("push-disable").onclick=()=>run(async()=>{
    try{await removeDevice(cloud);}finally{subscription=await reg?.pushManager.getSubscription()??null;if(!subscription&&state)state.enabled=false;}
    status("Az értesítések kikapcsolva ezen az eszközön.");
  });
  $("push-options").onsubmit=e=>{
    e.preventDefault();const preferences={confirmed:$("push-confirmed").checked,cancelled:$("push-cancelled").checked,reminder:$("push-reminder").value,weekly:$("push-weekly").checked};
    const modern=state&&"quiet_start" in state;
    let quiet={};
    try{if(modern)quiet=quietArgs($("quiet-active").checked,$("quiet-start").value,$("quiet-end").value);}
    catch{status("Adj meg két különböző időpontot.");return;}
    run(async()=>{
      await cloud.rpc(modern?"gym_push_settings":"gym_push_preferences",{...preferenceArgs(subscription.endpoint,preferences),...quiet});
      await readState();status("Értesítési beállítások mentve.");
    });
  };
}
