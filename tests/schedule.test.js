import test from "node:test";
import assert from "node:assert/strict";
import {slotMembers,hasWorkout,canManageWorkout,sharedRanking,ownAvailability,slotPayload,ScheduleRealtime,TRAINING_TYPES,dailyTraining,leadingTrainingTypes} from "../schedule.js";
const start=new Date(2026,11,14,12), monday=start, tuesday=new Date(2026,11,15,12);
const snapshot={
  group_id:"group",self_id:"a",is_owner:true,
  members:[{id:"a",name:"Tomi"},{id:"b",name:"Tomi"},{id:"c",name:"Dani"}],
  availability:[{day:"2026-12-14",hour:18,user_id:"a"},{day:"2026-12-14",hour:18,user_id:"b"},
    {day:"2026-12-15",hour:19,user_id:"c"},{day:"2026-12-14",hour:8,user_id:"a"}],
  workouts:[{day:"2026-12-14",hour:18}]
};
test("Leading daily training votes handle ties, no votes, duplicate records and separate days",()=>{
  const vote=(user_id,type,day="2026-12-14")=>({day,user_id,type});
  const snap={...snapshot,training_preferences:[vote("a","push"),vote("a","push"),vote("b","push"),vote("a","chest"),vote("c","chest"),vote("b","pull"),vote("outsider","pull"),vote("a","legs","2026-12-15")]};
  assert.deepEqual(leadingTrainingTypes(snap,monday),[{type:"push",label:"Push",count:2},{type:"chest",label:"Mell",count:2}]);
  assert.deepEqual(leadingTrainingTypes(snap,tuesday),[{type:"legs",label:"Láb",count:1}]);
  assert.deepEqual(leadingTrainingTypes(snap,new Date(2026,11,16,12)),[]);
  assert.deepEqual(leadingTrainingTypes(snapshot,monday),[]);
});
test("Daily training shows multiple types per member and separates dates and member IDs",()=>{
  const votes=[{day:"2026-12-14",user_id:"a",type:"chest"},{day:"2026-12-14",user_id:"a",type:"push"},{day:"2026-12-14",user_id:"b",type:"pull"},{day:"2026-12-15",user_id:"a",type:"legs"},{day:"2026-12-14",user_id:"outsider",type:"back"},{day:"2026-12-14",user_id:"a",type:"invalid"}];
  const snap={...snapshot,training_preferences:votes};
  assert.deepEqual(Object.values(TRAINING_TYPES),["Push","Pull","Láb","Mell","Hát","Váll","Bicepsz","Tricepsz"]);
  assert.deepEqual(dailyTraining(snap,monday).map(r=>[r.member.id,r.types]),[["a",["push","chest"]],["b",["pull"]],["c",[]]]);
  assert.deepEqual(dailyTraining(snap,tuesday).map(r=>r.types),[["legs"],[],[]]);
  assert.deepEqual(dailyTraining(snap,new Date(2026,11,16,12)).map(r=>r.types),[[],[],[]]);
  assert.deepEqual(dailyTraining(snap,monday)[0].types,["push","chest"]);
  assert.deepEqual(dailyTraining({...snap,training_preferences:votes.filter(v=>v.type!=="push")},monday)[0].types,["chest"]);
  assert.deepEqual(dailyTraining(snapshot,monday).map(r=>r.types),[[],[],[]]);
});
test("Shared slots count real members, including duplicate display names",()=>{
  assert.deepEqual(slotMembers(snapshot,monday,18).map(m=>m.id),["a","b"]);
  assert.deepEqual(slotMembers(snapshot,monday,20),[]);
  assert.deepEqual(ownAvailability(snapshot),{"2026-12-14T18:00":true,"2026-12-14T08:00":true});
  assert.deepEqual(ownAvailability(null),{});
  assert.equal(hasWorkout(snapshot,monday,18),true);
  assert.equal(hasWorkout(snapshot,tuesday,18),false);
});
test("Shared ranking excludes past slots and includes confirmation",()=>{
  const result=sharedRanking(snapshot,start,new Date(2026,11,14,12));
  assert.deepEqual(result.map(x=>[x.hour,x.count,x.confirmed]),[[18,2,true],[19,1,false]]);
  assert.deepEqual(sharedRanking(null,start),[]);
  assert.deepEqual(slotPayload(snapshot,tuesday,19),{p_group:"group",p_day:"2026-12-15",p_hour:19});
});
test("Half-hour slots keep distinct availability, rankings and workout times",()=>{
  const snap={...snapshot,availability:[...snapshot.availability,{day:"2026-12-14",hour:18.5,user_id:"a"}],workouts:[...snapshot.workouts,{day:"2026-12-14",hour:18.5}]};
  assert.deepEqual(slotMembers(snap,monday,18.5).map(m=>m.id),["a"]);
  assert.equal(ownAvailability(snap)["2026-12-14T18:30"],true);
  assert.equal(hasWorkout(snap,monday,18.5),true);
  assert.equal(canManageWorkout(snap,monday,18.5,new Date(2026,11,14,18,15)),true);
  assert.equal(canManageWorkout(snap,monday,18.5,new Date(2026,11,14,18,30)),false);
  assert.ok(sharedRanking(snap,start,new Date(2026,11,14,18,15)).some(item=>item.hour===18.5));
  assert.deepEqual(slotPayload(snap,monday,18.5),{p_group:"group",p_day:"2026-12-14",p_hour:18.5});
});
test("Any current member may confirm or cancel a future workout, not an outsider",()=>{
  const now=new Date(2026,11,14,12);
  const member={...snapshot,self_id:"b",is_owner:false};
  assert.equal(canManageWorkout(snapshot,monday,18,now),true);
  assert.equal(canManageWorkout(member,monday,18,now),true);
  assert.equal(canManageWorkout({...member,availability:[]},monday,18,now),true);
  assert.equal(canManageWorkout({...member,self_id:"outsider"},monday,18,now),false);
  assert.equal(canManageWorkout(null,monday,18,now),false);
  assert.equal(canManageWorkout(member,monday,8,now),false);
  assert.equal(canManageWorkout(member,monday,20,now),false);
});
test("Realtime only subscribes to group invalidations and reconnects with refreshed token",()=>{
  const sockets=[],notices=[],statuses=[];
  class Socket {
    constructor(url){this.url=url;this.readyState=0;this.sent=[];sockets.push(this);}
    send(data){this.sent.push(JSON.parse(data));}
    open(){this.readyState=1;this.onopen();}
    receive(message){this.onmessage({data:JSON.stringify(message)});}
    close(){this.readyState=3;this.onclose?.();}
  }
  const cloud={base:"https://test.supabase.co",config:{publishableKey:"sb_publishable_test"},session:{access_token:"jwt"}};
  const rt=new ScheduleRealtime(cloud,{Socket,onChange:()=>notices.push(1),onStatus:s=>statuses.push(s)});
  try{
    rt.connect("group");const ws=sockets[0];ws.open();
    assert.match(ws.url,/^wss:\/\/test.supabase.co\/realtime\/v1\/websocket/);
    assert.ok(!ws.url.includes("jwt"));
    const join=ws.sent[0];
    assert.equal(join.payload.access_token,"jwt");
    assert.deepEqual(join.payload.config.postgres_changes,[{event:"UPDATE",schema:"public",table:"gym_schedule_changes",filter:"group_id=eq.group"}]);
    ws.receive({topic:join.topic,event:"phx_reply",ref:join.ref,payload:{status:"ok"}});
    assert.equal(rt.live,true);
    ws.receive({topic:join.topic,event:"postgres_changes"});
    ws.receive({topic:"other",event:"postgres_changes"});
    assert.equal(notices.length,2);
    rt.connect("group");assert.equal(sockets.length,1);
    cloud.session.access_token="new-jwt";rt.connect("group");
    assert.equal(ws.readyState,3);assert.equal(sockets.length,2);
    sockets[1].open();assert.equal(sockets[1].sent[0].payload.access_token,"new-jwt");
    sockets[1].receive({topic:join.topic,event:"system",payload:{status:"error"}});
    assert.equal(rt.live,false);assert.equal(rt.ws,null);
  }finally{rt.stop();}
});
import {nextWorkout,overviewReader} from '../schedule.js';
test('next workout spans weeks and ignores cancelled and past slots',()=>{
 const now=new Date(2027,0,3,18,0);
 const upcoming={day:'2027-01-04',hour:6};
 const workouts=[{day:'2027-01-03',hour:17},{day:'2027-01-03',hour:19,cancelled:true}];
 assert.equal(nextWorkout({workouts,upcoming},now),upcoming);
 assert.equal(nextWorkout({workouts},now),undefined);
});
test('old installations use the weekly schedule only for absent RPCs',async()=>{
 const calls=[];
 const read=overviewReader({rpc:async name=>{calls.push(name);if(name==='gym_overview')throw {code:'PGRST202'};return {};}});
 await read('2027-01-04');await read('2027-01-04');
 assert.deepEqual(calls,['gym_overview','gym_schedule','gym_schedule']);
});
