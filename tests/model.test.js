import test from "node:test";
import assert from "node:assert/strict";
import {dateKey,addDays,weekStart,slotKey,timeLabel,toggleAvailability,normalizeState,rankedSlots,demoMembers,HOURS,isPast} from "../model.js";
const date=new Date(2026,11,16,12);
test("Monday-based week and local calendar dates",()=>{assert.equal(dateKey(weekStart(date)),"2026-12-14");assert.equal(dateKey(addDays(date,16)),"2027-01-01");});
test("Toggle is immutable and reversible",()=>{const state=normalizeState(null),updated=toggleAvailability(state,date,18);assert.equal(updated.availability[slotKey(date,18)],true);assert.deepEqual(state.availability,{});assert.deepEqual(toggleAvailability(updated,date,18),state);});
test("Slots outside supported hours ignored",()=>{const s=normalizeState(null);for(const hour of [5,16.5,17.25,21.5,23])assert.equal(toggleAvailability(s,date,hour),s);assert.equal(HOURS.length,20);});
test("Evening slots every half hour, preserving the existing closing time",()=>{
  assert.deepEqual(HOURS,[6,7,8,9,10,11,12,13,14,15,16,17,17.5,18,18.5,19,19.5,20,20.5,21]);
  assert.equal(timeLabel(17.5),"17:30");assert.equal(timeLabel(6),"06:00");
  const s=toggleAvailability(normalizeState(null),date,17.5);
  assert.equal(s.availability["2026-12-16T17:30"],true);
  assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(s))),s);
  assert.deepEqual(normalizeState({availability:{"2026-12-16T16:30":true,"2026-12-16T21:30":true}}).availability,{});
  assert.equal(isPast(date,17.5,new Date(2026,11,16,17,15)),false);
  assert.equal(isPast(date,17.5,new Date(2026,11,16,17,30)),true);
});
test("State round-trip and corruption recovery",()=>{const s=normalizeState({name:" Tomi ",availability:{"2026-12-16T18:00":true,bad:true,"2026-12-16T19:00":false}});assert.deepEqual(s,{name:"Tomi",availability:{"2026-12-16T18:00":true}});assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(s))),s);assert.equal(normalizeState(null).name,"Én");});
test("Ranking limited to future, sorted, group size safe",()=>{const start=weekStart(date),now=new Date(2026,11,16,15);const state=toggleAvailability(normalizeState(null),date,18);const ranked=rankedSlots(state,start,now);assert.ok(ranked.length>0&&ranked.length<=5);assert.ok(ranked.every(item=>!isPast(item.date,item.hour,now)&&item.count<=4));assert.deepEqual(ranked.map(x=>x.count),ranked.map(x=>x.count).sort((a,b)=>b-a));});
test("Demo deterministic and cannot exceed three members",()=>{assert.deepEqual(demoMembers(date,18),demoMembers(date,18));assert.ok(demoMembers(date,18).length<=3);});
test("Past slots checked with local time",()=>{assert.equal(isPast(date,18,new Date(2026,11,16,17)),false);assert.equal(isPast(date,18,new Date(2026,11,16,18)),true);});

