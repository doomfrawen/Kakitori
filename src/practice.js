// Study controls shared by the phone and desktop layouts.
const icons={
  journey:'<path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/>',
  pin:'<path d="M20 10q0 5-8 12Q4 15 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="2.8"/>',
  arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  endless:'<path d="M12 12C8 6 2 5 2 12s6 6 10 0 10-7 10 0-6 6-10 0z"/>',
  star:'<path d="M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>',
  target:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  cup:'<path d="M6 3h12v6a6 6 0 0 1-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v5M8 21h8"/>',
  kana:'<path d="M4 6h14M10 3Q8 17 12 20M17 8Q12 20 6 20C.5 20 5 11 14 11C23 11 23 19 16 21"/>',
  verbs:'<path d="M12 6C10 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-8-1-10 1v14"/>',
  foundations:'<path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  progress:'<rect x="3" y="13" width="4" height="8" rx="1.5"/><rect x="10" y="8" width="4" height="13" rx="1.5"/><rect x="17" y="3" width="4" height="18" rx="1.5"/>',
  settings:'<circle cx="12" cy="12" r="3.2"/><path d="M10 2h4l.6 2.6 2.3 1.3 2.5-.8 2 3.5-1.9 1.9v3l1.9 1.9-2 3.5-2.5-.8-2.3 1.3L14 22h-4l-.6-2.6-2.3-1.3-2.5.8-2-3.5 1.9-1.9v-3L2.6 8.6l2-3.5 2.5.8 2.3-1.3z"/>',
  sliders:'<path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2.5"/><circle cx="16" cy="17" r="2.5"/>',
  cards:'<rect x="8" y="6" width="13" height="15" rx="2.5"/><path d="M5 17l-2.5-11A2.5 2.5 0 0 1 5 3l9-1q2-.2 2.5 1"/>',
  quiz:'<path d="M6 19a9 9 0 1 1 5 2q-1 0-3-.7L3 22l1.6-5"/><path d="M9.5 9a2.6 2.6 0 1 1 4 2.3Q12 12 12 13.5M12 16.8v.1"/>',
  write:'<path d="M3 21l1-5L17 3a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L8 20zM15 5l4 4M12 21h9"/>',
  chart:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  learn:'<path d="M2 9l10-5 10 5-10 5zM6 12v5q6 5 12 0v-5M22 10v6"/>',
  drill:'<path d="M3 7h17l-4-4M21 17H4l4 4"/>',
  look:'<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>',
  down:'<path d="M6 9l6 6 6-6"/>',
  spark:'<path fill="currentColor" stroke="none" d="M10 2Q11.5 11 20 12Q11.5 13 10 22Q8.5 13 0 12Q8.5 11 10 2M19 0Q20 5 24 5Q20 6 19 10Q18 6 14 5Q18 5 19 0M19 16Q20 19 23 20Q20 21 19 24Q18 21 15 20Q18 19 19 16"/>',
  review:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6"/>',
  audio:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8q3 4 0 8M19 5q6 7 0 14"/>',
  focus:'<path d="M9 4H5Q4 4 4 5v4M15 4h4q1 0 1 1v4M4 15v4q0 1 1 1h4M20 15v4q0 1-1 1h-4"/>',
  exit:'<path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6"/>',
  check:'<path d="M5 12l5 5L20 6" stroke-width="3"/>',
  close:'<path d="M6 6l12 12M6 18L18 6"/>',
  flip:'<path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>'
};
function icon(id){
  return '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+icons[id]+'</svg>';
}
const flame='<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path fill="#ff822f" d="M4 12q.5-3.4 4-6-.7 3 1 4.2Q14 6 11 0Q18 2 18 10l2-2q6 15-8 15Q2 23 4 12"/><path fill="#ffcf49" d="M8 18q0-1 4-6 4 4 4 6a4 4 0 0 1-8 0"/></svg>';
function initPractice(){
  document.querySelectorAll('[data-tab]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.tab)));
  $('#gear').innerHTML=icon('settings');
  const dialog=$('#options');
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
  });
  dialog.addEventListener('close',()=>{
    if(R.from) $(R.from)?.focus({preventScroll:true});
    R.from=null;
  });
  window.speechSynthesis?.addEventListener('voiceschanged',()=>{
    const tools=$('.card-tools');
    if(tools && !tools.querySelector('[data-act="listen"]')) tools.insertAdjacentHTML('afterbegin',voiceButton());
  });
}
function landscape(){ return '<svg class="vista" aria-hidden="true" viewBox="0 0 720 220" preserveAspectRatio="none"><use href="#vista"/></svg>'; }
function reviewCount(){ return S.day.date===today()?Number(S.day.count)||0:0; }
function week(){
  const day=(new Date().getDay()+6)%7;
  // Older saves have a streak but no per-day history. Mark known active days
  // without guessing how many reviews they contained.
  const last=[0,1,2,3,4,5,6].find(offset=>dayStr(calendarDay(-offset))===S.day.date);
  const label=new Intl.DateTimeFormat(LANG,{weekday:'narrow'});
  const full=new Intl.DateTimeFormat(LANG,{weekday:'long',month:'short',day:'numeric'});
  return Array.from({length:7},(_,i)=>{
    const date=calendarDay(i-day);
    const n=dayStr(date)===S.day.date?S.day.count:S.day.history?.[dayStr(date)]||0;
    const active=n || (last!==undefined && day-i>=last && day-i<last+S.day.streak);
    const title=esc(n?t('goal.day',{date:full.format(date),n}):full.format(date));
    return `<li class="${i===day?'now':''} ${active?'active':''}" title="${title}" aria-label="${title}" ${i===day?'aria-current="date"':''}><span>${label.format(date)}</span><i>${active?icon('check'):''}</i></li>`;
  }).join('');
}
function goalCard(){
  const n=reviewCount(), goal=S.set.goal;
  return `<section class="side-card goal-card ${n>=goal?'achieved':''}">
    <svg class="reader" viewBox="0 0 152 118" aria-hidden="true"><use href="#reader"/></svg>
    <div class="goal-head"><h2>${esc(t('goal.title'))}</h2><button class="icon-btn" data-act="goal" title="${esc(t('goal.edit'))}" aria-label="${esc(t('goal.edit'))}">${icon('write')}</button></div>
    <div class="goal-count"><b>${n}</b><strong>/ ${goal}</strong> ${esc(t('goal.reviews'))}</div>
    <div class="goal-bar" role="progressbar" aria-label="${esc(t('goal.title'))}" aria-valuenow="${Math.min(n,goal)}" aria-valuemin="0" aria-valuemax="${goal}"><div style="width:${Math.min(100,n*100/goal)}%"></div></div>
    <ol class="week">${week()}</ol>
  </section>`;
}
function scriptMenu(){
  return `<label class="script-menu"><span>${esc(t('script.'+S.set.script))}</span>${icon('down')}<select id="script" data-chg="script" aria-label="${esc(t('tab.kana'))}">
    ${['h','k','b'].map(s=>`<option value="${s}" ${s===S.set.script?'selected':''}>${esc(t('script.'+s))}</option>`).join('')}
  </select></label>`;
}
function directionButton(){
  return `<button class="swap" data-act="swap">${icon('drill')}${esc(t('dir.'+S.set.dir))}</button>`;
}
function addRowButton(pool){
  const next=ROWS.find(row=>!S.set.rows.includes(row.id));
  if(!next || !pool.length || !pool.every(it=>level('kr:'+it.ch)>=2)) return '';
  return `<button class="btn small wide" data-act="rowtoggle" data-row="${next.id}">+ ${esc(t('practice.addrow',{row:rowLabel(next)}))}</button>`;
}
function setCard(){
  const pool=kanaPool(), writing=S.set.kmode==='write';
  // Only highlight the question on the front if it doesn't expose the answer.
  const current=S.set.kmode==='cards' && (S.set.dir==='k2r'||C.flipped)?C.item:null;
  const grid=pool.map(it=>{
    const lv=level((writing?'kw:':'kr:')+it.ch);
    return `<button data-act="kopen" data-ch="${it.ch}" class="tile lv${lv}" ${it===current?'aria-current="true"':''} aria-label="${it.ch} · ${esc(lvName(lv))}">${ja(it.ch)}</button>`;
  }).join('');
  return `<section class="side-card set-card">
    <div class="set-head"><h2>${esc(t('practice.set'))}</h2><button class="edit" data-act="rows">${icon('sliders')}${esc(t('practice.edit'))}</button></div>
    ${grid?`<div class="set-grid">${grid}</div>`:`<p>${esc(t('rows.empty'))}</p>`}
    ${addRowButton(pool)}
    ${writing?'':`<div class="direction">${esc(t('practice.direction'))}${directionButton()}</div>`}
  </section>`;
}
function renderPractice(){
  const active=S.set.tab, kana=active==='kana';
  if(!$('.kana-card')) R.focus=false;
  document.body.classList.toggle('focused',R.focus);
  document.body.dataset.tab=active;
  const side=$('#practice');
  const previous=side.querySelector('.goal-bar div')?.style.width;
  const scroll=side.querySelector('.set-grid')?.scrollTop||0;
  document.body.classList.toggle('session',inLesson());
  side.innerHTML=active==='settings'||R.focus||inLesson()?'':goalCard()+(active==='journey'?missionSide():'')+(kana && S.set.kmode!=='chart'?setCard():'');
  const bar=side.querySelector('.goal-bar div');
  if(bar && previous && !reducedMotion() && previous!==bar.style.width && bar.animate)
    bar.animate([{width:previous},{width:bar.style.width}],{duration:350,easing:'ease-out'});
  const grid=side.querySelector('.set-grid');
  if(grid){
    const tile=grid.querySelector('[aria-current]');
    grid.scrollTop=scroll;
    if(tile && (tile.offsetTop<scroll || tile.offsetTop+tile.offsetHeight>scroll+grid.clientHeight))
      grid.scrollTop=tile.offsetTop;
  }
}
function showOptions(type,previous,opener){
  const rows=type==='rows', dialog=$('#options');
  if(!dialog.open) R.from=rows?(opener.classList.contains('mobile-edit')?'.mobile-edit':'.set-head .edit')
    :(opener.classList.contains('mini-goal')?'.mini-goal':'.goal-head button');
  const scroll=dialog.open?dialog.scrollTop:0;
  dialog.innerHTML=`<div class="set-head"><h2 id="option-title">${esc(t(rows?'practice.set':'goal.edit'))}</h2>
    <button class="icon-btn" data-act="closeoptions" aria-label="${esc(t('close'))}">${icon('close')}</button></div>
    ${rows?rowsPanel():`<div class="goal-options">${GOALS.map(n=>`<button class="btn" data-act="setgoal" data-goal="${n}" aria-pressed="${S.set.goal===n}">${n} ${esc(t('goal.reviews'))}</button>`).join('')}</div>`}`;
  if(!dialog.open){ dialog.showModal(); dialog.scrollTop=0; }
  if(previous){
    const {row,p}=previous.dataset;
    const b=dialog.querySelector(row?`[data-row="${row}"]`:`[data-p="${p}"]`);
    dialog.scrollTop=scroll; b?.focus({preventScroll:true});
  }
}
function revealButton(act){
  const prompt=act==='lflip'?'learn.say':S.set.dir==='k2r'?'practice.recall':'practice.picture';
  return `<button class="btn primary reveal" data-act="${act}">${icon('flip')}${esc(t('practice.flip'))}<kbd>${esc(t('practice.space'))}</kbd></button>
    <p class="tap-note">${esc(t(prompt))}</p>`;
}
function nameFlash(flipped){
  const flash=$('.flash');
  const front=flash.querySelector('.front'),back=flash.querySelector('.back');
  front.setAttribute('aria-hidden',flipped);
  back.setAttribute('aria-hidden',!flipped);
  const words=[];
  const walker=document.createTreeWalker(flipped?back:front,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()) words.push(walker.currentNode.data.trim());
  if(flash.classList.contains('kana-card') && S.set.script==='b') words.unshift(t('script.'+C.item.s));
  const name=words.filter(Boolean).join(' ');
  flash.setAttribute('aria-label',name+' · '+t(flipped?'card.answer':'practice.flip'));
  $('#announce').textContent=name;
}
function flipCard(card,act){
  card.flipped=!card.flipped;
  $('.flash').classList.toggle('flipped',card.flipped);
  $('#below').innerHTML=card.flipped?gradeButtons(card.key,act):revealButton(card===C?'flip':'lflip');
  nameFlash(card.flipped);
  if(card===C && S.set.dir==='r2k') renderPractice();
}
function japaneseVoice(){
  return window.speechSynthesis?.getVoices().find(v=>/^ja(-|_|$)/i.test(v.lang) && v.localService);
}
function voiceButton(){
  if(!japaneseVoice() && !CLIPS[kataToHira(C.item?.ch||'')] && !NATIVE?.hasJapaneseVoice?.()) return '';
  return `<button class="icon-btn" data-act="listen" title="${esc(t('practice.audio'))}" aria-label="${esc(t('practice.audio'))}">${icon('audio')}</button>`;
}
function speakKana(){ playJourney(C.item.ch); }
function practiceKey(e){
  if($('#options').open || e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
    e.target.closest('input,textarea,select,[contenteditable],summary')) return;
  if(e.key==='Escape' && R.focus){ ACT.focus(); return; }
  const focused=e.target.closest('button');
  let b=null;
  if(e.key===' ' && !focused) b=$('.flash')||$('[data-foundation="reveal"]')||$('[data-act="qnext"]');
  if(/^[1-4]$/.test(e.key)){
    const actions='.grades button, [data-act="qpick"], [data-act="dpick"], [data-foundation="again"], [data-foundation="remembered"]';
    b=document.querySelectorAll(actions)[+e.key-1];
  }
  if(b && !b.disabled){ e.preventDefault(); b.click(); }
}
