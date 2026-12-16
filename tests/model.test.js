import test from "node:test";
import assert from "node:assert/strict";
import {dateKey,addDays,weekStart,slotKey,toggleAvailability,normalizeState,rankedSlots,demoMembers,HOURS,isPast} from "../model.js";
const date=new Date(2026,11,16,12);
test("Monday-based week and local calendar dates",()=>{assert.equal(dateKey(weekStart(date)),"2026-12-14");assert.equal(dateKey(addDays(date,16)),"2027-01-01");});
test("Toggle is immutable and reversible",()=>{const state=normalizeState(null),updated=toggleAvailability(state,date,18);assert.equal(updated.availability[slotKey(date,18)],true);assert.deepEqual(state.availability,{});assert.deepEqual(toggleAvailability(updated,date,18),state);});
test("Slots outside supported hours ignored",()=>{const s=normalizeState(null);assert.equal(toggleAvailability(s,date,23),s);assert.equal(HOURS.length,16);});
test("State round-trip and corruption recovery",()=>{const s=normalizeState({name:" Tomi ",availability:{"2026-12-16T18:00":true,bad:true,"2026-12-16T19:00":false}});assert.deepEqual(s,{name:"Tomi",availability:{"2026-12-16T18:00":true}});assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(s))),s);assert.equal(normalizeState(null).name,"Én");});
test("Ranking limited to future, sorted, group size safe",()=>{const start=weekStart(date),now=new Date(2026,11,16,15);const state=toggleAvailability(normalizeState(null),date,18);const ranked=rankedSlots(state,start,now);assert.ok(ranked.length>0&&ranked.length<=5);assert.ok(ranked.every(item=>!isPast(item.date,item.hour,now)&&item.count<=4));assert.deepEqual(ranked.map(x=>x.count),ranked.map(x=>x.count).sort((a,b)=>b-a));});
test("Demo deterministic and cannot exceed three members",()=>{assert.deepEqual(demoMembers(date,18),demoMembers(date,18));assert.ok(demoMembers(date,18).length<=3);});
test("Past slots checked with local time",()=>{assert.equal(isPast(date,18,new Date(2026,11,16,17)),false);assert.equal(isPast(date,18,new Date(2026,11,16,18)),true);});

