const phases = ['Mappatura','Prima ripetizione','Seconda ripetizione'];
function dateKey(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
function shift(day, count) {
  const d = new Date(day+'T12:00:00');
  d.setDate(d.getDate()+count);
  return dateKey(d);
}
function capacity(s,day) {
  const weekday = new Date(day+'T12:00:00').getDay();
  const slots = s.busy.filter(b => b.day===day || (b.weekly && b.day<=day && new Date(b.day+'T12:00:00').getDay()===weekday))
    .map(b=>[b.start,b.end]).sort((a,b)=>a[0]-b[0]);
  let used=0, end=0;
  for(const [a,b] of slots){used+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);}
  return Math.max(0,s.hours[weekday]-used);
}
function plan(s,today) {
  const load={};
  let unplaced=0;
  for(const exam of s.exams) for(const lesson of exam.lessons){
    lesson.tasks.forEach((task,phase)=>{if(task.done&&task.day>=today)load[task.day]=(load[task.day]||0)+exam.minutes[phase];});
  }
  for(const exam of [...s.exams].sort((a,b)=>a.day.localeCompare(b.day))) {
    for(const lesson of exam.lessons) for(const task of lesson.tasks) if(!task.done) task.day='';
    for(let phase=0;phase<3;phase++) for(const lesson of exam.lessons){
      const task=lesson.tasks[phase], before=lesson.tasks[phase-1];
      if(task.done)continue;
      if(before && !before.done && !before.day){unplaced++;continue;}
      let day=before && before.day>today && !before.done ? before.day : today;
      while(day<exam.day && (load[day]||0)+exam.minutes[phase]>capacity(s,day)) day=shift(day,1);
      if(day>=exam.day){unplaced++;continue;}
      task.day=day;
      load[day]=(load[day]||0)+exam.minutes[phase];
    }
  }
  return unplaced;
}
function timeByDay(sessions) {
  const totals={};
  for(const session of sessions) for(const [start,end] of session.parts){
    let t=start;
    while(t<end){
      const key=dateKey(new Date(t));
      const boundary=new Date(shift(key,1)+'T00:00:00').getTime();
      const cut=Math.min(boundary,end);
      totals[key]=(totals[key]||0)+cut-t;
      t=cut;
    }
  }
  return totals;
}
if(typeof module!=='undefined')module.exports={dateKey,shift,capacity,plan,timeByDay};
