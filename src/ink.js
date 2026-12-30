// The drawing surface and the comparison use the same 109-unit kana grid.
function nextWrite(pool){
  setWrite(pickKey(pool.map(it=>'kw:'+it.ch), W.key, false));
}
function setWrite(k){
  W.key=k; W.item=KBY[k.slice(3)]; W.strokes=[]; W.cur=null; W.checked=false; W.marks=null; W.msg=''; W.verdict='';
  W.showHint=false; W.isNew=!S.srs[k]; W.introPlayed=false; W.orderShown=false; W.anim=(W.anim||0)+1; W.suggest=null;
  W.teaching=inLesson() && Trip.run.queue[Trip.run.i].kind==='trace';
  W.selected=null; W.trace=W.teaching || (!inLesson() && S.set.trace);
  W.retry=''; W.guided=W.trace;
}
// Only the current question's ink is kept on the device. A resumption
// reuses the original evaluation even if the learner changed difficulty.
function saveLessonInk(){
  if(!inLesson() || !Trip.writeTask) return;
  Trip.run.ink={trace:W.trace,strokes:W.strokes,marks:W.marks,msg:W.msg,
    retry:W.retry,checked:W.checked,verdict:W.verdict};
  storeLesson();
}
function restoreLessonInk(run){
  const ink=run.ink;
  if(ink && Array.isArray(ink.strokes) && ink.strokes.every(st=>Array.isArray(st) && st.length &&
    st.every(p=>Array.isArray(p) && p.length===2 && p.every(Number.isFinite)))){
    W.strokes=ink.strokes;
    if(run.result && ['trace','memory'].includes(ink.retry)) W.retry=ink.retry;
    W.trace=W.teaching || (W.retry ? W.retry==='trace' : !!ink.trace && !!run.help);
    W.guided=W.teaching || (W.retry ? W.trace : !!run.help);
    W.introPlayed=W.strokes.length>0;
  }
  if(W.teaching ? ink?.checked : run.result && (!W.retry || ink.checked)){
    W.checked=true;
    W.marks=Array.isArray(ink?.marks)?ink.marks:null;
    W.msg=ink?.msg || t('cmp.model',{strokes:tn('strokes',strokeCount(W.item.ch))});
    W.verdict=(W.teaching || W.retry?ink.verdict==='ok':run.result.ok)?'ok':W.strokes.length?'off':'';
  }
}
// Retries are extra practice on the same prompt. Never change the original
// answer or the learner's saved tracing preference during a retry.
function retryWriting(phase){
  if(!W.item || (!W.checked && W.retry!=='trace')) return;
  W.strokes=[]; W.cur=null; W.pid=null; W.selected=null; W.marks=null;
  W.checked=false; W.verdict=''; W.msg=''; W.suggest=null;
  W.retry=W.teaching?'':phase; W.trace=W.teaching || phase==='trace'; W.guided=W.trace;
  W.orderShown=false; W.introPlayed=true; W.showHint=false; W.anim++;
  saveLessonInk(); render();
  if(inLesson()) window.scrollTo(0,0);
  else $('#cell')?.scrollIntoView({block:'center'});
}
function writingTitle(){
  if(W.teaching) return t('ink.learnTrace');
  if(W.checked) return t('writing');
  if(W.retry==='trace') return t('ink.traceFirst');
  if(W.retry==='memory') return t('ink.fromMemory');
  return W.guided?t('writing'):tr('writing');
}
function writingAction(){
  if(!W.checked) return '';
  if(W.verdict!=='ok') return 'tryagain';
  if(W.guided && !W.teaching) return 'trymemory';
  return '';
}
function checkWriting(){
  const result=compareStrokes(W.strokes,W.item.ch);
  W.checked=true; W.cur=null; W.anim++; W.marks=result.marks; W.msg=result.msg;
  W.verdict=result.pass?'ok':W.strokes.length?'off':'';
  if(result.pass && (W.retry || W.guided)) W.msg=t(W.guided?'ink.traced':'ink.recovered');
  if(result.pass && W.trace){
    const ch=W.item.ch;
    if(!S.traced[ch]){ S.traced[ch]=true; save(); }
    if(W.teaching){
      const r=Trip.run;
      const later=r.queue.slice(r.i+1).some(q=>q.kind==='write' && q.id===ch);
      W.msg=t(later?'ink.traceDone':'ink.traceSaved');
    }
  }
  W.suggest=result.pass?1:0;
  return result;
}
function markGuided(){
  W.guided=true;
  if(W.teaching) return;
  if(W.retry){
    if(W.retry==='memory'){
      W.retry='trace'; W.trace=true; W.anim++; W.orderShown=false;
      saveLessonInk(); render();
    }
    return;
  }
  if(!inLesson()) return;
  useJourneyHint();
  const heading=$('.question-card h2');
  if(heading) heading.textContent=t('writing');
  const note=$('#ink-hint');
  if(note) note.textContent=t('ink.assisted');
}
function toggleTrace(){
  if(W.checked || W.teaching) return;
  if(W.retry){ markGuided(); return; }
  W.trace=!W.trace; W.anim++; W.orderShown=false;
  if(W.trace) markGuided();
  if(inLesson()){
    saveLessonInk();
  }else{
    S.set.trace=W.trace;
    writeLocal();
  }
  const b=$('[data-act="trace"]');
  b.setAttribute('aria-pressed',W.trace);
  b.querySelector('span').textContent=t(W.trace?'ink.hide':'trace');
  renderGuide();
}
function updatePen(){
  W.cur=null; drawInk(); saveLessonInk();
  const button=$('[data-act="check"]');
  if(button){
    const tracing=W.teaching || W.retry==='trace';
    button.textContent=t(W.strokes.length || tracing?'check':'showme');
    button.disabled=tracing && !W.strokes.length;
  }
}
function inkGrid(){
  return '<svg class="grid" viewBox="0 0 109 109" aria-hidden="true"><line x1="54.5" y1="0" x2="54.5" y2="109"/><line x1="0" y1="54.5" x2="109" y2="54.5"/></svg>';
}
function drawingPad(lesson){
  const tracing=W.teaching || W.retry==='trace';
  const note=W.teaching?'ink.traceLesson':W.retry?(lesson?'ink.retryNote':'ink.keep'):W.guided?'ink.assisted':'ink.hint';
  return `<div class="cell-wrap"><div class="cell" id="cell">
      ${inkGrid()}
      <svg class="guide" id="guide" viewBox="0 0 109 109" aria-hidden="true"></svg>
      <canvas id="ink" role="img" aria-label="${esc(t('write.aria'))}"></canvas>
    </div></div>
    <div class="tools ink-tools${W.teaching?' teaching-tools':''}">
      <button class="tool" data-act="undo">${esc(t('undo'))}</button>
      <button class="tool" data-act="clear">${esc(t('tool.clear'))}</button>
      ${W.teaching?'':tracing?`<button class="tool" data-act="trymemory">${esc(t('ink.skip'))}</button>`:
        `<button class="tool" data-act="trace" aria-pressed="${W.trace}">${icon('write')}<span>${esc(t(W.trace?'ink.hide':'trace'))}</span></button>`}
      <button class="tool" data-act="order">${esc(t('order'))}</button>
    </div>
    ${lesson || W.retry?`<p id="ink-hint" aria-live="polite">${esc(t(note))}</p>`:''}
    <div class="actions"><button class="btn primary" data-act="check" ${tracing && !W.strokes.length?'disabled':''}>${esc(t(W.strokes.length || tracing?'check':'showme'))}</button></div>`;
}
function strokeClass(i){
  return W.marks ? (W.marks[i]?'matched':'missed') : '';
}
function inkReview(lesson){
  const yours=W.strokes.length>0, action=writingAction();
  const memory=action==='trymemory';
  const scores=W.marks?.map((ok,i)=>{
    const label=esc(t(ok?'ink.right':'ink.retry',{n:i+1}));
    return `<button class="stroke-tag ${strokeClass(i)}" data-act="selectstroke" data-index="${i}"
      aria-pressed="${W.selected===i}" aria-label="${label}" title="${label}">${i+1}${icon(ok?'check':'close')}</button>`;
  }).join('');
  return `<div class="ink-review${yours?' paired':''}">
    ${yours?`<figure>
      <figcaption>${esc(t('ink.yours'))}</figcaption>
      <div class="cell" id="cell">${inkGrid()}
        <canvas id="ink" role="img" aria-label="${esc(t('ink.yours'))}"></canvas>
        <svg id="stroke-starts" viewBox="0 0 109 109" aria-hidden="true"></svg>
      </div>
    </figure>`:''}
    <figure>
      <figcaption>${esc(t('ink.model'))}</figcaption>
      <div class="cell">${inkGrid()}
        <svg id="answer" class="answer" viewBox="0 0 109 109" role="img" aria-label="${esc(t('ink.model'))}"></svg>
      </div>
    </figure>
  </div>
  ${scores?`<div class="stroke-tags">${scores}</div>
    ${W.marks.length>1?`<p class="focus-note">${esc(t('ink.focus'))}</p>`:''}`:''}
  <p class="feedback ${W.verdict}" aria-live="polite">${esc(W.msg)}</p>
  <div class="ink-choices">
    <button class="tool ink-replay" data-act="order">${icon('review')}${esc(t('order'))}</button>
    ${action?`<button class="btn primary ink-again" data-act="${action}">${icon(memory?'arrow':'write')}${esc(t(memory?'ink.tryMemory':'ink.tryAgain'))}</button>`:''}
  </div>
  ${lesson?'':`<div class="actions">
    <button class="btn bad${W.suggest===0?' suggest':''}" data-act="wgrade" data-g="0">${esc(t('missed'))}</button>
    <button class="btn good${W.suggest===1?' suggest':''}" data-act="wgrade" data-g="1">${esc(t('gotit'))}</button>
  </div>`}`;
}
function renderWrite(stage,pool,lesson=false){
  if(!W.item || !pool.includes(W.item)) nextWrite(pool);
  const it=W.item; const n=strokeCount(it.ch);
  const showHint = !lesson && !W.retry && !W.checked && (W.showHint || W.isNew);
  stage.innerHTML = `
    ${!lesson && W.retry && !W.checked?`<h2 class="retry-heading">${esc(writingTitle())}</h2>`:''}
    <div class="prompt">
      <div class="pl"><span class="sound">${esc(it.r)}</span><span class="in-script">${esc(t(it.s==='h'?'in.h':'in.k'))}${W.isNew?`<span class="new-tag">${esc(t('new'))}</span>`:''}</span></div>
      ${W.isNew||lesson||W.checked||W.retry?'':`<button class="btn small ghost" data-act="hint" aria-expanded="${W.showHint}">${esc(t(W.showHint?'hint.hide':'hint'))}</button>`}
    </div>
    ${showHint?`<p class="hint">${esc(mnemonic(it))}${esc(t('mn.sep'))}${esc(t('hint.strokes',{strokes:tn('strokes', n)}))}</p>`:''}
    ${W.checked?inkReview(lesson):drawingPad(lesson)}`;
  if($('#ink')) mountCanvas();
  if(W.checked) renderAnswer();
}
function mountCanvas(){
  const cv=$('#ink');
  W.cv=cv; W.ctx=cv.getContext('2d');
  const size=()=>{
    const r=cv.getBoundingClientRect();
    if(!r.width) return;
    const dpr=window.devicePixelRatio||1;
    cv.width=Math.round(r.width*dpr); cv.height=Math.round(r.height*dpr);
    W.sc=cv.width/109; drawInk();
  };
  size();
  W.ro=new ResizeObserver(size); W.ro.observe(cv);
  if(W.checked) return;
  cv.addEventListener('pointerdown', pDown);
  cv.addEventListener('pointermove', pMove);
  cv.addEventListener('pointerup', pUp);
  cv.addEventListener('pointercancel', pUp);
  cv.addEventListener('contextmenu', e=>e.preventDefault());
  renderGuide();
  if((W.isNew || W.teaching) && !W.introPlayed){ W.introPlayed=true; playOrder(); }
}
function renderGuide(){
  const g=$('#guide'); if(!g) return;
  const d=STROKES[W.item.ch];
  g.innerHTML = W.trace ? d.p.map(p=>`<path d="${p}"/>`).join('')+
    d.n.map(([x,y],i)=>`<text x="${x}" y="${y}">${i+1}</text>`).join('') : '';
}
function playOrder(){
  const g=W.checked ? $('#answer') : $('#guide'); if(!g||!W.item) return;
  const token=++W.anim; const d=STROKES[W.item.ch];
  g.innerHTML = d.p.map(p=>`<path class="anim" d="${p}"/>`).join('');
  W.orderShown=true;
  const paths=[...g.querySelectorAll('path')];
  const addNum=i=>{ const t=document.createElementNS('http://www.w3.org/2000/svg','text'); t.setAttribute('x',d.n[i][0]); t.setAttribute('y',d.n[i][1]); t.textContent=i+1; g.appendChild(t); };
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){ paths.forEach((p,i)=>addNum(i)); return; }
  paths.forEach(p=>{ const L=p.getTotalLength(); p.style.strokeDasharray=L; p.style.strokeDashoffset=L; });
  let t=200;
  paths.forEach((p,i)=>{
    const L=p.getTotalLength(); const dur=Math.max(380, L*9);
    setTimeout(()=>{ if(token!==W.anim) return; p.style.transition=`stroke-dashoffset ${dur}ms ease-in-out`; p.style.strokeDashoffset='0'; addNum(i); }, t);
    t+=dur+200;
  });
  if(W.teaching && !W.checked) setTimeout(()=>{
    if(token===W.anim && g.isConnected){ W.orderShown=false; renderGuide(); }
  },t);
}
function focusStroke(index){
  W.anim++;
  W.selected=W.selected===index?null:index;
  document.querySelectorAll('.stroke-tag').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.index===W.selected));
  drawInk(); renderAnswer();
}
function renderAnswer(){
  const d=STROKES[W.item.ch], starts=$('#stroke-starts');
  const target=i=>W.marks?`data-act="selectstroke" data-index="${i}"`:'';
  const muted=i=>W.selected!=null && i!==W.selected?'fade':'';
  $('#answer').innerHTML=d.p.map((p,i)=>`<path ${target(i)} class="${muted(i)}" d="${p}"/>`).join('')+
    d.n.map(([x,y],i)=>`<text ${target(i)} x="${x}" y="${y}" class="${muted(i)}">${i+1}</text>`).join('');
  if(starts){
    starts.innerHTML=W.strokes.map((st,i)=>{
      const [x,y]=st[0];
      const left=Math.min(100,Math.max(2,x-8)), top=Math.min(106,Math.max(9,y-2));
      return `<text ${target(i)} x="${left}" y="${top}" class="${strokeClass(i)} ${muted(i)}">${i+1}</text>`;
    }).join('');
  }
}
function evPt(e){ const r=W.cv.getBoundingClientRect(); return [(e.clientX-r.left)*109/r.width, (e.clientY-r.top)*109/r.height]; }
function pDown(e){
  if(W.checked || W.cur) return;
  if(e.pointerType==='mouse' && e.button!==0) return;
  e.preventDefault();
  try{ W.cv.setPointerCapture(e.pointerId); }catch(_){}
  W.pid=e.pointerId; W.cur=[evPt(e)]; W.strokes.push(W.cur);
  if(W.orderShown){ W.anim++; W.orderShown=false; renderGuide(); }
  drawInk();
  const btn=$('[data-act="check"]'); if(btn){ btn.disabled=false; btn.textContent=t('check'); }
}
function pMove(e){
  if(!W.cur || e.pointerId!==W.pid) return;
  e.preventDefault();
  const evs=(e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
  evs.forEach(ev=>W.cur.push(evPt(ev)));
  drawInk();
}
function pUp(e){ if(!W.cur || e.pointerId!==W.pid) return; W.pid=null; updatePen(); }
function drawInk(){
  if(!W.ctx||!W.sc) return;
  const c=W.ctx, s=W.sc; c.clearRect(0,0,W.cv.width,W.cv.height);
  const cs=getComputedStyle(document.documentElement);
  const color=name=>cs.getPropertyValue(name).trim();
  c.lineCap='round'; c.lineJoin='round'; c.lineWidth=4.4*s;
  (W.strokes||[]).forEach((st,i)=>{
    c.globalAlpha=W.selected==null || W.selected===i?1:.16;
    c.strokeStyle=c.fillStyle=color(W.marks?(W.marks[i]?'--good':'--pen'):'--ink');
    if(st.length===1){ c.beginPath(); c.arc(st[0][0]*s, st[0][1]*s, 2.2*s, 0, Math.PI*2); c.fill(); return; }
    c.beginPath(); c.moveTo(st[0][0]*s, st[0][1]*s);
    for(let j=1;j<st.length-1;j++){ const mx=(st[j][0]+st[j+1][0])/2, my=(st[j][1]+st[j+1][1])/2; c.quadraticCurveTo(st[j][0]*s, st[j][1]*s, mx*s, my*s); }
    const last=st[st.length-1]; c.lineTo(last[0]*s, last[1]*s); c.stroke();
  });
}
