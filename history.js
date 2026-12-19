import {dateKey,addDays,weekStart} from './model.js';

export function attendanceRows(snapshot,workout){
  const votes=(snapshot?.attendance||[]).filter(a=>a.day===workout.day&&a.hour===workout.hour);
  return (snapshot?.members||[]).map(member=>({member,status:votes.find(a=>a.user_id===member.id)?.attending??null}));
}
export function parseDate(day){const [y,m,d]=day.split('-').map(Number);return new Date(y,m-1,d,12);}

export function historyStats(data,memberId=null){
  const today=parseDate(data.today),week=weekStart(today),weekKey=dateKey(week),month=data.today.slice(0,7);
  const workouts=data.workouts.filter(w=>!w.cancelled&&attendanceRows(data,w).some(r=>r.status===true&&(!memberId||r.member.id===memberId)));
  const completedWeeks=workouts.filter(w=>w.day>=dateKey(addDays(week,-28))&&w.day<weekKey);
  const active=new Set(workouts.map(w=>dateKey(weekStart(parseDate(w.day)))));
  let cursor=active.has(weekKey)?week:addDays(week,-7),streak=0;
  while(active.has(dateKey(cursor))){streak++;cursor=addDays(cursor,-7);}
  const monthly=workouts.filter(w=>w.day.startsWith(month));
  const shared=monthly.filter(w=>attendanceRows(data,w).filter(r=>r.status===true).length>=2).length;
  return {monthly:monthly.length,weekly:workouts.filter(w=>w.day>=weekKey).length,average:completedWeeks.length/4,shared,streak};
}
