import test from 'node:test';
import assert from 'node:assert/strict';
import {attendanceRows,historyStats} from '../history.js';
import {readFile} from 'node:fs/promises';
const members=[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}];
const w=(day,hour=18,cancelled=false)=>({day,hour,cancelled});
const a=(day,user_id,attending=true,hour=18)=>({day,hour,user_id,attending});
test('Attendance is independent of availability and distinguishes absence from no response and half-hour slots',()=>{
  const data={members,availability:[a('2026-12-19','c')],attendance:[a('2026-12-19','a'),a('2026-12-19','b',false),a('2026-12-19','c',true,18.5)]};
  assert.deepEqual(attendanceRows(data,w('2026-12-19')).map(x=>x.status),[true,false,null]);
  assert.deepEqual(attendanceRows(data,w('2026-12-19',18.5)).map(x=>x.status),[null,null,true]);
});
test('Stats exclude cancelled workouts and declined attendance, count shared sessions and active weeks',()=>{
  const data={today:'2026-12-19',members,workouts:[w('2026-12-19'),w('2026-12-16'),w('2026-12-10'),w('2026-12-03'),w('2026-12-02',18,true)],attendance:[a('2026-12-19','a'),a('2026-12-19','b'),a('2026-12-16','b'),a('2026-12-16','a',false),a('2026-12-10','a'),a('2026-12-03','a'),a('2026-12-02','a')]};
  assert.deepEqual(historyStats(data,'a'),{monthly:3,weekly:1,average:.5,shared:1,streak:3});
  assert.deepEqual(historyStats(data),{monthly:4,weekly:2,average:.5,shared:1,streak:3});
  assert.deepEqual(historyStats(data,'c'),{monthly:0,weekly:0,average:0,shared:0,streak:0});
});
test('A week in progress does not break the streak prematurely',()=>{
  assert.equal(historyStats({today:'2026-12-19',members,workouts:[w('2026-12-10')],attendance:[a('2026-12-10','a')]},'a').streak,1);
});
test('Migration retains member authorization and attendance-based reminder checks',async()=>{
  const sql=await readFile(new URL('../supabase/sprint7.sql',import.meta.url),'utf8');
  assert.match(sql,/foreign key \(group_id,day,hour\) references public.gym_workouts/);
  assert.match(sql,/where user_id=uid and group_id=p_group for update/);
  assert.match(sql,/where not w.attendance_seeded/);
  assert.match(sql,/a.user_id=d.user_id and a.attending/);
  assert.match(sql,/grant execute on function public.gym_push_claim\(\) to service_role/);
});
