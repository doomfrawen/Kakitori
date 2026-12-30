// Run after rebuilding docs. Only this browser test requires Playwright.
const {test, before, after, afterEach} = require('node:test');
const assert = require('node:assert/strict');
const {createServer} = require('node:http');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {chromium} = require('playwright');

let browser, server, url, page;
const errors = [];
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('renshu-v1')));
const click = selector => page.locator(selector).click();
const key = k => page.keyboard.press(k);
const mode = name => click('[data-v="'+name+'"]');
const tab = name => click('button[data-tab="'+name+'"]');
const basics = name => click('[data-foundation="'+name+'"]');

before(async () => {
  // Use the actual offline build, with a fresh storage origin for each test.
  const html = readFileSync(join(__dirname,'../docs/index.html'));
  server = createServer((req,res) => {
    if(req.url==='/'){res.writeHead(200, {'Content-Type':'text/html'});res.end(html);}
    else {res.writeHead(404);res.end();}
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  url = 'http://127.0.0.1:'+server.address().port+'/';
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
});
after(async () => { await browser?.close(); server?.close(); });
afterEach(async () => {
  await page?.close();
  assert.deepEqual(errors.splice(0),[]);
});
async function open(options={}, saved=null){
  page = await browser.newPage({locale:'en-US', reducedMotion:'reduce', ...options});
  page.setDefaultTimeout(4000);
  // Navigation includes the whole offline speech library. Keep UI timeouts separate.
  page.setDefaultNavigationTimeout(20000);
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', msg=>{ if(msg.text().includes('Kakitori: missing text')) errors.push(msg.text()); });
  await page.goto(url);
  if(saved){
    await page.evaluate(data=>localStorage.setItem('renshu-v1', JSON.stringify(data)),saved);
    await page.reload();
  }
  await page.evaluate(()=>document.fonts.ready);
  await tab('kana');
}
test('first card, focus keyboard, daily goal, writing unlock and full-deck extra practice',async()=>{
  await open();
  assert.equal(await page.locator('.front .glyph').innerText(),'あ');
  await click('.goal-head button');
  await click('[data-goal="5"]');
  await click('[data-act=focus]');
  const seen = new Set();
  for(let i=0;i<10;i++){
    seen.add(await page.locator('.front .glyph').innerText());
    await key('Space');
    assert.equal(await page.locator('.flipped').count(),1);
    await key('3');
    if(i===4) assert.equal(await page.locator('#toast').innerText(),'Daily goal reached!');
  }
  assert.equal(seen.size,10);
  assert.equal(await page.locator('.tour').count(),0);
  assert.equal(await page.locator('body.focused').count(),1);
  await key('Escape');
  const first = await state();
  assert.equal(first.day.count,10);
  assert.equal(first.set.goal,5);
  const again = new Set();
  for(let i=0;i<10;i++){
    again.add(await page.locator('.front .glyph').innerText());
    await click('.reveal');
    await key('2');
  }
  assert.deepEqual(again,seen);
  const extra = await state();
  assert.equal(extra.day.count,20);
  for(const ch of seen){
    const k='kr:'+ch;
    assert.equal(extra.srs[k].d,first.srs[k].d);
    assert.equal(extra.srs[k].b,2);
  }
  await click('.set-card [data-act=rowtoggle]');
  assert.equal(await page.locator('.tile').count(),15);
  await mode('write');
  await click('[data-act=check]');
  await click('[data-act=wgrade][data-g="1"]');
  assert.equal((await state()).day.count,21);
  await page.reload();
  assert.equal(await page.locator('.goal-count b').innerText(),'21');
  assert.equal((await state()).set.goal,5);
});
test('an interrupted correct quiz answer remains navigable',async()=>{
  await open();
  await mode('quiz');
  const sounds=Object.fromEntries([...'あいうえおかきくけこ'].map((ch,i)=>[ch,['a','i','u','e','o','ka','ki','ku','ke','ko'][i]]));
  const kana=await page.locator('.qcard .glyph').innerText();
  await page.getByRole('button',{name:sounds[kana],exact:true}).click();
  await tab('progress');
  await tab('kana');
  await click('[data-act=qnext]');
  assert.equal(await page.locator('[data-act=qpick]:enabled').count(),4);
  assert.equal((await state()).day.count,1);
  await click('[data-k=kmode][data-v=chart]');
  await click('[data-k=corder][data-v=chart]'); // choose the traditional chart order
  await click('[data-act=chstart]');
  await page.locator('#ch-in').fill('a');
  await click('[data-act=chstop]');
  assert.equal((await state()).day.count,2);
});
test('phone controls, mixed scripts, hidden answers, empty rows and sheet dismissal',async()=>{
  await open({viewport:{width:390,height:844},hasTouch:true});
  await page.selectOption('#script','b');
  await click('.mobile-dir .swap');
  assert.equal(await page.locator('.tile[aria-current]').count(),0);
  await click('.reveal');
  assert.equal(await page.locator('.tile[aria-current]').count(),1);
  await click('.mobile-edit');
  await click('[data-p=none]');
  await key('Escape');
  assert.equal(await page.locator('.flash').count(),0);
  await click('.empty [data-act=rows]');
  await click('[data-row=a]');
  await click('.presets .ghost');
  await click('.tile[data-ch=ア]');
  assert.equal(await page.locator('.sheet').count(),1);
  await key('Escape');
  await click('.reveal');
  await click('[data-g="0"]');
  assert.equal((await state()).day.count,1);
});
test('import stays private, goal edit keeps draft, and retry and next round preserve deck',async()=>{
  await open();
  await tab('foundations');
  await basics('show-import');
  const card={id:'private1',deck:'My deck',prompt:'my prompt',answer:'my answer',kana:'あ',romaji:'a',mode:'read'};
  const pack=JSON.stringify({schema_version:1,cards:[card]});
  await page.locator('#foundation-pack').fill(pack);
  await click('.goal-head button');
  await click('[data-goal="10"]');
  assert.equal(await page.locator('#foundation-pack').inputValue(),pack);
  await basics('import');
  await basics('personal');
  await basics('reveal');
  await basics('again');
  await basics('retry');
  await basics('reveal');
  await basics('remembered');
  await basics('next');
  assert.equal(await page.locator('.basic-round h2').innerText(),'my prompt');
  const data=await state();
  assert.equal(data.day.count,2);
  assert.doesNotMatch(JSON.stringify(data),/private1|my prompt|my answer|My deck/);
});
test('existing progress survives a calendar day rollover',async()=>{
  await open();
  await page.clock.setFixedTime(new Date(2026,2,8,23,59));
  await key('Space');await key('2');
  await page.clock.setFixedTime(new Date(2026,2,9,0,1));
  await page.reload();
  await tab('kana');
  assert.equal(await page.locator('.goal-count b').innerText(),'0');
  await key('Space');await key('2');
  const data=await state();
  assert.equal(data.day.count,1);
  assert.equal(data.day.streak,2);
  assert.equal(data.day.history['2026-3-8'],1);
  assert.equal(Object.keys(data.srs).length,2);
});
test('small-screen rating controls clear the navigation in every language',async()=>{
  await open({viewport:{width:320,height:568}});
  for(const lang of ['en','es','fr','de','hi','zh-Hans','zh-Hant']){
    await page.evaluate(lang=>localStorage.setItem('renshu-v1',JSON.stringify({set:{lang}})),lang);
    await page.reload();
    await tab('kana');
    await page.evaluate(()=>document.fonts.ready);
    await click('.reveal');
    const controls=await page.locator('.grades').boundingBox();
    const nav=await page.locator('.tabs').boundingBox();
    assert.ok(controls.y+controls.height<=nav.y,lang);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  }
});
test('verbs, conjugation and text input still work with shortcuts enabled',async()=>{
  await open({viewport:{width:390,height:844}});
  await tab('verbs');
  await click('[data-act=addverbs]');
  await click('[data-act=startbatch]');
  await key('Space');
  await key('2');
  assert.equal((await state()).day.count,1);
  await mode('drill');
  await mode('type');
  await page.locator('#ans').pressSequentially('123 ');
  assert.equal(await page.locator('#ans').inputValue(),'123 ');
  assert.equal((await state()).day.count,1);
  await page.locator('#ans').fill('shimasu');
  await page.locator('#ans').press('Enter');
  assert.equal((await state()).day.count,2);
  await click('[data-act=dnext]');
  await mode('look');
  await page.locator('[data-inp=q]').fill('suru');
  assert.ok(await page.locator('.vrow').count()>0);
});
test('a due review has priority over new kana, and a miss shortens the interval',async()=>{
  await open({}, {v:1,srs:{'kr:き':{b:5,n:8,c:7,d:1}},set:{tour:1},day:{date:'',count:0,streak:0}});
  assert.equal(await page.locator('.front .glyph').innerText(),'き');
  await key('Space');
  await key('1');
  const due=(await state()).srs['kr:き'];
  assert.equal(due.b,0);
  assert.equal(due.n,9);
  assert.equal(due.c,7);
  assert.ok(due.d>Date.now() && due.d<=Date.now()+600000);
});
