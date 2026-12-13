const $ = id=>document.getElementById(id);
const key='studio-in-fiore-v1';
const initial={exams:[],busy:[],dailyMinutes:null,weekdayMinutes:null,extraMinutes:30,sessions:[],run:null};
let s=JSON.parse(localStorage.getItem(key)||'null')||initial;
let tab='today', selectedExam='', agendaDay=dateKey(), statPeriod='week';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>crypto.randomUUID();
const format=(day,options={day:'numeric',month:'long'})=>new Date(day+'T12:00:00').toLocaleDateString('it-IT',options);
const duration=ms=>{const m=Math.floor(ms/60000);return m ? (m>=60 ? Math.floor(m/60)+' h '+(m%60)+' min' : m+' min') : (ms ? Math.floor(ms/1000)+' s':'0 min');};
const clockText=ms=>{const n=Math.floor(ms/1000);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');};
const all=()=>s.exams.flatMap(e=>e.lessons.flatMap(l=>l.tasks.map((t,i)=>({e,l,t,i}))));
const minutes=v=>{const [h,m]=v.split(':').map(Number);return h*60+m;};
const time=v=>[Math.floor(v/60),v%60].map(x=>String(x).padStart(2,'0')).join(':');
function save(){try{localStorage.setItem(key,JSON.stringify(s));return true;}catch{notice('Salvataggio sul dispositivo non riuscito. I dati sono ancora aperti in questa scheda.');return false;}}
function notice(message=''){$('notice').hidden=!message;$('notice').textContent=message;}
function progress(e){
 const total=e.lessons.length*3, done=e.lessons.reduce((n,l)=>n+l.tasks.filter(t=>t.done).length,0);
 return `<progress value="${done}" max="${total||1}" aria-label="Avanzamento"></progress><small>${done} di ${total} attività completate</small>`;
}
function examOptions(selected){return s.exams.map(e=>`<option value="${e.id}" ${e.id===selected?'selected':''}>${esc(e.name)}</option>`).join('');}
function updateClock(){
 const run=s.run;
 const ms=run ? run.parts.reduce((n,[a,b])=>n+b-a,0)+(run.start===null?0:Date.now()-run.start):0;
 $('clock').textContent=clockText(Math.max(0,ms));
 $('play').textContent=run ? run.start===null?'▶ Riprendi':'Ⅱ Pausa':'▶ Avvia';
 $('stop').disabled=!run;
 $('timerExam').disabled=!!run;
}
let batches = [];
let batchIndex = new Map();
let firstIncomplete = -1;
function updateBatches(){
 batches=studyBatches(s.exams);
 batchIndex=new Map(batches.flatMap((batch,index)=>batch.map(({t})=>[t.id,index])));
 firstIncomplete=batches.findIndex(batch=>batch.some(({t})=>!t.done));
}
function render(){
 updateBatches();
 const today=dateKey();
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false'));
 $('todayLabel').textContent=format(today,{weekday:'long',day:'numeric',month:'long'});
 const complete=all().filter(x=>x.t.done).length;
 $('motivation').textContent=complete ? `${complete} ${complete===1?'attività completata':'attività completate'}. Continua così!`:'Ogni lezione è un passo verso l’esame.';
 const timerExam=s.run?.exam??$('timerExam').value;
 $('timerExam').innerHTML='<option value="">Studio libero</option>'+examOptions(timerExam);
 $('screen').innerHTML=(s.dailyMinutes===null&&tab!=='busy'&&tab!=='today'?dailyHours():'' )+({today:agenda,exams,busy,stats})[tab]();
 updateClock();
}
function prerequisiteMessage(task){
 const index=batchIndex.get(task.id);
 if(firstIncomplete<0||index<=firstIncomplete)return '';
 if(firstIncomplete===0)return 'completa tutte le mappe';
 const phase=batches[firstIncomplete][0].i;
 const remaining=batches[firstIncomplete].find(({t})=>!t.done);
 const subject=remaining.l.title.match(/^(.+?)\s+\d+$/u)?.[1]??remaining.e.name;
 return phases[phase].toLowerCase()+' da completare per '+subject;
}
function taskRow({e,l,t,i}, move=true){
 const blocked=!t.done&&prerequisiteMessage(t);
 return `<div class="task"><div class="row spread"><label><input type="checkbox" data-task="${t.id}" ${t.done?'checked':''} ${blocked?'disabled':''}><span><strong>${esc(l.title)}</strong><br><small>${esc(e.name)} · ${phases[i]} · ${e.minutes[i]} min${blocked?' · '+esc(blocked):''}</small></span></label>${move&&!t.done?`<details><summary>Sposta</summary><form data-form="move" data-id="${t.id}" class="row"><input aria-label="Nuova data" type="date" name="day" required min="${dateKey()}" max="${shift(e.day,-1)}" value="${t.day>=dateKey()?t.day:''}"><button>Salva</button></form></details>`:''}</div></div>`;
}
function agenda(){
 const today=dateKey();
 const items=batches.flat();
 const monday=shift(agendaDay,-((new Date(agendaDay+'T12:00:00').getDay()+6)%7));
 const week=Array.from({length:7},(_,i)=>shift(monday,i));
 const byDay=new Map(week.map(day=>[day,items.filter(x=>x.t.day===day)]));
 const pending=items.filter(x=>!x.t.done&&(!x.t.day||x.t.day<today));
 const unscheduled=pending.filter(x=>!x.t.day).length;
 const upcoming=s.exams.filter(e=>e.day>=today).sort((a,b)=>a.day.localeCompare(b.day))[0];
 const total=week.reduce((n,day)=>n+byDay.get(day).reduce((sum,x)=>sum+x.e.minutes[x.i],0),0);
 return `<div class="sectionHead"><h2>Agenda</h2><button class="primary" data-action="plan">Ricalcola il piano</button></div>
 <div class="stack"><details class="card" ${s.dailyMinutes===null?'open':''}><summary>Tempo di studio · ${s.dailyMinutes===null?'Imposta il tuo obiettivo':duration(s.dailyMinutes*60000)+' al giorno'}</summary>${dailyHours(false)}</details><article class="card"><div class="row spread"><h3>Settimana dal ${format(monday)} al ${format(week[6])}</h3><div class="buttons"><button data-week="-7">Precedente</button><button data-day="${today}">Oggi</button><button data-week="7">Successiva</button></div></div>
 <p class="muted">${total} min in agenda nella settimana</p>
 <div class="row" aria-label="Giorni della settimana">${week.map(day=>`<button data-day="${day}" class="${day===today?'primary':day===agendaDay?'secondary':''}" aria-pressed="${day===agendaDay}" ${day===today?'aria-current="date"':''}>${format(day,{weekday:'short',day:'numeric'})}${day===today?' · Oggi':''}<br><small>${byDay.get(day).length} attività</small></button>`).join('')}</div>
 </article>
 <div class="grid"><article class="card"><div class="row spread"><h3>Attività della settimana</h3><input aria-label="Giorno da visualizzare" id="agendaDay" type="date" value="${agendaDay}"></div>
 ${week.map(day=>{
   const list=byDay.get(day);
   const work=list.reduce((n,x)=>n+x.e.minutes[x.i],0);
   const target=capacity(s,day);
   const limit=capacity(s,day,s.extraMinutes);
   return `<details class="task" ${day===agendaDay?'open':''}><summary>${day===today?'Oggi · ':''}${format(day,{weekday:'long',day:'numeric',month:'short'})} · ${list.length} attività · ${work} min</summary>
   <p class="muted">${target} min di obiettivo · ${list.filter(x=>x.i>0).length}/${repeatLimit} ripetizioni</p>
   ${work>target?`<p><strong>Tempo extra: ${work-target} min${work>limit?' · oltre il margine impostato':''}.</strong></p>`:''}
   ${list.length?list.map(x=>taskRow(x)).join(''):'<p>Nessuna attività pianificata per questo giorno.</p>'}</details>`;
 }).join('')}
 ${!s.exams.length?'<button data-tab="exams" class="secondary">Aggiungi il primo esame</button>':''}</article>
 <div class="stack"><article class="card"><h3>Prossimo esame</h3>${upcoming?`<p><strong>${esc(upcoming.name)}</strong> · ${format(upcoming.day,{day:'numeric',month:'long',year:'numeric'})}</p>${progress(upcoming)}`:'<p>Inserisci la data del tuo prossimo esame per pianificare lo studio.</p>'}</article>
 <article class="card"><h3>Da riorganizzare <span class="pill">${pending.length}</span></h3>${unscheduled?`<p><strong>${unscheduled} attività senza spazio prima dell’esame.</strong> Controlla la disponibilità e le durate. Il piano prevede al massimo ${repeatLimit} ripetizioni al giorno.</p>`:''}${pending.length?`<div class="scroll">${pending.map(x=>taskRow(x)).join('')}</div>`:'<p>Le attività arretrate o senza data compariranno qui.</p>'}</article></div></div></div>`;
}
function examFields(e={}){
 return `<div class="fields"><label>Nome esame<input name="name" required placeholder="Es. Immunologia" value="${esc(e.name)}"></label><label>Data esame<input type="date" name="day" required value="${e.day||''}"></label></div>
 <div class="fields">${phases.map((p,i)=>`<label>${p} (min)<input name="m${i}" type="number" min="5" max="720" required value="${e.minutes?.[i]??[45,25,20][i]}"></label>`).join('')}</div>`;
}
function lessonRow(e,l){
 return `<div class="lesson"><strong>${esc(l.title)}</strong><div class="steps">${l.tasks.map((t,i)=>`<label><input type="checkbox" data-task="${t.id}" ${t.done?'checked':''} ${!t.done&&prerequisiteMessage(t)?'disabled':''}>${phases[i]}</label>`).join('')}</div>${l.tasks.every(t=>t.done)?'<span class="pill done">Completata</span>':''}<details><summary>Modifica lezione</summary><form data-form="rename" data-id="${l.id}" class="row"><input aria-label="Titolo lezione" name="title" value="${esc(l.title)}" required><button>Salva</button><button type="button" data-action="deleteLesson" data-id="${l.id}">Elimina</button></form></details></div>`;
}
function exams(){
 const e=s.exams.find(x=>x.id===selectedExam)||s.exams[0];
 return `<div class="sectionHead"><h2>Esami</h2>${s.exams.length?`<select id="examSelect" aria-label="Esame">${examOptions(e.id)}</select>`:''}</div>
 <details class="card" ${e?'':'open'}><summary>Nuovo esame</summary><form data-form="exam" class="stack">${examFields()}<label>Lezioni (una per riga)<textarea name="lessons" rows="4" placeholder="Immunità innata&#10;Presentazione dell’antigene" style="display:block;width:100%"></textarea></label><div><button class="primary">Aggiungi esame</button></div></form></details>
 ${e?`<div class="sectionHead"><div><h2>${esc(e.name)}</h2><p class="muted">${format(e.day,{day:'numeric',month:'long',year:'numeric'})}</p></div></div><article class="card">${progress(e)}
 <details><summary>Modifica esame</summary><form data-form="exam" data-id="${e.id}" class="stack">${examFields(e)}<div class="row"><button>Salva modifiche</button><button type="button" data-action="deleteExam" data-id="${e.id}">Elimina esame</button></div></form></details>
 <details><summary>Aggiungi lezioni</summary><form data-form="lessons" data-id="${e.id}" class="fields"><label>Una lezione per riga<textarea name="lessons" required rows="3"></textarea></label><button class="primary">Aggiungi</button></form></details></article>
 <div class="sectionHead"><button data-action="plan" class="secondary">Ricalcola il piano</button></div><div class="grid">${[false,true].map(mapped=>{const list=e.lessons.filter(l=>l.tasks[0].done===mapped);return `<article class="card"><h3>${mapped?'Lezioni mappate':'Ancora da mappare'} <span class="pill">${list.length}</span></h3>${list.length?list.map(l=>lessonRow(e,l)).join(''):'<p>Nessuna lezione in questa lista.</p>'}</article>`;}).join('')}</div>`:''}`;
}
function dailyHours(card=true){
 const minutes=s.dailyMinutes;
 return `${card?'<article class="card">':''}<h3>Quante ore vuoi studiare in media al giorno?</h3>
 <p class="muted">Conta solo il tempo che vuoi passare a studiare. Indica quanti minuti extra puoi aggiungere nei giorni in cui il piano ne ha bisogno.</p>
 <form data-form="dailyHours" class="fields">
 <label>Ore<input type="number" name="hours" min="0" max="23" step="1" required placeholder="Es. 3" value="${minutes===null?'':Math.floor(minutes/60)}"></label>
 <label>Minuti<input type="number" name="minutes" min="0" max="59" step="1" value="${minutes===null?0:minutes%60}"></label>
 <label>Minuti extra al giorno<input type="number" name="extra" min="0" max="120" step="1" required value="${s.extraMinutes}"></label>
 <button class="primary">Salva e ricalcola</button></form>${card?'</article>':''}`;
}
function busy(){
 const weekdays=[1,2,3,4,5,6,0];
 return `<div class="sectionHead"><h2>Impegni</h2></div><div class="stack">${dailyHours()}<div class="grid">
 <article class="card"><h3>Disponibilità per giorno</h3><p class="muted">Puoi abbassare l’obiettivo di studio per un giorno della settimana. Lascia vuoto per usare l’obiettivo generale, oppure inserisci 0 per tenere il giorno libero dallo studio.</p>
 <form data-form="weekdays" class="stack"><div class="fields">${weekdays.map((i,n)=>`<label>${['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'][n]} (min)<input type="number" name="h${i}" min="0" max="1440" placeholder="Predefinito" value="${s.weekdayMinutes?.[i]??''}"></label>`).join('')}</div><div><button class="primary">Salva disponibilità</button></div></form></article>
 <article class="card"><h3>Aggiungi un impegno</h3><form data-form="busy" class="stack"><div class="fields"><label>Nome<input name="name" placeholder="Lezione, bus o tirocinio" required></label><label>Data di inizio<input type="date" name="day" required value="${dateKey()}"></label><label>Dalle<input type="time" name="start" required></label><label>Alle<input type="time" name="end" required></label></div><label class="row"><input type="checkbox" name="weekly"> Ripeti ogni settimana</label><div><button class="primary">Aggiungi impegno</button></div></form></article></div></div>
 <div class="sectionHead"><h3>Impegni inseriti</h3><button data-action="plan" class="secondary">Ricalcola il piano</button></div><article class="card">${s.busy.length?[...s.busy].sort((a,b)=>a.day.localeCompare(b.day)).map(b=>`<div class="task row spread"><span><strong>${esc(b.name)}</strong><br><small>${format(b.day)} · ${time(b.start)}–${time(b.end)}${b.weekly?' · ogni settimana':''}</small></span><button data-action="deleteBusy" data-id="${b.id}">Rimuovi</button></div>`).join(''):'<p>Nessun impegno inserito.</p>'}</article>`;
}
function stats(){
 const now=new Date(), today=dateKey(now), monday=shift(today,-((now.getDay()+6)%7)), month=today.slice(0,8)+'01', totals=timeByDay(s.sessions);
 const sum=(start)=>Object.entries(totals).reduce((a,[d,ms])=>a+(d>=start&&d<=today?ms:0),0);
 const start={day:today,week:monday,month}[statPeriod];
 const days=[];
 for(let d=start;d<=today;d=shift(d,1))days.push(d);
 const max=Math.max(1,...days.map(d=>totals[d]||0));
 return `<div class="sectionHead"><h2>Statistiche</h2></div><div class="grid">${[['Oggi',today],['Questa settimana',monday],['Questo mese',month]].map(([label,start])=>`<article class="card"><h3>${label}</h3><p class="stat">${duration(sum(start))}</p></article>`).join('')}</div>
 <div class="sectionHead"><h3>Tempo di studio per giorno</h3><select id="period" aria-label="Periodo"><option value="day">Oggi</option><option value="week" ${statPeriod==='week'?'selected':''}>Settimana</option><option value="month" ${statPeriod==='month'?'selected':''}>Mese</option></select></div>
 <article class="card scroll">${days.map(d=>`<div class="chart"><span>${format(d,{day:'numeric',month:'short'})}</span><div class="bar" aria-hidden="true"><i style="width:${(totals[d]||0)/max*100}%"></i></div><strong>${duration(totals[d]||0)}</strong></div>`).join('')}</article>
 <div class="sectionHead"><h3>Sessioni salvate</h3></div><article class="card scroll">${s.sessions.length?[...s.sessions].reverse().map(session=>`<div class="task row spread"><span>${esc(session.label)} · ${format(dateKey(new Date(session.parts[0][0])))}</span><strong>${duration(session.parts.reduce((n,[a,b])=>n+b-a,0))}</strong></div>`).join(''):'<p>Avvia il timer e salva la prima sessione per vedere qui il tuo tempo di studio.</p>'}</article>`;
}
function addLessons(exam,raw){
 for(const title of String(raw||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){
   exam.lessons.push({id:uid(),title,tasks:phases.map(()=>({id:uid(),day:'',done:false}))});
 }
}
function refresh(message=''){notice(message);save();render();}
function placeSingle(entry,day){
 const {e,t,i}=entry;
 if(day<dateKey()||day>=e.day)return 'Scegli un giorno da oggi fino al giorno prima dell’esame.';
 const index=batchIndex.get(t.id);
 const before=batches.slice(0,index).flat().some(({t})=>!t.done&&(!t.day||t.day<dateKey()||t.day>day));
 if(before)return 'Pianifica prima tutte le attività del gruppo precedente.';
 const after=batches.slice(index+1).flat().some(({t})=>!t.done&&t.day&&t.day<day);
 if(after)return 'Sposta prima le ripetizioni successive o ricalcola il piano.';
 const destination=all().filter(x=>x.t!==t&&x.t.day===day);
 if(i>0&&destination.filter(x=>x.i>0).length>=repeatLimit)return 'Quel giorno contiene già cinque ripetizioni.';
 const used=destination.reduce((n,x)=>n+x.e.minutes[x.i],0);
 if(used+e.minutes[i]>capacity(s,day,s.extraMinutes))return 'Quel giorno non ha abbastanza minuti liberi.';
 t.day=day;
 return '';
}
document.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button)return;
 if(button.dataset.tab){tab=button.dataset.tab;notice();render();return;}
 if(button.dataset.day){agendaDay=button.dataset.day;render();return;}
 if(button.dataset.week){agendaDay=shift(agendaDay,Number(button.dataset.week));render();return;}
 const {action,id}=button.dataset;
 if(action==='plan'){
   const missed=plan(s,dateKey());
   refresh(missed?`Piano aggiornato. ${missed} attività restano senza spazio prima dell’esame.`:'Piano aggiornato in base alla disponibilità e alle date degli esami.');
 }
 if(action==='deleteBusy'){s.busy=s.busy.filter(b=>b.id!==id);plan(s,dateKey());refresh('Impegno rimosso e piano aggiornato.');}
 if(action==='deleteExam'&&confirm('Eliminare questo esame e le sue lezioni?')){
   s.exams=s.exams.filter(e=>e.id!==id);selectedExam='';plan(s,dateKey());refresh('Esame eliminato.');
 }
 if(action==='deleteLesson'&&confirm('Eliminare questa lezione e i suoi progressi?')){
   for(const e of s.exams)e.lessons=e.lessons.filter(l=>l.id!==id);
   plan(s,dateKey());refresh('Lezione eliminata.');
 }
});
document.addEventListener('change',event=>{
 const el=event.target;
 if(el.id==='examSelect'){selectedExam=el.value;render();}
 if(el.id==='agendaDay'&&el.value){agendaDay=el.value;render();}
 if(el.id==='period'){statPeriod=el.value;render();}
 if(!el.dataset.task)return;
 const {l,t,i}=all().find(x=>x.t.id===el.dataset.task);
 if(el.checked){
   const blocked=prerequisiteMessage(t);
   if(blocked){el.checked=false;return notice('Prima: '+blocked+'.');}
   t.done=true;t.day=dateKey();
 }else{
   if(l.tasks.slice(i+1).some(x=>x.done)&&!confirm('Vuoi riaprire anche i passaggi completati dopo questo?')){el.checked=true;return;}
   for(const x of l.tasks.slice(i))if(x.done){x.done=false;x.day='';}
   plan(s,dateKey());
 }
 refresh(el.checked?`${phases[i]} completata per “${l.title}”.`:'Attività riaperta.');
});
document.addEventListener('submit',event=>{
 const form=event.target;
 if(!form.dataset.form)return;
 event.preventDefault();
 const f=new FormData(form), id=form.dataset.id;
 const exam=s.exams.find(e=>e.id===id);
 switch(form.dataset.form){
 case 'exam':{
   const name=f.get('name').trim(), day=f.get('day');
   if(!name)return notice('Inserisci il nome dell’esame.');
   const e=exam||{id:uid(),lessons:[]};
   Object.assign(e,{name,day,minutes:[0,1,2].map(i=>Number(f.get('m'+i)))});
   if(!exam){addLessons(e,f.get('lessons'));s.exams.push(e);}
   selectedExam=e.id;
   const missed=plan(s,dateKey());
   return refresh(missed?`Esame salvato. ${missed} attività sono da riorganizzare.`:'Esame salvato e piano aggiornato.');
 }
 case 'lessons':{
   addLessons(exam,f.get('lessons'));
   const missed=plan(s,dateKey());
   return refresh(missed?`Piano aggiornato. ${missed} attività sono da riorganizzare.`:'Lezioni aggiunte e piano aggiornato.');
 }
 case 'rename':{
   const title=f.get('title').trim();
   if(!title)return notice('Inserisci il titolo della lezione.');
   s.exams.flatMap(e=>e.lessons).find(l=>l.id===id).title=title;
   plan(s,dateKey());
   return refresh('Titolo salvato.');
 }
 case 'dailyHours': {
   s.dailyMinutes=Number(f.get('hours'))*60+Number(f.get('minutes'));
   s.extraMinutes=Number(f.get('extra'));
   const missed=plan(s,dateKey());
   return refresh(missed?`Limite salvato. ${missed} attività restano senza spazio prima dell’esame.`:'Limite salvato e piano aggiornato.');
 }
 case 'weekdays':
   s.weekdayMinutes=Array.from({length:7},(_,i)=>f.get('h'+i)===''?null:Number(f.get('h'+i)));
   plan(s,dateKey());
   return refresh('Disponibilità salvata e piano aggiornato.');
 case 'busy':{
   const start=minutes(f.get('start')),end=minutes(f.get('end')),name=f.get('name').trim();
   if(!name||end<=start)return notice('Inserisci un nome e un’ora di fine successiva a quella di inizio.');
   s.busy.push({id:uid(),name,day:f.get('day'),start,end,weekly:f.has('weekly')});
   plan(s,dateKey());
   return refresh('Impegno salvato e piano aggiornato.');
 }
 case 'move':{
   const error=placeSingle(all().find(x=>x.t.id===id),f.get('day'));
   return error?notice(error):refresh('Attività spostata.');
 }}
});
function pause(now){
 if(s.run.start!==null){
   if(now>s.run.start)s.run.parts.push([s.run.start,now]);
   s.run.start=null;
 }
}
$('play').addEventListener('click',()=>{
 const now=Date.now();
 if(!s.run){
   const exam=$('timerExam').value;
   s.run={exam,label:s.exams.find(e=>e.id===exam)?.name||'Studio libero',parts:[],start:now};
 }else if(s.run.start===null)s.run.start=now;
 else pause(now);
 $('timerStatus').textContent=s.run.start===null?'In pausa':'Timer in corso';
 save();updateClock();
});
$('stop').addEventListener('click',()=>{
 if(!s.run)return;
 pause(Date.now());
 const saved=s.run.parts.length>0;
 if(saved)s.sessions.push({label:s.run.label,parts:s.run.parts});
 s.run=null;
 $('timerStatus').textContent=saved?'Sessione salvata.':'Timer fermato.';
 save();render();
});
setInterval(updateClock,500);
if((s.planVersion??0)<3){
 s.dailyMinutes=s.dailyMinutes??null;
 s.weekdayMinutes=s.weekdayMinutes??s.hours?.map(value=>value===120?null:value)??null;
 delete s.hours;
 s.planVersion=3;
}
if(s.planVersion!==5){
 s.extraMinutes=s.extraMinutes??30;
 plan(s,dateKey());
 s.planVersion=5;
 save();
}
if(s.run)$('timerStatus').textContent=s.run.start===null?'In pausa':'Timer in corso';
render();
