// The web suite exercises embedded MP3s. Android requests a numbered asset
// through the native bridge at play time instead.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');
const speech = readFileSync(join(__dirname, '../src/speech.js'), 'utf8');

function android() {
  const requests = [], played = [], spoken = [];
  const settings = {voice:'clips', pace:'learning'};
  const context = {
    S:{set:settings}, window:{addEventListener(){}}, clearTimeout, performance,
    KBY:{'き':{s:'h',other:'キ'},'キ':{s:'k',other:'き'}}, kataToHira:()=> 'き',
    PHRASING:{}, CLIPS:{'き':1,'いえ':2,'だれのさいふですか。':3},
    LEARNING_CLIPS:{'だれのさいふですか。':4},
    NATIVE:{
      pronunciationClip(id) { requests.push(id); return 'clip'+id; },
      hasJapaneseVoice:()=>true,
      playJapaneseAtRate(text) { spoken.push(text); return true; }
    },
    Audio:class {
      constructor(src) { this.src=src; }
      addEventListener(){}
      pause(){}
      async play() { played.push([this.src,this.playbackRate]); }
    }
  };
  vm.runInNewContext(speech,context);
  return {requests,played,spoken,settings,bridge:context.NATIVE,play:context.playJourney};
}

test('Android loads a single requested clip and shares kana readings across scripts',()=>{
  const {requests,played,spoken,settings,play}=android();
  assert.deepEqual(requests,[]);
  play('キ');
  play('いえ');
  play('だれのさいふですか。');
  settings.pace='original';
  play('だれのさいふですか。');
  play('だれのさいふですか。',true);
  assert.deepEqual(requests,[1,2,4,3,4]);
  assert.deepEqual(played,requests.map((id,i)=>['data:audio/mpeg;base64,clip'+id,i===1 ? 0.9 : 1]));
  assert.deepEqual(spoken,[]);
});

test('a missing Android asset falls back to Japanese device speech once',()=>{
  const {played,spoken,bridge,play}=android();
  bridge.pronunciationClip=()=>null;
  play('き');
  assert.deepEqual(played,[]);
  assert.deepEqual(spoken,['キ']);
});
