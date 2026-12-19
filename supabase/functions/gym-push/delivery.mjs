export function allowedEndpoint(value) {
  if(typeof value!=="string"||value.length>2048||/\s|#/.test(value))return false;
  try{
    const url=new URL(value);
    return url.protocol==="https:"&&!url.port&&!url.username&&!url.password&&url.pathname!=="/"&&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?web\.push\.apple\.com|([a-z0-9-]+\.)?notify\.windows\.com)$/.test(url.hostname);
  }catch{return false;}
}
export function notificationPayload(job){
  const hour=String(Math.floor(Number(job.hour))).padStart(2,"0")+":"+(Number(job.hour)%1?"30":"00");
  const date=String(job.day??"").replaceAll("-",".")+". "+hour;
  const messages={confirmed:["Új közös edzés!",`${date} – véglegesített időpont.`],cancelled:["Elmarad az edzés",`${date} – az időpontot visszavonták.`],attendance:["Változott a részvétel",`${date} - ellenőrizd az edzés résztvevőit.`],reminder:["Hamarosan edzés!",`${date} – ne felejtsd el a közös edzést.`],weekly:["Tervezzük meg a következő hetet!","Jelöld be, mikor érsz rá edzeni."],test:["GymTime tesztértesítés","Az értesítések működnek."]};
  const [title,body]=messages[job.kind]??["GymTime","Új értesítés érkezett."];
  return {title,body,tag:"gymtime-"+job.id};
}
export function classifyPushError(error){
  const status=Number(error?.statusCode);
  if(status===404||status===410)return "gone";
  if(status===429||status>=500||!status)return "retry";
  return "failed";
}
