import {setupPush,refreshPush} from "./push-ui.js";
import {setupCloudTeam,refreshCloudTeam,cloud,cloudName} from "./cloud-ui.js";
import {STORAGE_KEY,HOURS,dateKey,addDays,weekStart,timeLabel,slotKey,normalizeState,toggleAvailability,isPast} from "./model.js";
import {slotMembers,hasWorkout,canManageWorkout,sharedRanking,ownAvailability,slotPayload,ScheduleRealtime,TRAINING_TYPES,dailyTraining,leadingTrainingTypes} from "./schedule.js";
const $=id=>document.getElementById(id);
let state;
try {state=normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY)));} catch {state=normalizeState(null);}
let selected=new Date(),start=weekStart(selected),view="schedule",installPrompt=null,toastTimer;
const collapsedGroups=new Set(["morning","daytime"]);
let snapshot=null, loadedWeek=null, loaded=false, stale=false, error="", actionError="", loading=false, queued=false, writing=false, epoch=0;
let previouslySignedIn=cloud.signedIn;
const fmt=(date,opts)=>new Intl.DateTimeFormat("hu-HU",opts).format(date);
const capitalize=s=>s.charAt(0).toUpperCase()+s.slice(1);
function toast(message){$("toast").textContent=message;$("toast").classList.add("visible");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("visible"),3000);}
function save(next){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));state=next;return true;}catch{toast("Nem sikerült menteni a böngészőbe.");return false;}}
function node(tag,cls,content){const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el;}
function initials(name){return name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toLocaleUpperCase("hu-HU");}
function avatar(member){const a=node("span","avatar "+member.style,member.initials);a.title=member.name;return a;}
function weekLabel(){const end=addDays(start,6);return fmt(start,{month:"short",day:"numeric"})+" – "+fmt(end,{month:"short",day:"numeric",year:"numeric"});}
const current=()=>loadedWeek===dateKey(start)&&snapshot;
const selection=()=>cloud.signedIn?ownAvailability(current()||null):state.availability;
const live=new ScheduleRealtime(cloud,{onChange:()=>loadSchedule(),onStatus:()=>{if(view==="schedule")renderBanner();}});
function renderBanner(){
  const signed=cloud.signedIn, snap=current(), el=$("schedule-banner");
  el.hidden=!signed&&!cloud.configured;
  el.classList.toggle("live",Boolean(signed&&snap&&!stale&&live.live));
  const status=!signed?"Bejelentkezés szükséges":stale?"Nincs friss adat · módosítás letiltva":snap?snap.group_name+" · "+(live.live?"Élő szinkron":"Automatikus frissítés"):(error||(!loaded?"Csatlakozás…":"Nincs csatlakozott csoport"));
  $("schedule-status").textContent=status;
}
function renderDays(){
  $("week-title").textContent=weekLabel();$("days").replaceChildren();
  const availability=selection();
  for(let i=0;i<7;i++){
    const date=addDays(start,i),key=dateKey(date),button=node("button","day");
    if(key===dateKey(selected))button.classList.add("selected");
    if(key<dateKey(new Date()))button.classList.add("past");
    if(current()?.workouts?.some(w=>w.day===key))button.classList.add("confirmed-day");
    button.setAttribute("aria-label",fmt(date,{weekday:"long",month:"long",day:"numeric"}));
    button.setAttribute("aria-pressed",String(key===dateKey(selected)));
    const dayName=fmt(date,{weekday:"short"}).replace(".","");
    button.append(node("small","",dayName),node("strong","",String(date.getDate())),node("span","day-dot"+(Object.keys(availability).some(k=>k.startsWith(key+"T"))?" marked":"")));
    button.onclick=()=>{selected=date;renderSchedule();};
    $("days").append(button);
  }
}
function parseDay(day){const [y,m,d]=day.split("-").map(Number);return new Date(y,m-1,d,12);}
function slotTitle(date,hour){return capitalize(fmt(date,{weekday:"short",month:"short",day:"numeric"}))+" · "+timeLabel(hour);}
function trainingSummary(snap,date){
  const leaders=leadingTrainingTypes(snap,date);
  return leaders.length?leaders.map(item=>item.label).join(" · ")+" ("+leaders[0].count+" szavazat"+(leaders.length>1?" típusonként":"")+")":"";
}
function jump(date,hour){selected=date;if(hour<11)collapsedGroups.delete("morning");else if(hour<16)collapsedGroups.delete("daytime");renderSchedule();$("day-section").scrollIntoView({block:"start",behavior:"smooth"});}
function renderOverview(snap){
  $("workouts").replaceChildren();$("shared-top").replaceChildren();
  if(!snap.workouts.length)$("workouts").append(node("p","muted","Ezen a héten még nincs véglegesített edzés."));
  for(const w of snap.workouts){
    const date=parseDay(w.day), row=node("button","shared-row");
    const details=node("span","workout-details"),summary=trainingSummary(snap,date);
    details.append(node("strong","",slotTitle(date,w.hour)));
    details.append(node("span","workout-training",summary?"Napi legtöbb szavazat: "+summary:"Még nincs edzéstípus-szavazat"));
    row.append(details,node("span","confirmed-label","✓ Véglegesítve"));
    row.onclick=()=>jump(date,w.hour);$("workouts").append(row);
  }
  const ranked=sharedRanking(snap,start);
  if(!ranked.length)$("shared-top").append(node("p","muted","Még senki nem jelölt szabad időpontot a hátralévő napokra."));
  for(const item of ranked){
    const row=node("button","shared-row");
    row.append(node("strong","",slotTitle(item.date,item.hour)),node("span","ranking-count",item.count+"/"+snap.members.length+" fő"+(item.confirmed?" ✓":"")));
    row.onclick=()=>jump(item.date,item.hour);$("shared-top").append(row);
  }
}
function renderTraining(snap){
  const panel=$("training-panel"),choices=$("training-choices"),people=$("training-people");
  panel.hidden=!snap;
  choices.replaceChildren();people.replaceChildren();
  if(!snap)return;
  $("training-date").textContent=capitalize(fmt(selected,{weekday:"long",month:"long",day:"numeric"}));
  if(!Array.isArray(snap.training_preferences)){
    $("training-status").textContent="Az edzéstípusok még nem elérhetők.";return;
  }
  const day=dateKey(selected),past=day<dateKey(new Date()),rows=dailyTraining(snap,selected);
  const own=rows.find(row=>row.member.id===snap.self_id)?.types||[];
  $("training-status").textContent=past?"Korábbi nap · csak megtekintés":"Válaszd ki, mire edzenél ezen a napon. Többet is jelölhetsz; az összes aznapi időpontra érvényes.";
  for(const [type,label] of Object.entries(TRAINING_TYPES)){
    const active=own.includes(type),button=node("button","training-chip",label);
    button.type="button";button.setAttribute("aria-pressed",String(active));button.disabled=past||stale||writing;
    button.onclick=()=>mutate("gym_set_training_preference",{p_group:snap.group_id,p_day:day,p_type:type,p_selected:!active},active?"Edzéstípus törölve":"Edzéstípus mentve");
    choices.append(button);
  }
  for(const {member,types} of rows.filter(row=>row.types.length)){
    const row=node("div","training-person"),name=node("strong","",member.name+(member.id===snap.self_id?" (Te)":""));
    const tags=node("div","training-tags");for(const type of types)tags.append(node("span","training-tag",TRAINING_TYPES[type]));
    row.append(name,tags);people.append(row);
  }
  if(!people.children.length)people.append(node("p","muted","Még nincs megjelölt edzéstípus."));
}
function renderSchedule(){
  renderBanner();renderDays();
  const signed=cloud.signedIn,snap=current(), needsLogin=cloud.configured&&!signed,ready=!needsLogin&&(!signed||Boolean(snap));
  $("week-panel").hidden=needsLogin;
  $("shared-empty").hidden=ready;
  $("shared-empty-text").textContent=needsLogin?"Jelentkezz be a közös edzésidőpontok megtekintéséhez.":error||(!loaded?"A közös időpontok betöltése…":"Csatlakozz egy csoporthoz, vagy hozz létre sajátot.");
  $("shared-retry").hidden=needsLogin||!error;
  $("shared-go-team").hidden=!needsLogin&&!loaded&&!error;
  $("shared-go-team").textContent=needsLogin?"Bejelentkezés":"Csoport megnyitása";
  $("shared-overview").hidden=!snap;$("day-section").hidden=!ready;$("slots").hidden=!ready;
  renderTraining(ready&&snap?snap:null);
  if(!ready){$("slots").replaceChildren();$("workouts").replaceChildren();$("shared-top").replaceChildren();return;}
  if(snap)renderOverview(snap);
  $("day-title").textContent="Időpontok – "+fmt(selected,{weekday:"short",month:"short",day:"numeric"});
  const availability=selection(),count=HOURS.filter(h=>availability[slotKey(selected,h)]).length;
  $("day-summary").textContent=(actionError|| (stale&&signed?error:"") || (count?count+" időpontot jelöltél meg.":"Még nincs megjelölt időpont."));
  $("slots").replaceChildren();
  const groups=[["morning","Reggel",HOURS.filter(h=>h<11)],["daytime","Napközben",HOURS.filter(h=>h>=11&&h<16)],["evening","Délután és este",HOURS.filter(h=>h>=16)]];
  for(const [id,label,hours] of groups){
    const section=node("section","slot-group"),heading=node("h3"),body=node("div","slot-group-body");
    body.id="slots-"+id;
    if(id!=="evening"){
      const toggle=node("button","group-toggle"),title=node("span","",label),meta=node("span","group-meta"),arrow=node("span","group-chevron","⌄");
      arrow.setAttribute("aria-hidden","true");
      const marked=hours.filter(h=>availability[slotKey(selected,h)]).length;
      const workouts=hours.filter(h=>hasWorkout(snap||null,selected,h)).length;
      meta.textContent=[marked?marked+" jelölve":"",workouts?workouts+" edzés":""].filter(Boolean).join(" · ");
      toggle.append(title,meta,arrow);toggle.setAttribute("aria-controls",body.id);
      function syncGroup(){body.hidden=collapsedGroups.has(id);toggle.setAttribute("aria-expanded",String(!body.hidden));}
      toggle.onclick=()=>{if(collapsedGroups.has(id))collapsedGroups.delete(id);else collapsedGroups.add(id);syncGroup();};
      syncGroup();heading.append(toggle);
    }else heading.textContent=label;
    section.append(heading,body);
    for(const hour of hours){
      const date=selected,chosen=Boolean(availability[slotKey(date,hour)]),past=isPast(date,hour),confirmed=hasWorkout(snap||null,date,hour);
      const members=snap?slotMembers(snap,date,hour).map(m=>({name:m.name,initials:initials(m.name),style:m.id===snap.self_id?"self":"demo"+(snap.members.indexOf(m)%3)})):[];
      if(!snap&&chosen)members.unshift({name:state.name,initials:initials(state.name),style:"self"});
      const b=node("button","slot"+(chosen?" chosen":"")+(confirmed?" confirmed":""));
      b.disabled=signed?(past||stale||writing):past&&!chosen;
      b.setAttribute("aria-pressed",String(chosen));
      b.setAttribute("aria-label",timeLabel(hour)+", "+(chosen?"ráérek":"nincs jelölve")+(past?", elmúlt időpont":"")+", "+members.length+" fő"+(members.length?", "+members.map(m=>m.name).join(", "):"")+(confirmed?", véglegesített edzés":""));
      const left=node("span","slot-left"),right=node("span","slot-right"),stack=node("span","avatar-stack");
      left.append(node("span","time",timeLabel(hour)),node("span","slot-details",confirmed?"✓ Edzés":past?"Elmúlt":members.length?members.length+" fő":"Senki még"));
      for(const member of members.slice(0,4))stack.append(avatar(member));
      if(members.length>4)stack.append(node("span","avatar more","+"+(members.length-4)));
      right.append(stack,node("span","tick","✓"));b.append(left,right);
      b.onclick=()=>{if(snap)mutate("gym_set_availability",{...slotPayload(snap,date,hour),p_available:!chosen},chosen?"Jelölés törölve":"Időpont mentve");else if(save(toggleAvailability(state,date,hour))){renderSchedule();toast(chosen?"Jelölés törölve":"Időpont mentve");}};
      const row=node("div","slot-row");row.append(b);
      if(snap&&members.length)row.append(node("p","slot-names",members.map(m=>m.name).join(", ")));
      if(confirmed){const summary=trainingSummary(snap,date);if(summary)row.append(node("p","slot-names workout-training","Napi legtöbb szavazat: "+summary));}
      if(canManageWorkout(snap||null,date,hour)){
        const finish=node("button","finish-slot"+(confirmed?" cancel":""),confirmed?"Edzés visszavonása":"Edzés véglegesítése");
        finish.disabled=writing||stale;finish.onclick=()=>{if(confirm(slotTitle(date,hour)+(confirmed?" – visszavonod az edzést?":" – véglegesíted a közös edzést?")))mutate("gym_set_workout",{...slotPayload(snap,date,hour),p_confirmed:!confirmed},confirmed?"Edzés visszavonva":"Edzés véglegesítve");};row.append(finish);
      }
      body.append(row);
    }
    $("slots").append(section);
  }
}
function explain(e){
  if(e.message==="NETWORK")return "Nincs internetkapcsolat. Próbáld újra.";
  if(e.status===404||e.code==="PGRST202")return "A szolgáltatás jelenleg nem elérhető. Próbáld újra később.";
  if(e.message==="PAST_SLOT")return "Ez az időpont már elmúlt.";
  if(e.message==="OWNER_REQUIRED")return "Ehhez a művelethez nincs jogosultságod.";
  if(e.message==="PAST_DAY")return "Ez a nap már elmúlt.";
  if(e.message==="GROUP_REQUIRED")return "Már nem vagy ennek a csoportnak a tagja.";
  return "Nem sikerült a felhős művelet. Próbáld újra.";
}
function clearSchedule(){
  epoch++;snapshot=null;loadedWeek=null;loaded=false;stale=false;error="";actionError="";live.stop();
}
async function loadSchedule(){
  if(!cloud.signedIn){clearSchedule();if(view==="schedule")renderSchedule();return;}
  if(loading||writing){queued=true;return;}
  loading=true;const generation=epoch,week=dateKey(start);
  try{
    const data=await cloud.rpc("gym_schedule",{p_week:week});
    if(generation!==epoch||week!==dateKey(start)||!cloud.signedIn)return;
    snapshot=data;loadedWeek=week;loaded=true;stale=false;error="";
    if(data)live.connect(data.group_id);else live.stop();
  }catch(e){
    if(generation!==epoch||week!==dateKey(start))return;
    if(!cloud.signedIn){previouslySignedIn=false;clearSchedule();refreshCloudTeam();return;}
    stale=true;error=explain(e);live.stop();
  }finally{
    loading=false;
    if(view==="schedule")renderSchedule();
    if(queued){queued=false;loadSchedule();}
  }
}
async function mutate(name,args,success){
  if(writing||stale||!cloud.signedIn)return;
  writing=true;actionError="";renderSchedule();
  const generation=epoch;
  try{await cloud.rpc(name,args);if(generation===epoch){toast(success);}}
  catch(e){if(generation===epoch){actionError=explain(e);toast(actionError);}}
  finally{writing=false;queued=false;await loadSchedule();}
}
function renderProfile(){const name=cloud.configured?cloudName():state.name;$("profile-button").textContent=initials(name)||"ÉN";$("profile-name").value=name;$("profile-form").hidden=cloud.configured&&!cloud.signedIn;$("local-storage-panel").hidden=cloud.configured;}
function setView(next){view=next;for(const name of ["schedule","team","settings"]){$(name+"-view").hidden=name!==view;const b=document.querySelector('[data-view="'+name+'"]');b.classList.toggle("active",name===view);if(name===view)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}if(view==="schedule"){renderSchedule();if(cloud.signedIn)loadSchedule();}if(view==="team")refreshCloudTeam();if(view==="settings"){renderProfile();if(cloud.signedIn&&!cloudName())refreshCloudTeam();refreshPush();}window.scrollTo(0,0);}
function changeWeek(date){selected=date;const next=weekStart(selected);if(dateKey(next)!==dateKey(start)){start=next;actionError="";if(cloud.signedIn){loaded=false;stale=false;error="";loadSchedule();}}renderSchedule();}
$("week-prev").onclick=()=>changeWeek(addDays(selected,-7));$("week-next").onclick=()=>changeWeek(addDays(selected,7));$("today").onclick=()=>changeWeek(new Date());
$("shared-retry").onclick=()=>loadSchedule();$("shared-go-team").onclick=()=>setView("team");
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>setView(b.dataset.view));
$("profile-button").onclick=()=>setView("settings");
$("profile-form").onsubmit=async e=>{e.preventDefault();const name=$("profile-name").value.trim();if(!name){toast("Adj meg egy nevet.");return;}if(cloud.configured){if(!cloud.signedIn)return;const button=e.currentTarget.querySelector("button");button.disabled=true;try{await cloud.rpc("gym_set_name",{p_name:name});toast("Profil mentve");refreshCloudTeam();}catch(err){toast(explain(err));}finally{button.disabled=false;}}else if(save({...state,name})){renderProfile();toast("Profil mentve");}};
$("reset").onclick=()=>{if(confirm("Törlöd a helyi profilodat és az összes kijelölt időpontot?")&&save(normalizeState(null))){renderProfile();toast("Helyi adatok törölve");}};
const standalone=window.matchMedia("(display-mode: standalone)");
let installed=standalone.matches||navigator.standalone===true;
const appUrl=new URL("./",location.href);
function renderInstall(){
  $("install").hidden=installed||!installPrompt;
  $("install-help").hidden=installed||!window.isSecureContext;
  $("install-status").textContent=installed?"A GymTime telepítve van.":!window.isSecureContext?"Telepítéshez nyisd meg a HTTPS-es GymTime címet.":"Telepítsd az alkalmazást, hogy a kezdőképernyőről is elérd.";
  $("share-app").hidden=appUrl.protocol!=="https:"||(!navigator.share&&!navigator.clipboard);
}
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;renderInstall();});
$("install").onclick=async()=>{
  const prompt=installPrompt;if(!prompt)return;installPrompt=null;renderInstall();
  try{await prompt.prompt();await prompt.userChoice;}catch{toast("A telepítés a böngésző menüjéből is elérhető.");}
};
window.addEventListener("appinstalled",()=>{installed=true;installPrompt=null;renderInstall();toast("GymTime telepítve");});
standalone.addEventListener?.("change",event=>{installed=event.matches||navigator.standalone===true;renderInstall();});
$("share-app").onclick=async()=>{
  try{
    if(navigator.share){await navigator.share({title:"GymTime",url:appUrl.href});return;}
    await navigator.clipboard.writeText(appUrl.href);toast("Alkalmazás linkje másolva.");
  }catch(e){if(e.name!=="AbortError")toast("A címet a böngészőből is megoszthatod.");}
};
renderInstall();
window.addEventListener("storage",e=>{if(e.key===STORAGE_KEY){try{state=normalizeState(JSON.parse(e.newValue));renderProfile();if(view==="schedule")renderSchedule();}catch{}}});
window.addEventListener("gym-cloud-change",()=>{
  const justSignedIn=cloud.signedIn&&!previouslySignedIn;
  previouslySignedIn=cloud.signedIn;
  renderProfile();
  if(view==="settings")refreshPush();
  clearSchedule();
  if(justSignedIn){setView("schedule");return;}
  if(view==="schedule")renderSchedule();
  if(cloud.signedIn)loadSchedule();
});
window.addEventListener("online",()=>loadSchedule());
window.addEventListener("offline",()=>{if(cloud.signedIn){stale=true;error="Nincs internetkapcsolat.";live.stop();if(view==="schedule")renderSchedule();}});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&cloud.signedIn)loadSchedule();});
// The fallback also refreshes missed notifications and renews access tokens.
setInterval(()=>{if(!document.hidden&&cloud.signedIn)loadSchedule();},5000);
if("serviceWorker" in navigator && window.isSecureContext)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>console.warn("Az offline gyorsítótár nem érhető el."));
setupCloudTeam();setupPush(cloud);renderProfile();setView(cloud.configured&&!cloud.signedIn?"team":"schedule");
