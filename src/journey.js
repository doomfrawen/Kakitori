// Each region has a series of small lessons. A stamp records a passed
// assessment, independently of the longer-term, per-skill review schedule.
const REGIONS=['Hokkaido','Tohoku','Kanto','Chubu','Kansai','Chugoku','Shikoku','Kyushu'];
const Trip={page:'home',run:null,audio:null,audioUntil:0,started:0,writeTask:null};
const TRIP_KEY='kakitori.lesson.v2';
const TYPES=['discover','recognize','recall','listen','write','apply','study','meaning','build','choose','listenText','translate'];
const WORDS=new Map();
COURSE.forEach((stage,r)=>stage.forEach((item,i)=>WORDS.set('jp:'+r+'-'+i,{...item,r,id:'jp:'+r+'-'+i})));
const ALPHABETS=['いえきあか','イカキアウ'].map((first,i)=>[...new Set(first+ROWS.map(row=>i?row.k:row.h).join(''))]);
const UNITS=COURSE.map((stage,r)=>{
  const list=r<2?ALPHABETS[r]:stage.map((_,i)=>'jp:'+r+'-'+i);
  const groups=[];
  for(let i=0;i<list.length;i+=5) groups.push(list.slice(i,i+5));
  if(groups.length>1 && groups[groups.length-1].length<3){
    groups[groups.length-1].unshift(...groups[groups.length-2].splice(3));
  }
  return groups;
});
function initJourney(){
  try{
    const run=JSON.parse(localStorage.getItem(TRIP_KEY));
    if(run && UNITS[run.region]?.[run.unit] && Number.isInteger(run.i) && run.i>=0 &&
        run.i<run.queue.length && run.queue.every(q=>TYPES.includes(q.kind) && (KBY[q.id]||WORDS.has(q.id)))) Trip.run=run;
  }catch(_){}
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) stopJourneyAudio();
    else if(inLesson()) Trip.started=0; // Never score a time interrupted by a break.
  });
}
function inLesson(){ return S.set.tab==='journey' && Trip.page==='lesson' && !!Trip.run; }
function storeLesson(){
  try{
    if(Trip.run && !Trip.run.done) localStorage.setItem(TRIP_KEY,JSON.stringify(Trip.run));
    else localStorage.removeItem(TRIP_KEY);
  }catch(_){ toast(t('basics.temp')); }
}
function discardJourney(){
  stopJourneyAudio(); Trip.run=null; Trip.writeTask=null; Trip.page='home'; storeLesson();
}
function stopJourneyAudio(){
  clearTimeout(Trip.replayTimer);
  // A stopped WebView player can still appear in Android's playback snapshot briefly.
  if(Trip.spoken || (Trip.audio && !Trip.audio.paused)) Trip.audioUntil=performance.now()+500;
  if(Trip.audio){ Trip.audio.pause(); Trip.audio=null; }
  if(Trip.spoken){ window.speechSynthesis?.cancel(); NATIVE?.stopJapanese?.(); Trip.spoken=false; }
}
function playJourney(text,slow=false){
  stopJourneyAudio();
  const voice=CLIPS[KBY[text]?kataToHira(text):text];
  function local(){
    const spoken=KBY[text]?.s==='h'?KBY[text].other:text;
    Trip.spoken=true;
    if(!slow && NATIVE?.hasJapaneseVoice?.() && NATIVE.speakJapanese(spoken)) return;
    const v=japaneseVoice();
    if(!v){
      if(NATIVE?.hasJapaneseVoice?.() && NATIVE.speakJapanese(spoken)) return;
      toast(t('practice.noaudio')); return;
    }
    const u=new SpeechSynthesisUtterance(spoken);
    u.lang='ja-JP'; u.voice=v; u.rate=slow?.6:.9;
    u.onerror=e=>{ if(!['interrupted','canceled'].includes(e.error)) toast(t('practice.noaudio')); };
    speechSynthesis.speak(u);
  }
  if(!voice) return local();
  const a=Trip.audio=new Audio('data:audio/mpeg;base64,'+voice);
  a.addEventListener('ended',()=>{ Trip.audioUntil=performance.now()+500; });
  // A short mora is easier to distinguish on a second hearing. Use a
  // gentle slowdown with pitch preservation, and leave phrases intact.
  const repeat=slow && !!KBY[text];
  a.preservesPitch=true;
  a.playbackRate=slow ? (repeat ? 0.82 : 0.72) : 1;
  function play(){ a.play().catch(()=>{ if(Trip.audio===a) local(); }); }
  if(repeat) a.addEventListener('ended',()=>{
    if(Trip.audio!==a) return;
    Trip.replayTimer=setTimeout(()=>{
      if(Trip.audio===a){ a.currentTime=0; play(); }
    },180);
  },{once:true});
  play();
}
function jt(k,v){ return esc(tr(k,v)); }
function jbutton(action,content,cls='btn',attrs=''){
  return `<button type="button" data-j="${action}" class="${cls}" ${attrs}>${content}</button>`;
}
function jprimary(action,text,attrs=''){
  return jbutton(action,esc(text)+icon('arrow'),'btn primary jprimary',attrs);
}
function stamp(r,u){ return S.route[r+'-'+u]||0; }
function stampCount(r){ return UNITS[r].filter((_,i)=>stamp(r,i)===2).length; }
function regionDone(r){ return stampCount(r)===UNITS[r].length; }
function nextUnit(r){ return Math.max(0,UNITS[r].findIndex((_,i)=>stamp(r,i)<2)); }
function nextStop(){
  const r=S.set.region, unit=nextUnit(r);
  return {region:r,unit,mode:regionDone(r)?'endless':stamp(r,unit)===1?'boss':'lesson'};
}
function travelWords(r,chars){
  const read=new Set([...chars,...ALPHABETS[r].filter(ch=>S.srs['kr:'+ch]?.c)]);
  return COURSE[r].map((w,i)=>({...w,id:'jp:'+r+'-'+i})).filter(w=>[...w.jp].every(ch=>read.has(ch)||!KBY[ch]));
}
function contextWord(ch,chars){
  const r=KBY[ch].s==='h'?0:1;
  const words=travelWords(r,chars);
  return words.find(w=>w.jp.includes(ch)) || COURSE[r].find(w=>w.jp.includes(ch))
    || ({'ヂ':{jp:'チヂミ',en:'Korean pancake'},'ヲ':{jp:'ヲタク',en:'Fan (stylized spelling)'}})[ch];
}
function lessonWords(r,u){
  const group=UNITS[r][u];
  if(r>1) return group;
  const eligible=travelWords(r,group).filter(w=>group.some(ch=>w.jp.includes(ch)));
  return eligible.sort((a,b)=>Number(!!S.srs[a.id])-Number(!!S.srs[b.id])).slice(0,3).map(w=>w.id);
}
function soundOf(it){
  return ({di:'ji',du:'zu',wo:'o'})[it.r]||it.r;
}
function pairs(){
  const out=[];
  for(const it of KANA){
    for(const [ch,n] of Object.entries(S.srs['kr:'+it.ch]?.mix||{})){
      if(n>0 && KBY[ch] && KBY[ch].s===it.s && ch!==it.ch) out.push({a:it.ch,b:ch,n});
    }
  }
  return out.sort((a,b)=>b.n-a.n);
}
function dueKeys(){
  return Object.keys(S.srs).filter(k=>S.srs[k].d<=Date.now() && (WORDS.has(k)||(/^k[rlwa]:/.test(k)&&KBY[k.slice(3)])))
    .sort((a,b)=>S.srs[a].d-S.srs[b].d);
}
// Use first attempts after an actual gap, not a prediction or the user's
// overall success rate. Only a typed answer can earn instant recognition.
function trackAnswer(s,{ok,ms,kind,wrong,hint=false}){
  const now=Date.now(), independent=ok && !hint;
  if(s.last && now-s.last>=7*86400000){
    s.weekTests=(s.weekTests||0)+1;
    if(independent) s.weekWins=(s.weekWins||0)+1;
  }
  s.last=now;
  s.hints=(s.hints||0)+Number(hint);
  if(ms>0 && ms<120000) s.ms=Math.round(ms);
  if(!ok && incorrectPair(wrong)){
    const mix=s.mix||(s.mix={});
    mix[wrong]=(Number(mix[wrong])||0)+1;
  }
  if(kind==='recall'){
    s.instant=independent && ms>0 && ms<=3000;
    if(!independent){ s.days=0; s.date=''; }
    else if(s.date!==today() && (!s.recalled || now-s.recalled>=12*3600000)){
      s.days=(s.days||0)+1; s.date=today(); s.recalled=now;
    }
  }
  if(kind==='listenText') s.heard=independent;
  if(kind==='meaning' || kind==='translate' || kind==='build') s.read=independent;
  if(!independent) s.solo=false;
  else if(kind!=='quiz' && kind!=='recognize') s.solo=true;
}
function incorrectPair(ch){ return typeof ch==='string' && !!KBY[ch]; }
function mastered(ch){
  const r=S.srs['kr:'+ch];
  return !!(r?.days>=2 && r.solo && ['kw:','ka:','kl:'].every(p=>S.srs[p+ch]?.solo));
}
function learningCounts(){
  let words=0,sentences=0,talk=0,tries=0,wins=0,success=0;
  const unique=new Set();
  for(const [key,s] of Object.entries(S.srs)){
    success+=Number(s.c)||0; tries+=Number(s.weekTests)||0; wins+=Number(s.weekWins)||0;
    const word=WORDS.get(key);
    if(!word || !(word.r===6?s.heard:s.read) || unique.has(word.jp)) continue;
    unique.add(word.jp);
    if(word.r===6) talk++;
    else if(/[。！？]/.test(word.jp)) sentences++;
    else if(word.r!==7) words++;
  }
  return {goals:[words,sentences,talk],tries,wins,success,instant:KANA.filter(x=>S.srs['kr:'+x.ch]?.instant).length,
    mastered:KANA.filter(x=>mastered(x.ch)).length};
}
function goalProgress(stats){
  const target=S.set.target, total=[30,20,10][target], n=stats.goals[target];
  return `<div class="jgoal"><div><span>${esc(tr('goals')[target])}</span><strong>${n} / ${total}</strong></div>${jbar(n,total)}</div>`;
}
function jbar(n,total){
  return `<div class="goal-bar"><div style="width:${Math.min(n*100/total,100)}%"></div></div>`;
}
function growth(stats){
  const milestones=[0,10,35,85,170,320,600,1000];
  const level=milestones.filter(n=>n<=stats.success).length;
  return {level,next:milestones[level]-stats.success};
}
function fox(level){
  return `<svg class="traveler" aria-hidden="true" viewBox="0 0 192 184">
    <use href="#traveler"/>${level>1?'<use href="#scarf"/>':''}${level>2?'<use href="#satchel"/>':''}
    ${level>3?'<use href="#hat"/>':''}${level>4?'<use href="#medal"/>':''}
    ${[6,7,8].filter(x=>x<=level).map((x,i)=>`<use href="#foxstar" x="${20+i*22}" y="${40-i*10}"/>`).join('')}
  </svg>`;
}
function journeyStats(){
  const s=learningCounts(), mix=pairs();
  const stat=(n,k)=>`<div><b>${n}</b>${jt(k)}</div>`;
  const week=s.tries?Math.round(s.wins/s.tries*100)+'%':'—';
  return `<section class="p-sec insights">
    <div class="set-head"><h2>${jt('stats')}</h2>${jbutton('target',icon('target')+jt('personal'),'edit')}</div>
    ${goalProgress(s)}
    <div class="stat-blocks">${stat(week,'memory')}${stat(s.instant,'instant')}${stat(s.mastered+' / 142','mastered')}
      ${stat(s.goals[0],'independent')}${stat(s.goals[1],'sentences')}${stat(s.goals[2],'listening')}</div>
    <p class="k-note">${jt('tracked')}</p>
    <details class="meaning-note"><summary>${jt('memory')} · ${jt('mastered')}</summary>
      <p>${jt('memoryNote')} ${s.wins} / ${s.tries}</p><p>${jt('instantNote')}</p><p>${jt('mastery')}</p>
    </details>
    ${mix.length?`<h3>${jt('errors')}</h3>${pairList(mix)}`:''}
  </section>`;
}
function pairList(mix){
  return `<div class="pair-list">${mix.slice(0,4).map(({a,b,n})=>jbutton('pairs',ja(a+' · '+b)+' × '+Number(n),'btn','data-pair="'+a+b+'"')).join('')}</div>`;
}
function missionSide(){
  const stats=learningCounts(),g=growth(stats);
  const days=(new Date().getDay()+6)%7;
  const active=Array.from({length:days+1},(_,i)=>dayStr(calendarDay(-i))).filter(d=>d===S.day.date?S.day.count:S.day.history?.[d]).length;
  return `<section class="side-card week-mission">
    <div class="set-head"><h2>${jt('week')}</h2>${icon('cup')}</div>
    <p>${jt('days')} <b>${active} / 4</b></p>${jbar(active,4)}
    <div class="jdivider"></div>
    <div class="set-head"><h2>${jt('personal')}</h2>${jbutton('target',icon('write')+esc(t('practice.edit')),'edit')}</div>
    ${goalProgress(stats)}
    </section>
    <section class="side-card companion">${fox(g.level)}<div><b>${jt('companion')} · ${jt('level',{n:g.level})}</b>
    <p>${g.next?jt('nextLevel',{n:g.next}):jt('maxLevel')}</p></div></section>`;
}
function jpage(page){
  stopJourneyAudio(); Trip.page=page; render(); window.scrollTo(0,0);
}
function journeyHome(){
  if(Trip.run?.done) discardJourney();
  if(Trip.writeTask){ W.item=null; Trip.writeTask=null; }
  jpage('home');
}
function journeyMap(v){
  v.innerHTML=`<div class="view-title"><h1>${jt('route')}</h1>${jbutton('home',esc(t('back')),'btn small')}</div>
    <section class="map-card">
      <div class="atlas">
        <svg viewBox="0 0 380 270" aria-hidden="true"><use href="#islands"/></svg>
        ${[[81,13],[71,42],[66,63],[53,59],[44,71],[26,69],[33,82],[13,88]].map(([x,y],r)=>
          jbutton('region',regionDone(r)?icon('check'):r+1,'map-pin '+(S.set.region===r?'here':''),`style="left:${x}%;top:${y}%" aria-label="${REGIONS[r]}" data-region="${r}"`)).join('')}
        <div class="map-title">${jt('passport')}<b>${jt('badges',{n:REGIONS.filter((_,i)=>regionDone(i)).length})}</b></div>
      </div>
      <div class="stops">${REGIONS.map((name,r)=>{
        return jbutton('region',`<i>${regionDone(r)?icon('check'):r+1}</i><div><strong>${esc(tr('topics')[r])}</strong><small>${name}</small></div>
          <span>${stampCount(r)}/${UNITS[r].length} ${icon('cup')}</span>${icon('arrow')}`,'stop-row '+(r===S.set.region?'here':''),`data-region="${r}"`);
      }).join('')}</div>
    </section>`;
}
function targetPage(v){
  v.innerHTML=`<div class="view-title"><h1>${jt('switch')}</h1>${jbutton('home',esc(t('back')),'btn small')}</div>
    <section class="side-card targets">${tr('goals').map((label,i)=>jbutton('setTarget',icon(['foundations','verbs','audio'][i])+esc(label)+(S.set.target===i?icon('check'):''),'btn wide',`aria-pressed="${S.set.target===i}" data-target="${i}"`)).join('')}</section>`;
}
function journeyOverview(v){
  const paused=Trip.run;
  const {region:r,unit:u,mode}=paused||nextStop();
  const g=growth(learningCounts());
  const group=UNITS[r][u], boss=mode==='boss', stampTotal=stampCount(r);
  const header=mode==='pairs'?'pair':mode==='endless'?'endless':mode==='review'?'review':boss?'boss':'';
  const title=header?tr(header):tr('topics')[r];
  const due=dueKeys().length, mix=pairs();
  const steps=paused?paused.queue.length-paused.i:mode==='endless'?0:lessonPlan(r,u,mode).length;
  const newCount=group.filter(id=>!S.srs[KBY[id]?'kr:'+id:id]).length;
  const stats=mode==='endless'?jt('endlessNote'):paused?jt('left',{n:steps}):boss?jt('bossRule'):
    [newCount&&newCount+' '+jt(r<2?'newKana':'fresh').toLowerCase(),due&&jt('due',{n:Math.min(5,due)}),jt('minutes',{n:Math.max(2,Math.round(steps*.21))})].filter(Boolean).join(' · ');
  const shortcut=(action,ic,title,n)=>jbutton(action,icon(ic)+`<span>${jt(title)}</span>${n?`<b>${n}</b>`:''}`,'shortcut');
  v.innerHTML=`<div class="view-title"><h1>${jt('mission')}</h1>${jbutton('map',icon('journey')+jt('route'),'edit')}</div>
    <section class="scene">
      ${landscape()}${fox(g.level)}
      <div class="hero-copy">
        <div class="location">${icon('pin')}${REGIONS[r]}<i></i>${jt('unit',{n:u+1,total:UNITS[r].length})}</div>
        <h2>${esc(title)}</h2><p>${stats}</p>
        ${r<2 && !header?`<div class="peek">${group.map(ch=>ja(ch)).join('')}</div>`:''}
      </div>
    </section>
    ${jprimary(paused?'resume':'begin',tr(paused?'resume':mode==='endless'?'return':boss?'boss':'start'))}
    <div class="plan">${icon('spark')}<span>${paused?jt('resumeNote'):mode==='endless'?jt('chapter'):r<2&&!boss?jt('lessonTips'):jt('items',{n:steps})}</span></div>
    <div class="section-title"><h2>${jt('practice')}</h2></div>
    <div class="shortcuts">${shortcut('endless','endless','endless')}${shortcut('pairs','cards','pair',mix.length)}${shortcut('boss','cup','boss')}</div>
    ${due?jbutton('review',icon('review')+jt('review')+' · '+due,'btn wide review-now'):''}
    ${mix.length?`<div class="section-title"><h2>${jt('errors')}</h2></div>${pairList(mix)}`:''}
    <div class="section-title"><h2>${jt('passport')}</h2>${jbutton('map',jt('map')+icon('arrow'),'edit')}</div>
    <div class="stamp-line">${UNITS[r].map((_,i)=>`<i class="${stamp(r,i)===2?'win':i===u?'now':''}">${stamp(r,i)===2?icon('check'):i+1}</i>`).join('')}</div>
    <p class="k-note">${REGIONS[r]} · ${stampTotal} / ${UNITS[r].length} ${jt('stamps').toLowerCase()}</p>`;
}
function renderJourney(v){
  if(inLesson()) renderLesson(v);
  else if(Trip.page==='map') journeyMap(v);
  else if(Trip.page==='target') targetPage(v);
  else if(Trip.page==='replace') v.innerHTML=`<div class="empty"><p class="lead">${jt('replace')}</p>${jprimary('replace',tr('open'))}${jbutton('resume',jt('resume'))}</div>`;
  else journeyOverview(v);
}
