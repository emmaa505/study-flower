const phases = ['Mappatura','Prima ripetizione','Seconda ripetizione'];
function dateKey(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
function shift(day, count) {
  const d = new Date(day+'T12:00:00');
  d.setDate(d.getDate()+count);
  return dateKey(d);
}
function occupied(s,day) {
  const weekday = new Date(day+'T12:00:00').getDay();
  const slots = s.busy.filter(b => b.day===day || (b.weekly && b.day<=day && new Date(b.day+'T12:00:00').getDay()===weekday))
    .map(b=>[b.start,b.end]).sort((a,b)=>a[0]-b[0]);
  let used=0, end=0;
  for(const [a,b] of slots){used+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);}
  return used;
}
function capacity(s,day,extra=0) {
  const weekday = new Date(day+'T12:00:00').getDay();
  const target = s.dailyMinutes ?? 120;
  const override = s.weekdayMinutes?.[weekday];
  const aim = override == null ? target : Math.min(target,override);
  if (!aim) return 0;
  const free = 1440 - occupied(s,day);
  return Math.min(free,aim+extra);
}
const repeatLimit = 5;

function studyBatches(exams) {
  const subjects = [];
  const maps = [];
  for (const e of [...exams].sort((a,b) => a.day.localeCompare(b.day))) {
    const bySubject = new Map();
    for (const l of e.lessons) {
      const subject = l.title.match(/^(.+?)\s+\d+$/u)?.[1] ?? e.name;
      if (!bySubject.has(subject)) bySubject.set(subject, []);
      bySubject.get(subject).push({e,l});
      maps.push({e,l,t:l.tasks[0],i:0});
    }
    subjects.push(...bySubject.values());
  }
  return [maps, ...[1,2].flatMap(i => subjects.map(group =>
    group.map(({e,l}) => ({e,l,t:l.tasks[i],i}))
  ))];
}

function schedule(s, today, extra) {
  const days = new Map();
  const available = day => {
    if (!days.has(day)) days.set(day, capacity(s,day,extra));
    return days.get(day);
  };
  const load = {};
  const repeats = {};
  let unplaced = 0;
  for (const exam of s.exams) for (const lesson of exam.lessons) {
    lesson.tasks.forEach((task, phase) => {
      if (!task.done) task.day = '';
      if (!task.done || task.day < today) return;
      load[task.day] = (load[task.day] || 0) + exam.minutes[phase];
      if (phase > 0) repeats[task.day] = (repeats[task.day] || 0) + 1;
    });
  }
  let earliest = today;
  let previousBatchFits = true;
  for (const batch of studyBatches(s.exams)) {
    let last = earliest;
    let batchFits = previousBatchFits;
    for (const {e,t,i} of batch) {
      if (t.done) continue;
      let day = earliest;
      const fits = d => (load[d] || 0) + e.minutes[i] <= available(d)
        && (i === 0 || (repeats[d] || 0) < repeatLimit);
      if (previousBatchFits) while (day < e.day && !fits(day)) day = shift(day, 1);
      if (!previousBatchFits || day >= e.day) {
        unplaced++;
        batchFits = false;
        continue;
      }
      t.day = day;
      if (day > last) last = day;
      load[day] = (load[day] || 0) + e.minutes[i];
      if (i > 0) repeats[day] = (repeats[day] || 0) + 1;
    }
    earliest = last;
    previousBatchFits = batchFits;
  }
  return unplaced;
}

function plan(s,today) {
  const baseline = schedule(s,today,0);
  const ceiling = s.extraMinutes ?? 30;
  if (!baseline || !ceiling) return baseline;
  const withExtra = schedule(s,today,ceiling);
  if (withExtra >= baseline) return schedule(s,today,0);
  for (let extra=5; extra<ceiling; extra+=5) {
    const missed = schedule(s,today,extra);
    if (missed <= withExtra) return missed;
  }
  return schedule(s,today,ceiling);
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
if(typeof module!=='undefined')module.exports={dateKey,shift,capacity,plan,timeByDay,studyBatches};
