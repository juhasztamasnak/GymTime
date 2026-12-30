import {HOURS,dateKey,addDays,isPast,timeLabel} from "./model.js";

export const TRAINING_TYPES=Object.freeze({push:"Push",pull:"Pull",legs:"Láb",chest:"Mell",back:"Hát",shoulders:"Váll",biceps:"Bicepsz",triceps:"Tricepsz"});

export function dailyTraining(snapshot,date){
  const votes=(snapshot?.training_preferences||[]).filter(v=>v.day===dateKey(date));
  return (snapshot?.members||[]).map(member=>({member,types:Object.keys(TRAINING_TYPES).filter(type=>votes.some(v=>v.user_id===member.id&&v.type===type))}));
}

export function leadingTrainingTypes(snapshot,date){
  const rows=dailyTraining(snapshot,date);
  const counts=Object.entries(TRAINING_TYPES).map(([type,label])=>({type,label,count:rows.filter(row=>row.types.includes(type)).length}));
  const highest=Math.max(0,...counts.map(item=>item.count));
  return highest?counts.filter(item=>item.count===highest):[];
}

export function slotMembers(snapshot,date,hour){
  if(!snapshot)return [];
  const ids=new Set(snapshot.availability.filter(a=>a.day===dateKey(date)&&a.hour===hour).map(a=>a.user_id));
  return snapshot.members.filter(m=>ids.has(m.id));
}
export function hasWorkout(snapshot,date,hour){
  return Boolean(snapshot?.workouts.some(w=>w.day===dateKey(date)&&w.hour===hour));
}
export function canManageWorkout(snapshot,date,hour,now=new Date()){
  return Boolean(snapshot?.members.some(m=>m.id===snapshot.self_id)
    && !isPast(date,hour,now)
    && (slotMembers(snapshot,date,hour).length||hasWorkout(snapshot,date,hour)));
}
export function sharedRanking(snapshot,start,now=new Date(),limit=5){
  if(!snapshot)return [];
  const result=[];
  for(let i=0;i<7;i++){
    const date=addDays(start,i);
    for(const hour of HOURS){
      if(isPast(date,hour,now))continue;
      const count=slotMembers(snapshot,date,hour).length;
      if(count)result.push({date,hour,count,confirmed:hasWorkout(snapshot,date,hour)});
    }
  }
  return result.sort((a,b)=>b.count-a.count||a.date-b.date||a.hour-b.hour).slice(0,limit);
}
export function ownAvailability(snapshot){
  return Object.fromEntries((snapshot?.availability||[]).filter(a=>a.user_id===snapshot.self_id)
    .map(a=>[a.day+"T"+timeLabel(a.hour),true]));
}
export function slotPayload(snapshot,date,hour){
  return {p_group:snapshot.group_id,p_day:dateKey(date),p_hour:hour};
}

// Only an invalidation notice arrives over the socket. All actual data comes
// from an authenticated RPC. Periodic refresh in the UI covers missed messages.
export class ScheduleRealtime {
  constructor(cloud,{onChange,onStatus=()=>{},Socket=globalThis.WebSocket}){
    this.cloud=cloud;this.onChange=onChange;this.onStatus=onStatus;this.Socket=Socket;
    this.group=null;this.ws=null;this.timer=null;this.sequence=0;this.live=false;
  }
  connect(group){
    if(!group||!this.Socket||!this.cloud.session){this.stop();return;}
    const token=this.cloud.session.access_token;
    if(this.group===group&&this.ws&&this.token===token)return;
    this.stop();this.group=group;this.token=token;
    const topic="realtime:gym-schedule-"+group;
    const url=this.cloud.base.replace(/^https:/,"wss:")+"/realtime/v1/websocket?vsn=1.0.0&apikey="+encodeURIComponent(this.cloud.config.publishableKey);
    let ws;
    try{ws=new this.Socket(url);}catch{return;}
    this.ws=ws;
    const send=(event,payload,target=topic,joinRef=this.joinRef)=>{
      if(ws.readyState!==1)return null;
      const ref=String(++this.sequence);
      ws.send(JSON.stringify({topic:target,event,payload,ref,join_ref:joinRef}));
      return ref;
    };
    ws.onopen=()=>{
      if(this.ws!==ws)return;
      this.joinRef=String(this.sequence+1);
      send("phx_join",{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[
        {event:"UPDATE",schema:"public",table:"gym_schedule_changes",filter:"group_id=eq."+group}
      ],private:false},access_token:token});
      let heartbeat=null;
      this.timer=setInterval(()=>{
        if(heartbeat){ws.close();return;}
        heartbeat=send("heartbeat",{},"phoenix",null);
      },20000);
      ws.onmessage=e=>{
        if(this.ws!==ws)return;
        let m;try{m=JSON.parse(e.data);}catch{return;}
        if(m.topic==="phoenix"&&m.ref===heartbeat){heartbeat=null;return;}
        if(m.topic!==topic)return;
        if(m.event==="phx_reply"&&m.ref===this.joinRef){
          if(m.payload?.status==="ok"){this.live=true;this.onStatus(true);this.onChange();}
          else ws.close();
        }
        if(m.event==="postgres_changes")this.onChange();
        if(m.event==="phx_error"||m.event==="phx_close"||(m.event==="system"&&m.payload?.status==="error"))ws.close();
      };
    };
    ws.onerror=()=>ws.close();
    ws.onclose=()=>{if(this.ws===ws){this.ws=null;clearInterval(this.timer);this.timer=null;this.live=false;this.onStatus(false);}};
  }
  stop(){
    const ws=this.ws;this.ws=null;this.group=null;clearInterval(this.timer);this.timer=null;this.live=false;
    if(ws&&ws.readyState<2)ws.close();
    this.onStatus(false);
  }
}

// Background verification is independent of user actions and socket heartbeats.
export function refreshClock({enabled, refresh, setTimer=setTimeout, cancelTimer=clearTimeout}) {
  let timer, failures=0, live=false;
  function schedule(){
    cancelTimer(timer);
    timer=undefined;
    if(!enabled())return;
    const delay=failures ? Math.min(60000,5000 * 2**(failures-1)) : live ? 60000 : 10000;
    timer=setTimer(()=>{timer=undefined;if(enabled())refresh();},delay);
  }
  return {
    status(connected){live=connected;schedule();},
    completed(ok){failures=ok?0:Math.min(5,failures+1);schedule();},
    reset(){cancelTimer(timer);timer=undefined;failures=0;live=false;},
    wake(){cancelTimer(timer);timer=undefined;if(enabled())refresh();}
  };
}

export function nextWorkout(data,now=new Date()){
  const pool=data.upcoming?[data.upcoming]:[];
  return pool.concat(data.workouts).filter(w=>!w.cancelled&&!isPast(new Date(w.day+"T12:00:00"),w.hour,now))
    .sort((a,b)=>a.day.localeCompare(b.day)||a.hour-b.hour)[0];
}

export function overviewReader(cloud){
  let legacy=false;
  return async week=>{
    if(!legacy){
      try{return await cloud.rpc("gym_overview",{p_week:week});}
      catch(e){if(e.code!=="PGRST202")throw e;legacy=true;}
    }
    return cloud.rpc("gym_schedule",{p_week:week});
  };
}
