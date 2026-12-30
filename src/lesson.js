// A question carries a stable course ID (or a single kana) and an exercise.
// Only the active run is device-local. Grades and stamps use the normal save.
function makeTask(kind,id,extra={}){ return {kind,id,...extra}; }
function needsTrace(ch){
  return !S.traced?.[ch] && !(S.srs['kw:'+ch]?.c>0);
}
function writingTask(id){
  return makeTask(needsTrace(id)?'trace':'write',id);
}
function taskKey(q){
  if(WORDS.has(q.id)) return q.id;
  return ({write:'kw:',apply:'ka:',listen:'kl:'}[q.kind]||'kr:')+q.id;
}
function taskForReview(key){
  if(WORDS.has(key)){
    const w=WORDS.get(key);
    return makeTask(w.r===6?'listenText':w.r>=3?'translate':'meaning',key);
  }
  const id=key.slice(3);
  const kind={kw:'write',ka:'apply',kl:'listen',kr:'recall'}[key.slice(0,2)];
  return makeTask(kind,id);
}
// Keep automatic reviews inside the script being taught. The dedicated
// review button still offers every due item, regardless of region.
function fitsRegion(r,id){
  return r>=2 || (KBY[id] ? KBY[id].s===(r===0?'h':'k') : WORDS.get(id)?.r===r);
}
function lessonReviews(r,u){
  const group=UNITS[r][u];
  return dueKeys().map(taskForReview).filter(q=>fitsRegion(r,q.id) && !group.includes(q.id)).slice(0,5);
}
function finalListening(words,r,u){
  const word=words.find(id=>!S.srs[id]?.heard)||words[0];
  return word?makeTask('listenText',word):makeTask('listen',UNITS[r][u][0]);
}
// Older kana lessons ended with an out-of-level sentence or conversation.
// Keep completed answers and any current in-level work, including saved ink.
function updateKanaLesson(run){
  if(run.mode!=='lesson' || run.region>=2) return;
  const current=run.queue[run.i], fits=q=>fitsRegion(run.region,q.id);
  const tail=run.queue.slice(run.i);
  if(tail.every(fits)) return;
  const needsEnding=!fits(tail[tail.length-1]);
  run.queue=run.queue.slice(0,run.i).concat(tail.filter(fits));
  if(needsEnding){
    const words=run.queue.filter(q=>q.kind==='study' && fits(q)).map(q=>q.id);
    run.queue.push(finalListening(words,run.region,run.unit));
  }
  if(!fits(current)){
    // Initialize the replacement like a new prompt when Resume is tapped.
    run.freshPrompt=true;
    run.result=null;
  }
}
function contrastTasks(pair){
  const {a,b}=pairs()[0]||{a:'さ',b:'ち'};
  const [x,y]=pair?[...pair]:[a,b];
  const list=[];
  for(const ch of [x,y]) list.push(makeTask('discover',ch));
  for(const kind of ['recognize','listen','recall'])
    for(const ch of shuffle([x,y])) list.push(makeTask(kind,ch,{vs:ch===x?y:x}));
  return list;
}
function bossPlan(r,u){
  const group=UNITS[r][u], items=shuffle(group);
  let questions=[];
  if(r<2){
    questions=items.map(id=>makeTask('recall',id));
    questions.push(...shuffle(items).map((id,i)=>{
      const kind=['listen','apply','write'][i%3];
      return makeTask(kind==='write' && needsTrace(id)?'listen':kind,id);
    }));
  } else {
    for(const id of items) questions.push(makeTask(r===6?'choose':'meaning',id));
    for(const id of shuffle(items)) questions.push(makeTask(r===3||r===4?'build':'listenText',id));
  }
  const previous=shuffle(UNITS[r].slice(0,u).flat()).slice(0,2);
  questions.push(...previous.map(id=>makeTask(r<2?'recall':'meaning',id)));
  return shuffle(questions);
}
function lessonPlan(r,u,mode){
  if(mode==='boss') return bossPlan(r,u);
  const group=UNITS[r][u], words=lessonWords(r,u);
  const q=lessonReviews(r,u);
  const mix=pairs().find(p=>fitsRegion(r,p.a));
  if(mix) q.push(makeTask('recognize',mix.a,{vs:mix.b}));
  if(r<2){
    for(const [i,id] of group.entries()){
      if(!S.srs['kr:'+id]?.solo) q.push(makeTask('discover',id));
      q.push(makeTask('recognize',id));
      if(needsTrace(id)) q.push(makeTask('trace',id));
      if(i) q.push(makeTask('recall',group[i-1]));
      if(i===1 && words.length) q.push(makeTask('study',words[0]));
    }
    q.push(makeTask('recall',group[group.length-1]));
    for(const id of shuffle(group)) q.push(makeTask('listen',id));
    for(const id of words.slice(1)) q.push(makeTask('study',id));
    // Leave a listening block between learning the strokes and recalling them.
    // A highlighted word would otherwise show the answer just before writing.
    for(const id of shuffle(group)) q.push(makeTask('write',id));
    for(const id of shuffle(group)) q.push(makeTask('apply',id));
    for(const id of words) q.push(makeTask('meaning',id));
    if(words.length) q.push(finalListening(words,r,u));
  } else {
    for(const id of group){
      q.push(makeTask('study',id));
      q.push(makeTask(r===6?'choose':'meaning',id));
    }
    for(const id of shuffle(group)){
      if(r===3 || r===4) q.push(makeTask('build',id));
      q.push(makeTask('listenText',id));
    }
    for(const id of shuffle(group)) q.push(makeTask(r===6?'choose':'translate',id));
  }
  return q;
}
function extraTask(run){
  const last=run.queue[run.queue.length-1], mix=pairs().find(p=>p.a!==last?.id && fitsRegion(run.region,p.a));
  if(run.retries?.length && run.retries[0].at<=run.steps) return run.retries.shift().q;
  const waiting=id=>run.retries?.some(retry=>retry.q.id===id);
  const due=dueKeys().map(taskForReview).find(q=>fitsRegion(run.region,q.id) && q.id!==last?.id &&
    !waiting(q.id) && !(q.kind==='write' && run.deferredWriting?.[q.id]));
  if(due) return due;
  if(mix && !waiting(mix.a) && run.steps%5===2) return makeTask('recognize',mix.a,{vs:mix.b});
  const r=run.region;
  // Unlock new material for this session only. Stamps still require a boss.
  if(run.cursor==null) run.cursor=run.unit;
  if(run.cursor+1<UNITS[r].length && UNITS[r][run.cursor].every(id=>(run.wins?.[id]||0)>=2)) run.cursor++;
  const pool=UNITS[r].slice(0,run.cursor+1).flat();
  // Interleave readable words, including examples outside the core lesson.
  // A previously introduced word gets a retrieval before the next new one.
  if(r<2 && run.steps>=6 && run.steps%4===2){
    const words=travelWords(r,pool).filter(w=>w.id!==last?.id && !waiting(w.id));
    const review=words.find(w=>run.seen[w.id] && !S.srs[w.id]?.read);
    if(review) return makeTask('meaning',review.id);
    const fresh=words.find(w=>!run.seen[w.id] && !S.srs[w.id]);
    if(fresh) return makeTask('study',fresh.id);
    if(words.length) return makeTask(rnd(['listenText','meaning']),rnd(words).id);
  }
  const next=pool.filter(id=>id!==last?.id && !waiting(id));
  const least=id=>(run.seen[id]||0);
  const id=shuffle(next).sort((a,b)=>least(a)-least(b))[0]||pool[0];
  if(!S.srs[KBY[id]?'kr:'+id:id] && !run.seen[id]) return makeTask(KBY[id]?'discover':'study',id);
  const hard=run.combo>=3 || (run.attempts>=5 && run.score/run.attempts>=.8 && run.combo>0);
  const kinds=r<2?(hard?['recall','write','apply','listen']:['recognize','listen']):
    hard && (r===3 || r===4)?['build','listenText']:r===6?['listenText','choose']:['meaning','translate'];
  const kind=rnd(kinds);
  if(kind==='write' && run.deferredWriting?.[id]) return makeTask('listen',id);
  return kind==='write'?writingTask(id):makeTask(kind,id);
}
function requestRun(mode,region=S.set.region,unit=nextUnit(region),pair=null,queue=null){
  S.set.tab='journey';
  if(Trip.run && !Trip.run.done){
    Trip.pending={mode,region,unit,pair,queue};
    return jpage('replace');
  }
  let list=queue;
  if(!list){
    if(mode==='pairs') list=contrastTasks(pair);
    else if(mode==='review') list=dueKeys().slice(0,20).map(taskForReview);
    else if(mode==='endless') list=[];
    else list=lessonPlan(region,unit,mode);
  }
  if(!list.length && mode!=='endless') return journeyHome();
  S.set.region=region; writeLocal();
  const run=Trip.run={mode,region,unit,queue:list,i:0,score:0,attempts:0,combo:0,best:0,missed:[],seen:{}};
  if(mode==='endless') list.push(extraTask(run));
  enterTask();
}
function questionChoices(q,run){
  const {id,kind}=q, it=KBY[id], word=WORDS.get(id);
  if(word){
    if(run.mode==='lesson' && run.region<2 && word.r===run.region){
      // A familiar correct answer should not stand out among unseen options.
      const taught=run.queue.slice(0,run.i).filter(t=>t.kind==='study' && WORDS.get(t.id)?.r===run.region);
      const choices=[...new Set(taught.map(t=>t.id))];
      if(choices.includes(id) && choices.length>1) return shuffle(choices);
    }
    const list=COURSE[word.r].map((_,i)=>'jp:'+word.r+'-'+i).filter(w=>w!==id);
    return shuffle([id,...shuffle(list).slice(0,3)]);
  }
  const same=it.s==='h'?0:1;
  const near=UNITS[same][run.unit]||ALPHABETS[same];
  const confused=Object.keys(S.srs['kr:'+id]?.mix||{}).filter(ch=>KBY[ch]);
  const firstLesson=run.mode==='lesson' && run.region===same && run.unit===0 && near.includes(id);
  const candidates=[q.vs,...(firstLesson?shuffle(near):[]),...confused,...shuffle([...(CONF[id]||'')]),...shuffle(near),...shuffle(ALPHABETS[same])];
  const choices=[id];
  for(const ch of candidates){
    if(ch && KBY[ch]?.s===it.s && !choices.some(x=>soundOf(KBY[x])===soundOf(KBY[ch]))) choices.push(ch);
    if(choices.length===(q.vs?2:4)) break;
  }
  return shuffle(choices);
}
function pieces(jp){
  const text=jp.replace(/[、。！？]/g,'');
  const order=shuffle(CHUNKS[jp]);
  if(order.join('')===text) order.reverse();
  return order;
}
function enterTask(resume=false){
  const r=Trip.run;
  let q=r.queue[r.i];
  if(!q) return completeRun();
  // A saved lesson or an old failed review may predate guided introductions.
  // Never replace a drawing in progress or a graded result during an upgrade.
  if(q.kind==='write' && needsTrace(q.id) && (!resume || (!r.result && !r.ink))){
    if(r.mode==='boss') q=makeTask('listen',q.id);
    else {
      if(r.mode!=='endless' && r.queue.length-r.i>2) r.queue.splice(r.i+3,0,q);
      q=makeTask('trace',q.id);
    }
    r.queue[r.i]=q;
    r.freshPrompt=true;
  }
  if(resume || r.i===0) checkStudyAudio();
  Trip.writeTask=null;
  if(!resume || r.freshPrompt){
    delete r.freshPrompt;
    delete r.ink;
    r.help=false; r.result=null; r.reveal=false; r.input=''; r.picked=[]; r.choices=[];
    if(q.kind==='build') r.choices=pieces(WORDS.get(q.id).jp);
    if(['recognize','apply','listen','listenText','meaning','choose'].includes(q.kind)) r.choices=questionChoices(q,r);
  }
  Trip.started=resume?0:Date.now();
  storeLesson(); jpage('lesson');
  if(!r.result && ['discover','study','listen','listenText'].includes(q.kind)) playJourney(WORDS.get(q.id)?.jp||q.id);
  if(q.kind==='recall' && !r.result) $('#j-input')?.focus({preventScroll:true});
}
function useJourneyHint(){
  Trip.run.help=true; storeLesson();
}
function journeyInk(res){
  if(W.teaching || W.retry){
    saveLessonInk(); render();
    const actions=$('.ink-choices');
    if(actions && actions.getBoundingClientRect().bottom>innerHeight) actions.scrollIntoView({block:'nearest'});
    return;
  }
  if(!W.strokes.length) useJourneyHint();
  saveLessonInk();
  scoreTask(res.pass);
}
function scoreTask(ok,wrong=null){
  const r=Trip.run;
  if(!inLesson() || r.result || r.done || r.queue[r.i].kind==='trace') return;
  const q=r.queue[r.i], ms=Trip.started?Date.now()-Trip.started:0;
  const correct=ok && !r.help;
  const key=taskKey(q);
  // Rapid fluent answers advance normally. Slow responses get a Hard
  // review. Asking for the answer always schedules another retrieval.
  const slow=ms>(q.kind==='recall'?9000:20000);
  const s=gradeCore(key,correct?(slow?3:1):0);
  trackAnswer(s,{ok,ms,kind:q.kind,wrong,hint:r.help});
  // Retire one old mix-up after spelling the right sound in a contrast drill.
  if(correct && q.kind==='recall' && q.vs && s.mix?.[q.vs]>0){
    if(--s.mix[q.vs]===0) delete s.mix[q.vs];
  }
  r.result={ok,correct,wrong};
  r.attempts++; r.combo=correct?r.combo+1:0; r.best=Math.max(r.combo,r.best);
  if(correct){
    r.score++;
    if(!r.wins) r.wins={};
    r.wins[q.id]=(r.wins[q.id]||0)+1;
    if(WORDS.has(q.id) && ['meaning','translate'].includes(q.kind)){
      if(!r.read) r.read={};
      r.read[q.id]=true;
    }
  }
  else {
    if(!r.missed.some(m=>m.kind===q.kind && m.id===q.id)) r.missed.push(q);
    if(r.mode==='endless'){
      if(!r.retries) r.retries=[];
      if(!r.retries.some(x=>x.q.id===q.id)) r.retries.push({q,at:(r.steps||0)+3});
    }
  }
  if(r.combo && r.combo%5===0) toast(t('practice.combo',{n:r.combo}));
  save(); storeLesson(); render();
  const feedback=$('.jfeedback');
  if(feedback && feedback.getBoundingClientRect().bottom>innerHeight) feedback.scrollIntoView({block:'nearest'});
}
function nextTask(defer=false){
  const r=Trip.run, q=r.queue[r.i];
  const teaching=q.kind==='trace';
  if(teaching){
    if(defer){
      // Deferring is not evidence that the learner is ready for a blank pad.
      r.queue=r.queue.filter((task,i)=>i<=r.i || task.id!==q.id || task.kind!=='write');
      // Endless draws from the due list again on every turn. Leave the review
      // due for the next session without immediately offering it again.
      if(r.mode==='endless'){
        if(!r.deferredWriting) r.deferredWriting={};
        r.deferredWriting[q.id]=true;
      }
    }else if(!W.checked || W.verdict!=='ok') return;
  }else{
    if(q.kind==='write' && !W.checked) return;
    if(!r.result && !['discover','study'].includes(q.kind)) return;
  }
  r.seen[q.id]=(r.seen[q.id]||0)+1; r.i++;
  if(teaching || q.kind==='write'){ W.item=null; Trip.writeTask=null; }
  if(r.mode==='endless'){
    r.steps=(r.steps||0)+1;
    const next=extraTask(r);
    // Keep the session size bounded even during long drills.
    if(r.queue.length>40){ r.queue=r.queue.slice(-5); r.i=r.queue.length; }
    r.queue.push(next);
  }
  enterTask();
}
function completeRun(){
  const r=Trip.run;
  if(!r || r.done) return;
  const id=r.region+'-'+r.unit;
  if(r.mode==='lesson') S.route[id]=Math.max(1,S.route[id]||0);
  if(r.mode==='boss' && r.score>=Math.ceil(r.attempts*.8)){
    r.won=true; S.route[id]=2;
    if(regionDone(r.region)){
      const next=REGIONS.findIndex((_,i)=>!regionDone(i));
      if(next>=0) S.set.region=next;
    }
  }
  if(Trip.writeTask){ W.item=null; Trip.writeTask=null; }
  r.done=true; save(); storeLesson(); jpage('lesson');
}
function taskHeading(q){
  if(q.kind==='recognize') return tr('which',{r:KBY[q.id].r});
  const title={listen:'listenAsk',listenText:'listenText',recall:'sound',write:'writing',apply:'highlight',discover:'discovery',study:'reviewWord'};
  return tr(title[q.kind]||q.kind);
}
function audioControl(big=false){
  const r=Trip.run;
  const slow=jt('slow')+(KBY[r.queue[r.i].id]?' ×2':'');
  return `<div class="jplayers">${jbutton('play',icon('audio')+(big?jt('hear'):''),'btn player',`aria-label="${jt('hear')}"`)}${jbutton('slow',slow,'btn small ghost')}</div>`;
}
function modelAnswer(q){
  const w=WORDS.get(q.id);
  if(w){
    const parts=S.set.pace!=='original' && PHRASING[w.jp]?.parts;
    const prompt=parts?parts.map(part=>ja(part,'speech-part')).join(''):ja(w.jp);
    const reading=w.jp.replace(/[、。！？]/g,'')===w.kana?'':ja(w.kana,'subkana');
    return `<span class="jp-text">${prompt}</span>${reading}<strong lang="en">${esc(w.en)}</strong>${w.tip?`<p lang="en">${esc(w.tip)}</p>`:''}`;
  }
  const it=KBY[q.id];
  return `<b>${ja(q.id)} · ${esc(it.r)}</b><p>${esc(mnemonic(it))}</p>`;
}
function questionBody(q,r){
  const kind=q.kind,it=KBY[q.id],word=WORDS.get(q.id);
  if(kind==='discover') return `<div class="discovery"><div>${ja(q.id,'jglyph')}<strong>${it.r}</strong></div>${audioControl()}<p>${esc(mnemonic(it))}</p></div>`;
  if(kind==='study') return `<div class="word-model">${word.prompt?`<p lang="en">${esc(word.prompt)}</p>`:''}${modelAnswer(q)}${audioControl()}</div>`;
  if(kind==='write' || kind==='trace') return '<div id="j-write"></div>';
  if(kind==='recall') return `${ja(q.id,'jglyph')}<form id="j-form" class="type-row">
    <input id="j-input" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="${jt('placeholder')}" aria-label="${jt('sound')}" value="${esc(r.input)}" ${r.result?'disabled':''}>
    ${jbutton('submit',esc(t('check')),'btn primary',r.result?'disabled':'')}</form>`;
  if(kind==='translate') return `<div class="word-model">${r.reveal?modelAnswer(q):ja(word.jp,'jp-text')}</div>`;
  if(kind==='build'){
    const pieces=(selected)=>r.choices.map((x,i)=>!selected&&r.picked.includes(i)?'':jbutton('piece',ja(x),'btn',`data-i="${i}" ${r.result?'disabled':''}`));
    return `<p lang="en">${esc(word.en)}</p><div class="chunks answer-zone">${r.picked.map(i=>pieces(true)[i]).join('')}</div><div class="chunks">${pieces(false).join('')}</div>
      ${jbutton('buildCheck',esc(t('check')),'btn primary wide',r.result||r.picked.length!==r.choices.length?'disabled':'')}`;
  }
  let prompt='';
  if(kind==='listen'||kind==='listenText') prompt=audioControl(true);
  if(kind==='meaning') prompt=ja(word.jp,'jp-text');
  if(kind==='choose') prompt=`<p lang="en">${esc(word.prompt||word.en)}</p>`;
  if(kind==='apply'){
    const w=contextWord(it.ch,UNITS[r.region][r.unit]);
    const text=w?.jp||it.ch;
    prompt=`<div class="jp-text" lang="ja">${[...text].map(c=>c===q.id?'<mark>'+c+'</mark>':c).join('')}</div>${w?`<p lang="en">${esc(w.en)}</p>`:''}`;
  }
  const options=r.choices.map((id,i)=>{
    const w=WORDS.get(id);
    const label=w?(kind==='choose'?ja(w.jp):esc(w.en)):kind==='apply'?KBY[id].r:ja(id);
    const state=!r.result?'':id===q.id?' right':id===r.result.wrong?' wrong':'';
    return jbutton('pick',label,'choice'+state,`data-i="${i}" ${r.result?'disabled':''}`);
  });
  return prompt+`<div class="choices ${word?'text-choices':''}${options.length===3?' three-choices':''}">${options.join('')}</div>`;
}
function lessonSummary(v,r){
  const boss=r.mode==='boss', failed=boss&&!r.won;
  const title=r.won && REGIONS.every((_,i)=>regionDone(i))?'journeyDone':boss?(r.won?(regionDone(r.region)?'chapter':'bossWin'):'bossRetry'):r.mode==='lesson'?'done':'round';
  const words=Object.keys(r.read||{}).map(id=>WORDS.get(id)).filter(w=>w && w.r<3);
  v.innerHTML=`<section class="lesson-summary side-card">
    ${fox(growth(learningCounts()).level)}<h1>${jt(title)}</h1>
    ${r.won?`<p class="new-stamp">${icon('cup')}${REGIONS[r.region]} · ${jt('earned')}</p>`:''}
    <div class="results"><div><b>${r.score} / ${r.attempts}</b>${jt('score')}</div><div><b>${r.best}×</b>${jt('combo')}</div></div>
    ${words.length?`<h2>${jt('newWords')}</h2><div class="words">${words.map(w=>jbutton('word',ja(w.jp)+esc(w.en)+icon('audio'),'btn',`data-word="${w.id}"`)).join('')}</div>`:''}
    ${r.mode==='lesson'||failed?`<p>${jt('bossRule')}</p>`:''}
    ${jprimary(r.mode==='lesson'||failed?'test':'nextLesson',tr(r.mode==='lesson'||failed?'boss':'continue'))}
    <div class="foot-actions">${r.missed.length?jbutton('retry',jt('repeat')):''}${jbutton('home',jt('back'),'btn ghost')}</div>
  </section>`;
}
function renderLesson(v){
  const r=Trip.run;
  if(r.done) return lessonSummary(v,r);
  const q=r.queue[r.i], result=r.result;
  const intro=['discover','study'].includes(q.kind), infinite=r.mode==='endless';
  const count=infinite?jt('question',{n:r.attempts+(result?0:1)}):jt('count',{n:r.i+1,total:r.queue.length});
  const label=r.mode==='boss'?'boss':infinite?'endless':r.mode==='pairs'?'pair':r.mode==='review'?'review':'lesson';
  const teaching=q.kind==='trace', writing=teaching || q.kind==='write';
  if(writing && Trip.writeTask!==q){
    setWrite('kw:'+q.id); W.isNew=false; Trip.writeTask=q;
    restoreLessonInk(r);
  }
  const guided=writing && r.help;
  const retry=writing && W.retry;
  const feedback=result && !retry?`<section class="jfeedback ${result.correct?'yes':'no'}${guided?' guided':''}" role="status">
    <div class="jverdict">${icon(result.correct?'check':'review')}${guided?esc(t('ink.assisted')):jt(result.correct?'knew':r.help?'hintUsed':'miss')}</div>
    ${q.kind!=='write'?modelAnswer(q):''}
    ${q.kind!=='write'&&q.kind!=='listen'&&q.kind!=='listenText'?audioControl(true):''}
    </section>`:'';
  let actions='';
  if(teaching && W.verdict!=='ok'){
    actions=jbutton('defer',esc(t('ink.defer')),'btn ghost ink-move-on');
  }
  else if(teaching || intro || (result && (!writing || W.checked))){
    const label=intro?tr('ready'):r.i===r.queue.length-1&&!infinite?tr('finish'):t('next');
    actions=writing && writingAction()?jbutton('next',esc(label)+icon('arrow'),'btn ghost ink-move-on'):jprimary('next',label);
  }
  else if(q.kind==='translate') actions=r.reveal?`<div class="actions">${jbutton('helped',jt('helped'))}${jbutton('knew',jt('understood'),'btn primary')}</div>`:jprimary('reveal',tr('reveal'));
  else if(q.kind!=='write') actions=jbutton('answer',jt('show'),'btn ghost');
  v.innerHTML=`<div class="lesson-top">${jbutton('pause',icon('close'),'icon-btn',`aria-label="${jt('pause')}"`)}
    <div><strong>${jt(label)}</strong> · ${count}</div><span>${flame} ${r.combo}×</span></div>
    ${infinite?'':jbar(r.i+(result?1:0),r.queue.length)}
    <section class="question-card side-card">
      <h2>${esc(writing?writingTitle():taskHeading(q))}</h2>${questionBody(q,r)}
    </section>
    ${feedback}
    <div class="jactions">${actions}${infinite?jbutton('finish',jt('leave'),'btn ghost'):''}</div>`;
  if(writing) renderWrite($('#j-write'),[KBY[q.id]],true);
  const input=$('#j-input');
  if(input){
    input.addEventListener('input',()=>{r.input=input.value;});
    $('#j-form').addEventListener('submit',e=>{e.preventDefault(); submitRecall();});
  }
}
function submitRecall(){
  const r=Trip.run, q=r.queue[r.i], raw=$('#j-input').value.trim();
  if(!raw || r.result) return;
  r.input=raw;
  const answer=raw.normalize('NFKC').toLowerCase(), it=KBY[q.id];
  const ok=chAccepts(it).includes(answer);
  const other=KANA.find(x=>x.s===it.s && x.r===answer);
  scoreTask(ok,!ok?other?.ch:null);
}
function journeyKey(e){
  if(e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || $('#options').open) return;
  if(e.key==='Escape'){ journeyHome(); return; }
  if(e.target.closest('input,button,textarea,select')) return;
  const b=/^[1-4]$/.test(e.key)?document.querySelectorAll('[data-j=pick]')[+e.key-1]:
    [' ','Enter'].includes(e.key)?$('.ink-again')||$('[data-j=next]'):null;
  if(b && !b.disabled){ e.preventDefault(); b.click(); }
}
function journeyAction(button){
  const {j,region,target,i,pair,word}=button.dataset;
  const r=Trip.run, q=r?.queue[r.i], stop=nextStop();
  switch(j){
    case 'home': return journeyHome();
    case 'map': return jpage('map');
    case 'target': Trip.from=S.set.tab; S.set.tab='journey'; return jpage('target');
    case 'setTarget': S.set.target=+target; S.set.tab=Trip.from||'journey'; save(); return journeyHome();
    case 'region':
      if(r && !r.done && r.region!==+region) return requestRun(stamp(+region,nextUnit(+region))===1?'boss':'lesson',+region);
      S.set.region=+region; save(); return journeyHome();
    case 'replace':{
      const a=Trip.pending; discardJourney();
      return requestRun(a.mode,a.region,a.unit,a.pair,a.queue);
    }
    case 'begin': case 'nextLesson': return requestRun(stop.mode);
    case 'endless': return requestRun('endless');
    case 'pairs': return requestRun('pairs',S.set.region,undefined,pair);
    case 'review': return requestRun('review');
    case 'boss': return requestRun('boss');
    case 'test': return requestRun('boss',r.region,r.unit);
    case 'retry': return requestRun('review',r.region,r.unit,null,r.missed);
    case 'resume': return enterTask(true);
    case 'pause': return journeyHome();
    case 'finish': return completeRun();
    case 'play': case 'slow': return playJourney(WORDS.get(q.id)?.jp||q.id,j==='slow');
    case 'word': return playJourney(WORDS.get(word).jp);
    case 'defer': if(q.kind==='trace') return nextTask(true); return;
    case 'next': return nextTask();
    case 'pick': return scoreTask(r.choices[i]===q.id,r.choices[i]===q.id?null:r.choices[i]);
    case 'answer': useJourneyHint(); return scoreTask(false);
    case 'submit': return submitRecall();
    case 'reveal': r.reveal=true; storeLesson(); return render();
    case 'helped': useJourneyHint(); return scoreTask(false);
    case 'knew': return scoreTask(true);
    case 'piece':{
      const index=r.picked.indexOf(+i);
      if(index===-1) r.picked.push(+i); else r.picked.splice(index,1);
      storeLesson(); return render();
    }
    case 'buildCheck': return scoreTask(r.picked.map(i=>r.choices[i]).join('')===WORDS.get(q.id).jp.replace(/[、。！？]/g,''));
  }
}
