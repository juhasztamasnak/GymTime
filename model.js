export const STORAGE_KEY = "gymtime.v1";
export const HOURS = [...Array.from({length:11}, (_,i) => i+6), ...Array.from({length:9}, (_,i) => 17+i/2)];
export const DEMO_MEMBERS = [{name:"Ádám",initials:"Á",style:"demo0"},{name:"Balázs",initials:"B",style:"demo1"},{name:"Dani",initials:"D",style:"demo2"}];
export function dateKey(date) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}
export function addDays(date, count) {
  const d = new Date(date.getFullYear(),date.getMonth(),date.getDate(),12);
  d.setDate(d.getDate()+count); return d;
}
export function weekStart(date) { return addDays(date,-((date.getDay()+6)%7)); }
export function timeLabel(hour) { return String(Math.floor(hour)).padStart(2,"0")+":"+String((hour%1)*60).padStart(2,"0"); }
export function slotKey(date,hour) { return dateKey(date)+"T"+timeLabel(hour); }
export function normalizeState(raw) {
  const defaults={name:"Én",availability:{}};
  if (!raw || typeof raw!=="object") return defaults;
  const name=typeof raw.name==="string" ? raw.name.trim().slice(0,32) : "";
  const availability={};
  if (raw.availability && typeof raw.availability==="object")
    for (const [k,v] of Object.entries(raw.availability)) if (v===true && /^\d{4}-\d{2}-\d{2}T(?:(?:0[6-9]|1\d|2[01]):00|(?:1[7-9]|20):30)$/.test(k)) availability[k]=true;
  return {name:name||defaults.name,availability};
}
export function toggleAvailability(state,date,hour) {
  if (!HOURS.includes(hour)) return state;
  const key=slotKey(date,hour), availability={...state.availability};
  if (availability[key]) delete availability[key]; else availability[key]=true;
  return {...state,availability};
}
export function demoMembers(date,hour) {
  const day=date.getDay(), seed=date.getDate()+date.getMonth()*11+date.getFullYear();
  if (hour<8 || (hour>10 && hour<16) || hour>20) return [];
  return DEMO_MEMBERS.filter((_,i)=>((seed+day*2+hour*(i+3)+i*7)%7)<(hour>=17&&hour<=19?5:2));
}
export function rankedSlots(state,start,now=new Date()) {
  const result=[];
  for(let i=0;i<7;i++) {
    const date=addDays(start,i);
    for(const hour of HOURS) {
      if (isPast(date,hour,now)) continue;
      const count=demoMembers(date,hour).length+Number(Boolean(state.availability[slotKey(date,hour)]));
      if(count) result.push({date,hour,count});
    }
  }
  return result.sort((a,b)=>b.count-a.count || a.date-b.date || a.hour-b.hour).slice(0,5);
}
export function isPast(date,hour,now=new Date()) {
  const dt=new Date(date);dt.setHours(Math.floor(hour),(hour%1)*60,0,0);return dt<=now;
}

