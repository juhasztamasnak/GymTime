import {removeDevice} from "./push.js";
import {GymCloud,normalizeInvite,recoveryToken} from "./cloud.js";
import {CLOUD_CONFIG} from "./cloud-config.js";

export const cloud = new GymCloud(CLOUD_CONFIG);
const $=id=>document.getElementById(id);
let dashboard=null, busy=false, recovery=null;
export const cloudName=()=>dashboard?.name||"";
const fmt=new Intl.DateTimeFormat("hu-HU",{dateStyle:"medium",timeStyle:"short"});
const show=(id,visible)=>{$(id).hidden=!visible;};
const message=(text,error=false)=>{const el=$("cloud-message");el.textContent=text;el.classList.toggle("error",error);};
const labels={
  NETWORK:"Nincs kapcsolat a felhővel. Ellenőrizd az internetet, majd próbáld újra.",
  AUTH_REQUIRED:"Lejárt a bejelentkezés. Jelentkezz be újra.",
  INVALID_NAME:"Adj meg érvényes nevet.",
  ALREADY_MEMBER:"Már egy csoport tagja vagy.",
  INVALID_INVITE:"A meghívókód érvénytelen vagy lejárt.",
  OWNER_REQUIRED:"Csak a csoport tulajdonosa készíthet új meghívókódot.",
  OWNER_CANNOT_LEAVE:"A tulajdonos kilépése egyelőre nem támogatott.",
  invalid_credentials:"Hibás e-mail-cím vagy jelszó.",
  email_not_confirmed:"Előbb erősítsd meg az e-mail-címedet.",
  over_email_send_rate_limit:"Túl sok e-mail-kérés. Próbáld újra később.",
  weak_password:"Válassz erősebb jelszót.",
  same_password:"Az új jelszó legyen különböző a korábbitól.",
  user_already_exists:"Ehhez az e-mail-címhez már tartozik fiók."
};
function render(){
  const signed=cloud.signedIn, group=dashboard?.group;
  show("cloud-unconfigured",!cloud.configured);
  show("cloud-auth",cloud.configured&&!signed&&!recovery);
  show("cloud-recovery",cloud.configured&&!!recovery);
  show("cloud-account",signed);
  show("cloud-name-form",signed&&!!dashboard);
  show("cloud-no-group",signed&&!!dashboard&&!group);
  show("cloud-group",signed&&!!group);
  show("cloud-leave",signed&&!!group&&!group.is_owner);
  $("cloud-badge").textContent=!cloud.configured?"Nincs csatlakoztatva":signed?"Bejelentkezve":"Fiók szükséges";
  $("cloud-badge").classList.toggle("connected",signed);
  $("cloud-account-email").textContent=cloud.session?.email||"";
  if(!dashboard)return;
  $("cloud-name").value=dashboard.name;
  if(!group)return;
  $("cloud-group-title").textContent=group.name;
  $("cloud-member-count").textContent=group.members.length+" fő";
  $("cloud-members").replaceChildren();
  for(const [i,member] of group.members.entries()){
    const row=document.createElement("div");row.className="member";
    const avatar=document.createElement("span");avatar.className="avatar "+(member.is_self?"self":"demo"+(i%3));
    avatar.textContent=member.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toLocaleUpperCase("hu-HU");
    const name=document.createElement("strong");name.textContent=member.name;
    const tag=document.createElement("span");tag.className="tag";tag.textContent=[member.is_self?"Te":"",member.is_owner?"Tulajdonos":""].filter(Boolean).join(" · ")||"Tag";
    row.append(avatar,name,tag);$("cloud-members").append(row);
  }
  show("cloud-invite",group.is_owner);show("cloud-leave",!group.is_owner);
  $("cloud-invite-code").value=group.invite_code||"";
  $("cloud-expiry").textContent=group.invite_expires_at?"Érvényes eddig: "+fmt.format(new Date(group.invite_expires_at)):"";
}
async function run(action,success=""){
  if(busy)return;
  busy=true;$("cloud-panel").setAttribute("aria-busy","true");
  for(const control of $("cloud-panel").querySelectorAll("button,input"))control.disabled=true;
  message("Kapcsolódás…");
  try{const result=await action();render();message(typeof result==="string"?result:success);}
  catch(e){
    if(!cloud.signedIn)dashboard=null;
    render();
    message(labels[e.code]||labels[e.message]||(e.status===404?"A szolgáltatás jelenleg nem elérhető.":"A felhős művelet nem sikerült. Próbáld újra."),true);
  }
  finally{busy=false;$("cloud-panel").setAttribute("aria-busy","false");for(const control of $("cloud-panel").querySelectorAll("button,input"))control.disabled=false;window.dispatchEvent(new Event("gym-cloud-change"));}
}
async function load(){dashboard=await cloud.rpc("gym_dashboard");}
export function refreshCloudTeam(){if(cloud.signedIn)run(load);else{dashboard=null;render();}}
export function setupCloudTeam(){
  const callback=new URLSearchParams(location.hash.slice(1));
  recovery=recoveryToken(location.hash);
  if(recovery){cloud.clearSession();dashboard=null;}
  render();
  if(callback.has("access_token")||callback.has("error_code")||callback.has("error")){
    history.replaceState(null,"",location.pathname+location.search);
    if(recovery)message("Adj meg egy új, legalább 8 karakteres jelszót.");
    else if(callback.has("error_code")||callback.has("error"))message("A link érvénytelen vagy lejárt. Kérj új linket vagy jelentkezz be.",true);
    else message("E-mail-cím megerősítve. Jelentkezz be a fiókodba.");
  }
  $("cloud-forgot").onclick=()=>{
    const email=$("cloud-email");if(!email.reportValidity())return;
    run(async()=>{await cloud.requestPasswordReset(email.value.trim(),new URL("./",location.href).href);},"Ha létezik ilyen fiók, elküldtük a jelszó-visszaállító linket e-mailben.");
  };
  $("cloud-recovery").onsubmit=e=>{
    e.preventDefault();const password=$("cloud-new-password").value;
    if(password!==$("cloud-repeat-password").value){message("A két jelszó nem egyezik.",true);return;}
    run(async()=>{
      try{await cloud.resetPassword(recovery,password);}
      catch(error){if(error.status===401||error.status===403){recovery=null;$("cloud-new-password").value="";$("cloud-repeat-password").value="";return "A link lejárt. Kérj új jelszó-visszaállító linket.";}throw error;}
      recovery=null;$("cloud-new-password").value="";$("cloud-repeat-password").value="";
      return "Jelszó megváltoztatva. Jelentkezz be az új jelszavaddal.";
    });
  };
  $("cloud-recovery-cancel").onclick=()=>{recovery=null;$("cloud-new-password").value="";$("cloud-repeat-password").value="";render();message("");};
  $("cloud-auth").onsubmit=e=>{e.preventDefault();run(async()=>{await cloud.signIn($("cloud-email").value.trim(),$("cloud-password").value);$("cloud-password").value="";await load();},"Sikeres bejelentkezés.");};
  $("cloud-signup").onclick=()=>{
    if(!$("cloud-auth").reportValidity())return;
    run(async()=>{
      const signed=await cloud.signUp($("cloud-email").value.trim(),$("cloud-password").value,new URL("./",location.href).href);
      $("cloud-password").value="";
      if(signed){await load();return "Fiók létrehozva.";}
      return "Ha a regisztráció sikerült, ellenőrizd az e-mailjeidet, erősítsd meg a címedet, majd jelentkezz be.";
    });
  };
  $("cloud-logout").onclick=()=>run(async()=>{try{await removeDevice(cloud).catch(()=>{});await cloud.signOut();}catch{return "Helyi kijelentkezés megtörtént; a szerver nem volt elérhető.";}finally{cloud.clearSession();dashboard=null;}},"Kijelentkeztél.");
  $("cloud-name-form").onsubmit=e=>{e.preventDefault();run(async()=>{dashboard=await cloud.rpc("gym_set_name",{p_name:$("cloud-name").value.trim()});},"Név mentve.");};
  $("cloud-create-form").onsubmit=e=>{e.preventDefault();run(async()=>{dashboard=await cloud.rpc("gym_create_group",{p_name:$("cloud-group-name").value.trim()});$("cloud-group-name").value="";},"Csoport létrehozva.");};
  $("cloud-join-form").onsubmit=e=>{e.preventDefault();const code=normalizeInvite($("cloud-code").value);if(!code){message(labels.INVALID_INVITE,true);return;}run(async()=>{dashboard=await cloud.rpc("gym_join_group",{p_code:code});$("cloud-code").value="";},"Csatlakoztál a csoporthoz.");};
  $("cloud-refresh").onclick=()=>run(load,"Csoportadatok frissítve.");
  $("cloud-copy").onclick=async()=>{try{await navigator.clipboard.writeText($("cloud-invite-code").value);message("Meghívókód másolva.");}catch{$("cloud-invite-code").select();message("Másold ki a kijelölt kódot.");}};
  $("cloud-rotate").onclick=()=>{if(confirm("A korábbi meghívókód érvénytelenné válik. Készítünk újat?"))run(async()=>{dashboard=await cloud.rpc("gym_rotate_invite");},"Új meghívókód elkészült.");};
  $("cloud-leave").onclick=()=>{if(confirm("Biztosan kilépsz ebből a csoportból?"))run(async()=>{dashboard=await cloud.rpc("gym_leave_group");},"Kiléptél a csoportból.");};
}

