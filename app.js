import {setupCloudTeam,refreshCloudTeam} from "./cloud-ui.js";
import {STORAGE_KEY,HOURS,DEMO_MEMBERS,dateKey,addDays,weekStart,timeLabel,slotKey,normalizeState,toggleAvailability,demoMembers,rankedSlots,isPast} from "./model.js";
const $=id=>document.getElementById(id);
let state;
try {state=normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY)));} catch {state=normalizeState(null);}
let selected=new Date(),start=weekStart(selected),view="schedule",installPrompt=null,toastTimer;
const fmt=(date,opts)=>new Intl.DateTimeFormat("hu-HU",opts).format(date);
const capitalize=s=>s.charAt(0).toUpperCase()+s.slice(1);
function toast(message){$("toast").textContent=message;$("toast").classList.add("visible");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("visible"),2300);}
function save(next){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));state=next;return true;}catch{toast("Nem sikerült menteni a böngészőbe.");return false;}}
function node(tag,cls,content){const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el;}
function initials(name){return name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toLocaleUpperCase("hu-HU");}
function avatar(member){const a=node("span","avatar "+member.style,member.initials);a.title=member.name;return a;}
function weekLabel(){const end=addDays(start,6);return fmt(start,{month:"short",day:"numeric"})+" – "+fmt(end,{month:"short",day:"numeric",year:"numeric"});}
function renderDays(){
  $("week-title").textContent=weekLabel();$("days").replaceChildren();
  for(let i=0;i<7;i++){
    const date=addDays(start,i),key=dateKey(date),button=node("button","day");
    if(key===dateKey(selected))button.classList.add("selected");
    if(key<dateKey(new Date()))button.classList.add("past");
    button.setAttribute("aria-label",fmt(date,{weekday:"long",month:"long",day:"numeric"}));
    button.setAttribute("aria-pressed",String(key===dateKey(selected)));
    const dayName=fmt(date,{weekday:"short"}).replace(".","");
    button.append(node("small","",dayName),node("strong","",String(date.getDate())),node("span","day-dot"+(Object.keys(state.availability).some(k=>k.startsWith(key+"T"))?" marked":"")));
    button.onclick=()=>{selected=date;renderSchedule();};
    $("days").append(button);
  }
}
function renderSchedule(){
  renderDays();
  $("day-title").textContent=capitalize(fmt(selected,{weekday:"long",month:"long",day:"numeric"}));
  const count=HOURS.filter(h=>state.availability[slotKey(selected,h)]).length;
  $("day-summary").textContent=count?count+" időpontot jelöltél meg.":"Még nincs megjelölt időpont.";
  $("slots").replaceChildren();
  const groups=[["Reggel",HOURS.filter(h=>h<11)],["Napközben",HOURS.filter(h=>h>=11&&h<16)],["Délután és este",HOURS.filter(h=>h>=16)]];
  for(const [label,hours] of groups){
    const section=node("section","slot-group");section.append(node("h3","",label));
    for(const hour of hours){
      const chosen=Boolean(state.availability[slotKey(selected,hour)]),past=isPast(selected,hour);
      const members=demoMembers(selected,hour);if(chosen)members.unshift({name:state.name,initials:initials(state.name),style:"self"});
      const b=node("button","slot"+(chosen?" chosen":""));
      b.disabled=past&&!chosen;b.setAttribute("aria-pressed",String(chosen));b.setAttribute("aria-label",timeLabel(hour)+", "+(chosen?"ráérek":"nincs jelölve")+(past?", elmúlt időpont":"")+", "+members.length+" fő (demóval)");
      const left=node("span","slot-left"),right=node("span","slot-right"),stack=node("span","avatar-stack");
      left.append(node("span","time",timeLabel(hour)),node("span","slot-details",past?"Elmúlt":members.length?members.length+" fő":"Senki még"));
      for(const member of members)stack.append(avatar(member));
      right.append(stack,node("span","tick","✓"));b.append(left,right);
      b.onclick=()=>{if(save(toggleAvailability(state,selected,hour))){renderSchedule();toast(chosen?"Jelölés törölve":"Időpont mentve");}};
      section.append(b);
    }
    $("slots").append(section);
  }
}
function renderTeam(){
  $("members").replaceChildren();$("team-week").textContent=weekLabel();
  for(const member of [{name:state.name,initials:initials(state.name),style:"self"},...DEMO_MEMBERS]){
    const row=node("div","member");row.append(avatar(member),node("strong","",member.name),node("span","tag",member.style==="self"?"Te":"Demó"));$("members").append(row);
  }
  $("top-slots").replaceChildren();
  const ranked=rankedSlots(state,start);
  if(!ranked.length)$("top-slots").append(node("p","muted","Ezen a héten nincs hátralévő időpont."));
  for(const item of ranked){
    const row=node("div","top-slot");row.append(node("strong","",capitalize(fmt(item.date,{weekday:"short",month:"short",day:"numeric"}))+" · "+timeLabel(item.hour)),node("span","",item.count+"/4 fő"));$("top-slots").append(row);
  }
}
function renderProfile(){$("profile-button").textContent=initials(state.name);$("profile-name").value=state.name;}
function setView(next){view=next;for(const name of ["schedule","team","settings"]){$(name+"-view").hidden=name!==view;const b=document.querySelector('[data-view="'+name+'"]');b.classList.toggle("active",name===view);if(name===view)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}if(view==="schedule")renderSchedule();if(view==="team"){renderTeam();refreshCloudTeam();}if(view==="settings")renderProfile();window.scrollTo(0,0);}
function shiftWeek(n){selected=addDays(selected,n*7);start=weekStart(selected);renderSchedule();}
$("week-prev").onclick=()=>shiftWeek(-1);$("week-next").onclick=()=>shiftWeek(1);$("today").onclick=()=>{selected=new Date();start=weekStart(selected);renderSchedule();};
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>setView(b.dataset.view));
$("profile-button").onclick=()=>setView("settings");
$("profile-form").onsubmit=e=>{e.preventDefault();const name=$("profile-name").value.trim();if(!name){toast("Adj meg egy nevet.");return;}if(save({...state,name})){renderProfile();toast("Profil mentve");}};
$("reset").onclick=()=>{if(confirm("Törlöd a helyi profilodat és az összes kijelölt időpontot?")&&save(normalizeState(null))){renderProfile();toast("Helyi adatok törölve");}};
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;$("install").hidden=false;});
$("install").onclick=async()=>{if(!installPrompt)return;await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("install").hidden=true;};
window.addEventListener("appinstalled",()=>{$("install").hidden=true;toast("GymTime telepítve");});
window.addEventListener("storage",e=>{if(e.key===STORAGE_KEY){try{state=normalizeState(JSON.parse(e.newValue));renderProfile();if(view==="schedule")renderSchedule();if(view==="team")renderTeam();}catch{}}});
if("serviceWorker" in navigator && location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>console.warn("Az offline gyorsítótár nem érhető el."));
setupCloudTeam();renderProfile();setView("schedule");


