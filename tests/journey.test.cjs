// Browser checks against the offline build. Run with node --test tests/journey.test.cjs.
const {test,before,after,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');

let server,browser,page,url;
const errors=[];
const stored=key=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const state=()=>stored('renshu-v1');
const run=()=>stored('kakitori.lesson.v2');
const click=selector=>page.locator(selector).click();
const action=name=>click('[data-j="'+name+'"]');
const text=selector=>page.locator(selector).innerText();
const count=selector=>page.locator(selector).count();

before(async()=>{
  const html=readFileSync(join(__dirname,'../docs/index.html'));
  server=createServer((req,res)=>{
    if(req.url==='/'){ res.writeHead(200,{'Content-Type':'text/html'}); res.end(html); }
    else { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  url='http://127.0.0.1:'+server.address().port+'/';
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
});
after(async()=>{ await browser?.close(); server?.close(); });
afterEach(async()=>{
  await page?.close();
  assert.deepEqual(errors.splice(0),[]);
});
async function open(saved,options={},initialPlayback){
  page=await browser.newPage({locale:'en-US',reducedMotion:'reduce',...options});
  page.setDefaultTimeout(4000);
  // Navigation includes the whole offline speech library. Keep UI timeouts separate.
  page.setDefaultNavigationTimeout(20000);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{ if(msg.text().includes('Kakitori: missing text')) errors.push(msg.text()); });
  if(initialPlayback!==undefined) await page.addInitScript(androidAudio,initialPlayback);
  await page.goto(url);
  if(saved){
    await page.evaluate(data=>localStorage.setItem('renshu-v1',JSON.stringify(data)),saved);
    await page.reload();
  }
  await page.evaluate(()=>document.fonts.ready);
}
// Exercise the real study UI with the read-only playback signal supplied by Android.
function androidAudio(playing){
  Object.defineProperty(window,'RENSHU_PLATFORM',{value:'android'});
  window.checks=0;
  window.playing=playing;
  window.KakitoriNative={isMusicPlaying(){
    window.checks++;
    if(window.playing===null) throw Error('No audio service');
    return window.playing;
  }};
}
test('music notice on launch is localized, nonblocking and not repeated by lessons or replay',async()=>{
  await open(null,{locale:'es-MX',viewport:{width:360,height:760}},true);
  assert.match(await text('#toast.show'),/música/);
  assert.equal(await page.locator('#toast').evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  await action('begin');
  await action('play');
  await action('slow');
  assert.equal(await text('.discovery .jglyph'),'い');
  assert.equal(await page.evaluate(()=>window.checks),1);
  await page.locator('#toast.show').waitFor({state:'detached'});
  await action('pause');
  await action('resume');
  assert.equal(await count('#toast.show'),0);
});
test('quiet launch stays quiet until a practice start detects music before the first clip',async()=>{
  await open(null,{},false);
  assert.equal(await count('#toast.show'),0);
  await page.evaluate(()=>{
    window.playing=true;
    window.checksAtPlay=[];
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){
      window.checksAtPlay.push(window.checks);
      return play.call(this);
    };
  });
  assert.equal(await count('#toast.show'),0);
  await action('begin');
  assert.match(await text('#toast.show'),/Music/);
  assert.deepEqual(await page.evaluate(()=>window.checksAtPlay),[2]);
});
test('unavailable Android audio service does not block practice or report a false alert',async()=>{
  await open(null,{},null);
  await action('begin');
  assert.equal(await text('.discovery .jglyph'),'い');
  assert.equal(await count('#toast.show'),0);
});
test('a device voice preview is not mistaken for background music',async()=>{
  await open(null,{},false);
  await page.evaluate(()=>{
    Object.assign(window.KakitoriNative,{
      hasJapaneseVoice:()=>true,playJapanese:()=>{window.playing=true;return true;},stopJapanese:()=>{}
    });
  });
  await click('#gear');
  await page.selectOption('#set-voice','device');
  await click('[data-act=voicepreview][data-text="か"]');
  assert.equal(await page.evaluate(()=>window.playing),true);
  await click('[data-tab=kana]');
  assert.equal(await page.evaluate(()=>window.checks),1);
  assert.equal(await count('#toast.show'),0);
});
async function region(r){
  await click('.view-title [data-j=map]');
  assert.equal(await count('.stop-row'),8);
  await click('.stop-row[data-region="'+r+'"]');
}
async function typeReading(value){
  await page.locator('#j-input').fill(value);
  await page.locator('#j-input').press('Enter');
}
async function pick(label){
  await page.locator('.choices').getByRole('button',{name:label,exact:true}).click();
}
// Use the actual writing pad and pointer events, including partial attempts.
const strokesI=[
  [[21,30],[23,35],[23,48],[26,62],[31,71],[36,76],[39,76],[45,65]],
  [[73,37],[79,42],[85,50],[88,58],[89,64]]
];
async function drawStrokes(strokes){
  const ink=page.locator('#ink');
  await ink.scrollIntoViewIfNeeded();
  const box=await ink.boundingBox();
  const move=(x,y)=>page.mouse.move(box.x+x*box.width/109,box.y+y*box.height/109);
  for(const [start,...points] of strokes){
    await move(...start);
    await page.mouse.down();
    for(const point of points) await move(...point);
    await page.mouse.up();
  }
}
async function writeI(strokes=strokesI){
  await drawStrokes(strokes);
  await click('[data-act=check]');
}
async function hasInk(){
  return page.locator('#ink').evaluate(canvas=>
    canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.some(value=>value!==0));
}

// Trace the displayed strokes in order. Dispatch the pen samples in one
// browser call to keep a full mobile lesson fast even for complex curves.
async function followGuide(){
  const paths=await page.locator('#ink').evaluate(canvas=>{
    const box=canvas.getBoundingClientRect();
    const send=(type,p)=>canvas.dispatchEvent(new PointerEvent(type,{
      pointerType:'pen',pointerId:2,button:0,buttons:type==='pointerup'?0:1,
      clientX:box.left+p.x*box.width/109,clientY:box.top+p.y*box.height/109
    }));
    const strokes=[...document.querySelectorAll('#guide path')];
    for(const path of strokes){
      const length=path.getTotalLength();
      send('pointerdown',path.getPointAtLength(0));
      for(let i=1;i<=48;i++) send('pointermove',path.getPointAtLength(length*i/48));
      send('pointerup',path.getPointAtLength(length));
    }
    return strokes.length;
  });
  assert.ok(paths>0);
  await click('[data-act=check]');
}

function checkKanaWords(queue,script){
  const words=queue.filter(q=>q.id.startsWith('jp:'));
  const studied=words.filter(q=>q.kind==='study').map(q=>q.id);
  assert.ok(studied.includes('jp:'+script+'-0'));
  if(script===0) assert.ok(studied.includes('jp:0-1'));
  for(const q of words) assert.ok(q.id.startsWith('jp:'+script+'-'),JSON.stringify(q));
  const last=queue.at(-1);
  assert.equal(last.kind,'listenText');
  assert.ok(studied.includes(last.id),'The final clip must be a word taught in this lesson');
}

test('first mobile lesson introduces real words, listening, recall and handwriting before the boss',async()=>{
  await open(null,{viewport:{width:390,height:844},hasTouch:true});
  assert.equal(await count('[data-tab=journey][aria-current=page]'),1);
  assert.equal(await text('.scene h2'),'Hiragana');
  await action('begin');
  assert.equal(await text('.discovery .jglyph'),'い');
  await action('play');
  await action('slow');
  assert.equal((await state()).day.count,0);
  const readings={い:'i',え:'e',き:'ki',あ:'a',か:'ka'};
  const {queue}=await run();
  checkKanaWords(queue,0);
  assert.deepEqual(queue.filter(q=>q.kind==='trace').map(q=>q.id),Object.keys(readings));
  for(const id of Object.keys(readings)){
    const step=kind=>queue.findIndex(q=>q.kind===kind && q.id===id);
    assert.equal(step('trace'),step('recognize')+1,id);
    assert.ok(step('write')>step('trace')+1,'Space the blank attempt for '+id);
  }
  const encountered=new Set();
  let graded=0,correct=0;
  for(const q of queue){
    encountered.add(q.kind);
    switch(q.kind){
      case 'discover': case 'study': break;
      case 'recognize': case 'listen': await pick(q.id); break;
      case 'trace':
        await followGuide();
        assert.equal((await state()).traced[q.id],true);
        assert.equal((await state()).srs['kw:'+q.id],undefined);
        break;
      case 'recall': await typeReading(readings[q.id]); break;
      case 'apply':
        assert.equal(await page.locator('.jp-text mark').first().innerText(),q.id);
        await pick(readings[q.id]);
        break;
      case 'write':
        assert.equal(await page.locator('[data-act=trace]').isVisible(),true);
        assert.equal(await count('#guide path'),0);
        assert.equal(await hasInk(),false);
        if(q.id==='い') await writeI();
        else await click('#j-write [data-act=check]');
        break;
      case 'meaning': case 'listenText': {
        // Audio and option order are shuffled. The saved run identifies the current clip.
        const index=(await run()).choices.indexOf(q.id);
        await click('[data-j=pick][data-i="'+index+'"]');
        break;
      }
      default: assert.fail(q.kind);
    }
    if(!['discover','study','trace'].includes(q.kind)){
      graded++;
      const assisted=q.kind==='write' && q.id!=='い';
      if(!assisted) correct++;
      assert.equal(await count(assisted?'.jfeedback.no':'.jfeedback.yes'),1,JSON.stringify(q));
    }
    await action('next');
  }
  for(const kind of ['discover','recognize','recall','listen','apply','write','study','meaning','listenText'])
    assert.ok(encountered.has(kind),kind);
  assert.match(await text('.lesson-summary .words'),/いえ/);
  assert.match(await text('.lesson-summary .words'),/えき/);
  assert.equal(await page.locator('.results b').first().innerText(),correct+' / '+graded);
  assert.equal(await run(),null);
  const saved=await state();
  assert.equal(saved.day.count,graded);
  assert.equal(saved.srs[queue.at(-1).id].heard,true);
  assert.equal(saved.srs['jp:3-9'],undefined);
  assert.equal(saved.srs['kr:い'].mix,undefined);
  assert.equal(saved.srs['kw:い'].solo,true);
  assert.equal(saved.srs['kw:え'].hints,1);
  assert.equal(saved.route['0-0'],1);
  await action('test');
  assert.equal((await run()).mode,'boss');
});

test('a guided trace can pause, fail and retry without grading the learner or changing the streak',async()=>{
  await open();
  await action('begin');
  await action('next');
  await pick('い');
  await action('next');
  const before=await state();
  const scores=({attempts,score,combo,best})=>({attempts,score,combo,best});
  const started=await run();
  assert.equal(started.queue[started.i].kind,'trace');
  assert.equal(await count('#guide path'),2);
  assert.deepEqual(await page.locator('#guide text').allTextContents(),['1','2']);
  assert.equal(await count('[data-j=next]:enabled'),0);
  await drawStrokes([strokesI[0]]);
  await action('pause');
  await page.reload();
  await action('resume');
  assert.equal(await hasInk(),true);
  assert.equal(await count('#guide path'),2);
  await click('[data-act=check]');
  assert.equal(await count('[data-j=next]:enabled'),0);
  assert.ok(!(await state()).traced?.['い']);
  assert.deepEqual(scores(await run()),scores(started));
  await click('[data-act=tryagain]');
  assert.equal(await count('#guide path'),2);
  assert.equal(await hasInk(),false);
  await writeI();
  assert.equal((await state()).traced['い'],true);
  await page.reload();
  await action('resume');
  assert.equal(await count('[data-j=next]:enabled'),1);
  assert.deepEqual(scores(await run()),scores(started));
  await action('next');
  assert.equal((await run()).i,started.i+1);
  const after=await state();
  assert.equal(after.traced['い'],true);
  assert.deepEqual(after.day,before.day);
  assert.deepEqual(after.srs,before.srs);
});

test('reading alone and failed writing still need guided tracing, unlike past successful writing or tracing',async()=>{
  const seen={b:1,n:1,c:1,d:Date.now()+600000};
  await open({traced:{'い':true},srs:{
    'kr:き':{...seen,solo:true},
    'kw:か':seen,
    'kw:え':{...seen,c:0,b:0}
  }});
  await action('begin');
  const {queue}=await run();
  assert.deepEqual(queue.filter(q=>q.kind==='trace').map(q=>q.id),['え','き','あ']);
  assert.deepEqual(new Set(queue.filter(q=>q.kind==='write').map(q=>q.id)),new Set('いえきあか'));
});

test('all personal goals keep both kana lessons free of later course items, even when due',async()=>{
  await open();
  const due={n:1,c:0,b:0,d:1};
  const srs=Object.fromEntries(['jp:2-0','jp:3-9','jp:3-0','jp:6-0','jp:7-3'].map(id=>[id,due]));
  for(const script of [0,1]) for(const target of [0,1,2]){
    await page.evaluate(save=>{
      localStorage.removeItem('kakitori.lesson.v2');
      localStorage.setItem('renshu-v1',JSON.stringify(save));
    },{set:{region:script,target},srs});
    await page.reload();
    await action('begin');
    const lesson=await run();
    assert.equal(lesson.region,script);
    assert.equal((await state()).set.target,target);
    checkKanaWords(lesson.queue,script);
    assert.deepEqual((await state()).srs,srs,'Deferred reviews should remain intact');
  }
});

test('upgrading a paused 2.0.3 lesson at step 37 replaces the wallet sentence with a familiar word',async()=>{
  await open();
  await action('begin');
  // 2.0.3 had no guided trace steps and ended with two sentence exercises.
  const completed=(await run()).queue.filter(q=>q.kind!=='trace').slice(0,36);
  const queue=[...completed,{kind:'study',id:'jp:3-9'},{kind:'listenText',id:'jp:3-9'}];
  assert.equal(queue.length,38);
  const attempts=completed.filter(q=>!['study','discover'].includes(q.kind)).length;
  const read=Object.fromEntries(completed.filter(q=>q.kind==='meaning').map(q=>[q.id,true]));
  const legacy={mode:'lesson',region:0,unit:0,queue,i:36,score:attempts,attempts,best:attempts,
    combo:attempts,read,missed:[],seen:{},result:null,choices:[],help:false,picked:[],input:'',reveal:false};
  await page.evaluate(saved=>localStorage.setItem('kakitori.lesson.v2',JSON.stringify(saved)),legacy);
  await page.reload();
  await action('resume');
  const resumed=await run();
  assert.equal(resumed.i,36);
  checkKanaWords(resumed.queue,0);
  assert.equal(resumed.queue[resumed.i].kind,'listenText');
  assert.deepEqual(new Set(resumed.choices),new Set(Object.keys(read)));
  assert.equal(resumed.attempts,attempts);
  assert.doesNotMatch(await text('.question-card'),/Whose wallet|だれのさいふ/);
  const id=resumed.queue[resumed.i].id;
  assert.ok(read[id]);
  await click('[data-j=pick][data-i="'+resumed.choices.indexOf(id)+'"]');
  assert.equal(await count('.jfeedback.yes'),1);
  await action('next');
  assert.equal(await run(),null);
  assert.equal(await page.locator('.results b').first().innerText(),(attempts+1)+' / '+(attempts+1));
  const saved=await state();
  assert.equal(saved.route['0-0'],1);
  assert.equal(saved.srs[id].heard,true);
  assert.equal(saved.srs['jp:3-9'],undefined);
  await action('test');
  assert.equal((await run()).mode,'boss');
});

test('a graded answer survives pause and reload exactly once, with mix-ups and hints tracked separately',async()=>{
  await open();
  await action('begin');
  await action('next');
  const wrong=(await run()).choices.find(x=>x!=='い');
  await pick(wrong);
  assert.equal(await count('.choice.wrong'),1);
  const graded=await state();
  assert.deepEqual(graded.srs['kr:い'].mix,{[wrong]:1});
  await action('pause');
  await page.reload();
  await action('resume');
  assert.equal(await count('.choice.wrong:disabled'),1);
  assert.equal(await count('[data-j=pick]:enabled'),0);
  await page.keyboard.press('1');
  assert.deepEqual(await state(),graded);
  await action('next');
  assert.equal(await count('#guide path'),2);
  await action('defer');
  assert.ok(!(await state()).traced?.['い']);
  assert.deepEqual((await state()).srs,graded.srs);
  assert.equal((await run()).attempts,1);
  await action('next');
  await action('answer');
  const afterHint=await state();
  assert.equal(afterHint.day.count,2);
  assert.equal(afterHint.srs['kr:え'].hints,1);
  assert.equal(afterHint.srs['kr:え'].solo,false);
  assert.equal(await text('.jverdict'),'With a hint');
  await action('pause');
  await click('[data-tab=progress]');
  await click('.pair-list [data-pair="い'+wrong+'"]');
  await action('replace');
  assert.equal((await run()).mode,'pairs');
  await action('next');
  await action('next');
  assert.deepEqual(new Set(await page.locator('[data-j=pick]').allInnerTexts()),new Set(['い',wrong]));
});

test('a boss attempt below 80% can be retried, and exactly 80% earns a persistent stamp',async()=>{
  await open({set:{region:2},route:{'2-0':1}});
  await action('begin');
  const labels=['I / me','Friend','Family','Teacher','Student'];
  for(const score of [7,8]){
    const current=await run();
    assert.equal(current.mode,'boss');
    assert.equal(current.queue.length,10);
    for(const [i,q] of current.queue.entries()){
      if(i<score) await pick(labels[Number(q.id.split('-')[1])]);
      else await action('answer');
      await action('next');
    }
    assert.equal(await page.locator('.results b').first().innerText(),score+' / 10');
    assert.equal((await state()).route['2-0'],score===7?1:2);
    assert.equal(await count('.new-stamp'),score===7?0:1);
    if(score===7) await action('test');
  }
  await page.reload();
  assert.equal(await count('.stamp-line .win'),1);
  await action('begin');
  assert.equal((await run()).unit,1);
});

test('deferring two overdue first traces in endless keeps both due for a future session',async()=>{
  const missed={n:1,c:0,b:0,d:1};
  await open({srs:{'kw:い':missed,'kw:え':{...missed,d:2}}});
  const before=(await state()).srs;
  await action('endless');
  for(const id of ['い','え']){
    const r=await run();
    assert.deepEqual(r.queue[r.i],{kind:'trace',id});
    await action('defer');
  }
  const after=await run();
  assert.equal(after.queue[after.i].kind,'discover');
  assert.deepEqual((await state()).srs,before);
  await action('finish');
  await action('home');
  await action('endless');
  assert.deepEqual((await run()).queue[0],{kind:'trace',id:'い'});
});

test('endless practice starts with due work, retries a miss after a gap and ends on request',async()=>{
  await open({srs:{'kr:い':{n:1,c:1,b:1,d:1}}});
  await region(2);
  await action('endless');
  assert.equal(await text('.jglyph'),'い');
  await action('answer');
  await action('next');
  for(let i=0;i<2;i++){
    assert.equal(await count('.word-model'),1);
    await action('next');
  }
  assert.equal(await text('.jglyph'),'い');
  await typeReading('i');
  await action('finish');
  assert.equal(await page.locator('.results b').first().innerText(),'1 / 2');
  assert.equal(await run(),null);
  assert.equal((await state()).srs['kr:い'].n,3);
  await action('retry');
  assert.equal(await text('.jglyph'),'い');
});

test('review measures separate-day recall, instant answers, mastery and independent comprehension',async()=>{
  const week=7*86400000;
  const now=Date.now();
  const entry={n:1,c:1,b:1,d:now-1000};
  await open({srs:{
    'kr:い':{...entry,last:now-week-1000,recalled:now-week-1000,days:1},
    'ka:い':{...entry,solo:true,d:now+week},
    'kl:い':{...entry,solo:true,d:now+week},
    'kw:い':{...entry,solo:true,d:now+week},
    'jp:3-0':{...entry,d:now-500}
  }});
  await page.clock.setFixedTime(new Date(now));
  await action('review');
  await page.clock.setFixedTime(new Date(now+2000));
  await typeReading('i');
  await action('next');
  await action('reveal');
  await action('helped');
  await action('next');
  await action('home');
  await click('[data-tab=progress]');
  const srs=(await state()).srs;
  assert.equal(srs['kr:い'].weekTests,1);
  assert.equal(srs['kr:い'].weekWins,1);
  assert.equal(srs['kr:い'].days,2);
  assert.equal(srs['kr:い'].instant,true);
  assert.equal(srs['jp:3-0'].solo,false);
  assert.deepEqual(await page.locator('.stat-blocks b').allInnerTexts(),['100%','1','1 / 142','0','0','0']);
});

test('sentence tiles can be undone and resumed, then a new region offers dialogue practice',async()=>{
  await open();
  await region(3);
  await action('begin');
  const sentences=new Map();
  for(let i=0;i<5;i++){
    const jp=await text('.word-model .jp-text');
    const meaning=await text('.word-model strong');
    sentences.set(meaning,jp.replace(/。$/,''));
    await action('next');
    await pick(meaning);
    await action('next');
  }
  const target=sentences.get(await text('.question-card p'));
  const available=page.locator('.chunks:not(.answer-zone) [data-j=piece]');
  await available.first().click();
  assert.equal(await count('.answer-zone [data-j=piece]'),1);
  await click('.answer-zone [data-j=piece]');
  assert.equal(await count('.answer-zone [data-j=piece]'),0);
  assert.equal(await count('[data-j=buildCheck]:disabled'),1);
  let left=target;
  while(left){
    const parts=await available.allInnerTexts();
    const index=parts.findIndex(part=>part && left.startsWith(part));
    assert.ok(index>=0,'remaining sentence: '+left);
    await available.nth(index).click();
    left=left.slice(parts[index].length);
    if(left && await count('.answer-zone [data-j=piece]')===1){
      await action('pause');
      await page.reload();
      await action('resume');
      assert.equal(await text('.answer-zone'),parts[index]);
    }
  }
  await action('buildCheck');
  assert.equal(await count('.jfeedback.yes'),1);
  await action('pause');
  await region(6);
  await action('replace');
  assert.equal((await state()).set.region,6);
  assert.match(await text('.word-model'),/morning/);
  await action('next');
  await pick('おはようございます。');
  assert.equal(await count('.jfeedback.yes'),1);
  assert.equal((await state()).srs['jp:6-0'].solo,true);
});

test('consecutive misses each return after two other cards and copying a kana earns no recall credit',async()=>{
  const entry={n:1,c:1,b:1,d:1};
  await open({srs:{'kr:い':entry,'kr:え':{...entry,d:2}}});
  await action('endless');
  await typeReading('い');
  assert.equal(await count('.jfeedback.no'),1);
  assert.equal((await state()).srs['kr:い'].instant,false);
  await action('next');
  assert.equal(await text('.jglyph'),'え');
  await action('answer');
  await action('next');
  assert.equal(await count('.discovery'),1);
  await action('next');
  assert.equal(await text('.jglyph'),'い');
  await typeReading('i');
  await action('next');
  assert.equal(await text('.jglyph'),'え');
  await typeReading('e');
  assert.equal((await run()).score,2);
});

test('a conversation goal requires listening, while reading a short sign is not a sentence',async()=>{
  const entry={n:1,c:1,b:1,d:1};
  await open({srs:{'jp:7-3':{...entry,read:true,solo:true,d:Date.now()+600000}}});
  await action('target');
  await click('[data-j=setTarget][data-target="2"]');
  assert.equal((await state()).set.region,0);
  await region(6);
  await action('begin');
  assert.equal((await run()).region,6);
  await action('next');
  await pick('おはようございます。');
  await action('pause');
  await click('[data-tab=progress]');
  assert.deepEqual((await page.locator('.stat-blocks b').allInnerTexts()).slice(-2),['0','0']);
  await click('[data-tab=journey]');
  await action('resume');
  await action('next');
  for(let i=1;i<5;i++){
    await action('next');
    const r=await run();
    await click('[data-j=pick][data-i="'+r.choices.indexOf(r.queue[r.i].id)+'"]');
    await action('next');
  }
  const r=await run();
  assert.equal(r.queue[r.i].kind,'listenText');
  await click('[data-j=pick][data-i="'+r.choices.indexOf(r.queue[r.i].id)+'"]');
  await action('pause');
  await click('[data-tab=progress]');
  assert.equal(await text('.insights .jgoal strong'),'1 / 10');
});

test('stroke feedback separates the model, marks mistakes and can isolate a reversed stroke',async()=>{
  await open({srs:{'kw:か':{b:1,d:1,n:1,c:1}}},{viewport:{width:390,height:844}});
  await action('review');
  assert.equal(await count('#guide path'),0);
  await drawStrokes([
    [[25,38],[35,39],[48,36],[56,36],[62,44],[60,64],[54,82],[48,88],[41,84]],
    [[49,17],[48,28],[41,41],[35,55],[30,67],[21,84]],
    [[95,56],[90,41],[76,31]]
  ]);
  await click('[data-act=check]');
  assert.equal(await count('.ink-review figure'),2);
  assert.equal(await count('.stroke-tag.matched'),2);
  assert.equal(await count('.stroke-tag.missed'),1);
  assert.match(await text('.feedback'),/Stroke 3 goes the other way/);
  await click('.stroke-tag.missed');
  assert.equal(await count('#answer path.fade'),2);
  assert.equal(await count('#stroke-starts text.fade'),2);
  await click('[data-act=order]');
  assert.equal(await count('#answer path.anim'),3);
  assert.equal(await count('.stroke-tag[aria-pressed=true]'),0);
  await action('pause');
  await page.reload();
  await action('resume');
  assert.equal(await count('.stroke-tag.missed'),1);
  assert.equal((await state()).srs['kw:か'].n,2);
  assert.equal((await state()).srs['kw:か'].hints,0);
  await action('next');
  assert.equal(await run(),null);
});

test('trace is opt-in, follows the current exercise and cannot award independent recall',async()=>{
  await open({set:{trace:true},srs:{'kw:い':{b:1,d:1,n:1,c:1},'kw:え':{b:1,d:2,n:1,c:1}}});
  await action('review');
  const trace='[data-act=trace]';
  assert.equal(await page.locator(trace).getAttribute('aria-pressed'),'false');
  await click(trace);
  assert.equal(await count('#guide path'),2);
  await action('pause');
  await page.reload();
  await action('resume');
  assert.equal(await count('#guide text'),2);
  await click(trace);
  assert.equal(await count('#guide path'),0);
  await writeI();
  assert.equal(await count('.stroke-tag.matched'),2);
  assert.equal(await count('.jfeedback.guided'),1);
  const entry=(await state()).srs['kw:い'];
  assert.equal(entry.hints,1);
  assert.equal(entry.solo,false);
  assert.equal((await run()).score,0);
  await action('next');
  assert.equal(await count('#guide path'),0);
  assert.equal((await run()).ink,undefined);
  assert.equal((await state()).set.trace,true);
});

test('a missed stroke can be traced, resumed and retried from memory without grading twice',async()=>{
  const entry={b:1,d:1,n:1,c:1};
  await open({srs:{'kw:い':entry,'kw:え':{...entry,d:2}}},{viewport:{width:390,height:844},hasTouch:true});
  await action('review');
  const wrong=[strokesI[0],strokesI[1].slice().reverse()];
  await writeI(wrong);
  assert.equal(await count('.stroke-tag.missed'),1);
  const graded=await state();
  assert.equal(graded.day.count,1);
  assert.equal(graded.srs['kw:い'].n,2);
  assert.equal(graded.srs['kw:い'].solo,false);
  await click('[data-act=tryagain]');
  assert.equal(await text('.prompt .sound'),'i');
  assert.equal(await count('#guide path'),2);
  assert.equal(await hasInk(),false);

  await drawStrokes([strokesI[0]]);
  await action('pause');
  await page.reload();
  await action('resume');
  assert.equal(await count('#guide path'),2);
  assert.equal(await hasInk(),true);
  await writeI([strokesI[1]]);
  assert.equal(await count('.stroke-tag.matched'),2);
  await click('[data-act=trymemory]');
  assert.equal(await count('#guide path'),0);
  assert.equal(await hasInk(),false);

  // Another miss starts the same loop. This time skip straight to memory.
  await writeI(wrong);
  await click('[data-act=tryagain]');
  assert.equal(await count('#guide path'),2);
  await click('[data-act=trymemory]');
  assert.equal(await count('#guide path'),0);
  await writeI();
  assert.match(await text('body'),/You got it from memory!/);
  assert.equal(await count('[data-act=tryagain]'),0);
  const retry=await run();
  assert.equal(retry.i,0);
  assert.equal(retry.attempts,1);
  assert.equal(retry.score,0);
  assert.deepEqual((await state()).srs,graded.srs);
  assert.equal((await state()).day.count,1);
  await action('next');
  assert.equal(await text('.prompt .sound'),'e');
  assert.equal(await count('#guide path'),0);
  assert.equal(await hasInk(),false);
});

test('revealing a guide during a memory retry requires a fresh unassisted attempt',async()=>{
  await open({srs:{'kw:い':{b:1,d:1,n:1,c:1}}});
  await action('review');
  await click('[data-act=check]'); // Show me
  await click('[data-act=tryagain]');
  for(const help of ['trace','order']){
    await click('[data-act=trymemory]');
    await click('[data-act="'+help+'"]');
    await writeI();
    assert.doesNotMatch(await text('body'),/You got it from memory!/);
    assert.equal(await count('.stroke-tag.matched'),2);
  }
  await click('[data-act=trymemory]');
  await writeI();
  assert.match(await text('body'),/You got it from memory!/);
  assert.equal((await run()).attempts,1);
  assert.equal((await run()).score,0);
  assert.equal((await state()).srs['kw:い'].hints,1);
  await action('next');
  assert.equal(await run(),null);
});

test('free writing keeps the same kana through retries and waits for a single self-rating',async()=>{
  await open({set:{script:'h',readFirst:false,kmode:'write',rows:['a'],trace:true},
    srs:{'kw:い':{n:1,b:1,c:1,d:1}}});
  await click('[data-tab=kana]');
  assert.equal(await text('.prompt .sound'),'i');
  await click('[data-act=check]'); // Show me
  await click('[data-act=tryagain]');
  assert.equal(await count('#guide path'),2);
  await writeI();
  await click('[data-act=trymemory]');
  assert.equal(await count('#guide path'),0);
  assert.equal(await hasInk(),false);
  assert.equal(await text('.prompt .sound'),'i');
  await writeI();
  assert.match(await text('body'),/You got it from memory!/);
  assert.equal((await state()).srs['kw:い'].n,1);
  await click('[data-act=wgrade][data-g="0"]');
  const saved=await state();
  assert.equal(saved.srs['kw:い'].n,2);
  assert.equal(saved.day.count,1);
  assert.equal(saved.set.trace,true);
});

test('old saves start on Gentle and strictness persists across app restarts',async()=>{
  await open({v:1,set:{readFirst:false,goal:10}},{viewport:{width:320,height:568}});
  await click('#gear');
  const menu=page.locator('#set-strictness');
  assert.equal(await menu.inputValue(),'gentle');
  assert.deepEqual(await menu.locator('option').allTextContents(),['Gentle','Standard','Strict']);
  await menu.selectOption('standard');
  assert.match(await text('#strictness-note'),/same tolerance/);
  await menu.selectOption('strict');
  await click('[data-act=settingsclose]');
  await page.reload();
  await click('#gear');
  assert.equal(await menu.inputValue(),'strict');
  assert.equal((await state()).set.readFirst,false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
});

test('slow replay plays a short kana twice, and leaving cancels the repeat',async()=>{
  await open({srs:{'kl:か':{b:1,d:1,n:1,c:1}}});
  await page.evaluate(()=>{
    const Player=window.Audio;
    window.times=[];
    window.Audio=function(src){
      const player=new Player(src);
      player.addEventListener('playing',()=>window.times.push(player.playbackRate));
      return player;
    };
  });
  await action('review');
  await page.waitForFunction(()=>window.times.length===1);
  await action('slow');
  await page.waitForFunction(()=>window.times.length===3);
  assert.deepEqual(await page.evaluate(()=>window.times),[1,.82,.82]);
  await action('slow');
  await page.waitForFunction(()=>window.times.length===4);
  await action('pause');
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(()=>window.times.length),4);
});

test('Japanese voice previews, fallback and slow repeats respect the latest request',async()=>{
  await open({srs:{'kl:か':{b:1,d:1,n:1,c:1}}});
  await page.addInitScript(()=>{
    window.deviceReadyForTest=true;
    window.speechLog=[];
    window.playedClips=[];
    window.stops=0;
    window.KakitoriNative={
      hasJapaneseVoice:()=>window.deviceReadyForTest,
      playJapanese:(...args)=>{window.speechLog.push(args);return true;},
      stopJapanese:()=>window.stops++,
      openVoiceSettings:()=>{window.openedVoiceSettings=true;}
    };
    const Player=window.Audio;
    window.Audio=function(src){
      const a=new Player(src);
      a.addEventListener('playing',()=>window.playedClips.push(a.playbackRate));
      return a;
    };
  });
  const fail=id=>page.evaluate(detail=>{
    window.dispatchEvent(new CustomEvent('kakitori-speech-error',{detail}));
  },id);
  await page.reload();
  await click('#gear');
  assert.equal(await page.locator('#set-voice').inputValue(),'clips');
  await page.selectOption('#set-voice','device');
  await click('[data-act=voicepreview][data-text="か"]');
  await click('[data-act=voicepreview][data-text="おはようございます。"]');
  const [kana,phrase]=await page.evaluate(()=>window.speechLog);
  assert.deepEqual(kana.slice(0,3),['カ',false,false]);
  assert.deepEqual(phrase.slice(0,3),['おはようございます。',false,false]);
  assert.notEqual(kana[3],phrase[3]);
  await fail(kana[3]);
  assert.equal(await page.evaluate(()=>window.playedClips.length),0);
  await fail(phrase[3]);
  await page.waitForFunction(()=>window.playedClips.length===1);
  await page.evaluate(()=>{
    window.deviceReadyForTest=false;
    window.dispatchEvent(new Event('kakitori-voice'));
  });
  assert.match(await text('#voice-note'),/will use built-in audio/);
  await click('[data-act=voicepreview][data-text="か"]');
  await page.waitForFunction(()=>window.playedClips.length===2);
  assert.equal(await page.evaluate(()=>window.speechLog.length),2);
  await click('[data-act=voicesettings]');
  assert.ok(await page.evaluate(()=>window.openedVoiceSettings));
  await click('[data-act=settingsclose]');
  await page.reload();
  assert.equal((await state()).set.voice,'device');
  await action('review');
  await page.waitForFunction(()=>window.speechLog.length===1);
  await action('slow');
  const slow=await page.evaluate(()=>window.speechLog.at(-1));
  assert.deepEqual(slow.slice(0,3),['カ',true,true]);
  await action('pause');
  assert.equal(await page.evaluate(()=>window.stops),2);
  await fail(slow[3]);
  assert.equal(await page.evaluate(()=>window.playedClips.length),0);
});

test('built-in sentence playback defaults to a slower recording and keeps an extra-slow choice',async()=>{
  await open({srs:{'jp:3-9':{b:1,d:1,n:1,c:1}}},{viewport:{width:360,height:740}});
  await page.addInitScript(()=>{
    const Player=window.Audio;
    window.samples=[];
    window.Audio=function(src){
      const a=new Player(src);
      a.addEventListener('playing',()=>window.samples.push([a.duration,a.playbackRate]));
      return a;
    };
  });
  await page.reload();
  await click('#gear');
  const menu=page.locator('#set-pace');
  assert.equal(await menu.inputValue(),'learning');
  const play=()=>click('[data-act=voicepreview][data-text="だれのさいふですか。"]');
  await play();
  await page.waitForFunction(()=>window.samples.length===1);
  await menu.selectOption('original');
  await play();
  await page.waitForFunction(()=>window.samples.length===2);
  await menu.selectOption('extra');
  await play();
  await page.waitForFunction(()=>window.samples.length===3);
  const [teaching,original,extra]=await page.evaluate(()=>window.samples);
  assert.ok(teaching[0]>2.4 && teaching[0]>1.7*original[0]);
  assert.deepEqual([teaching[1],original[1],extra[1]],[1,1,.8]);
  assert.equal(extra[0],teaching[0]);
  await click('[data-act=settingsclose]');
  await page.reload();
  assert.equal((await state()).set.pace,'extra');
  await action('review');
  await action('reveal');
  assert.deepEqual(await page.locator('.speech-part').allTextContents(),['だれの','さいふ','ですか。']);
  assert.equal(await count('.subkana'),0);
  await action('knew');
  await action('slow');
  await page.waitForFunction(()=>window.samples.length===1);
  assert.deepEqual(await page.evaluate(()=>window.samples[0]),[teaching[0],.65]);
});

test('Android receives the selected pace with phrase pauses, including on slow replay',async()=>{
  await open({set:{voice:'device'},srs:{'jp:3-9':{b:1,d:1,n:1,c:1}}});
  await page.addInitScript(()=>{
    window.calls=[];
    window.KakitoriNative={
      hasJapaneseVoice:()=>true,
      playJapaneseAtRate:(text,rate,repeat,id)=>{window.calls.push([text,rate,repeat]);return true;},
      stopJapanese:()=>{}
    };
  });
  await page.reload();
  await action('review');
  await action('reveal');
  await action('knew');
  await action('play');
  await action('slow');
  const text='だれの、財布、ですか。';
  assert.deepEqual(await page.evaluate(()=>window.calls),[[text,.62,false],[text,.46,false]]);
  await action('pause');
  await click('#gear');
  await page.selectOption('#set-pace','original');
  await click('[data-act=voicepreview][data-text="だれのさいふですか。"]');
  assert.deepEqual(await page.evaluate(()=>window.calls.at(-1)),['だれのさいふですか。',.85,false]);
});
