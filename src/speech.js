// Keep the built-in recordings available without a network or installed voice.
// Each Play takes ownership of the audio, including any repeats or fallbacks.
let playback=null, speechSerial=0, audioUntil=0;
// Android can still report WebView playback briefly after we finish or stop.
function studyAudioActive(){
  return playback && (playback.native || playback.web || (playback.audio && !playback.audio.paused));
}
function japaneseVoice(){
  return window.speechSynthesis?.getVoices().find(v=>/^ja(-|_|$)/i.test(v.lang) && v.localService);
}
function deviceReady(){
  return !!(NATIVE?.hasJapaneseVoice?.() || japaneseVoice());
}
function voiceNote(){
  if(S.set.voice!=='device') return t('voice.clipsNote');
  return t(deviceReady()?'voice.deviceNote':'voice.unavailable');
}
function voiceSection(){
  const source=S.set.voice;
  return `<section class="set-sec" id="voice-card">
    <h2>${esc(t('voice.title'))}</h2>
    <div class="set-row">
      <label for="set-voice">${esc(t('voice.source'))}</label>
      <select id="set-voice" class="sel" data-chg="voice" aria-describedby="voice-note">
        ${['clips','device'].map(k=>`<option value="${k}" ${source===k?'selected':''}>${esc(t('voice.'+k))}</option>`).join('')}
      </select>
    </div>
    <p id="voice-note" class="note" aria-live="polite">${esc(voiceNote())}</p>
    <div class="set-row">
      <label for="set-pace">${esc(t('voice.pace'))}</label>
      <select id="set-pace" class="sel" data-chg="pace">
        ${['extra','learning','original'].map(k=>`<option value="${k}" ${S.set.pace===k?'selected':''}>${esc(t('voice.'+k))}</option>`).join('')}
      </select>
    </div>
    <div class="voice-samples">
      ${['か','き','いえ','おはようございます。','だれのさいふですか。'].map((text,i)=>
      `<button class="btn voice-sample" data-act="voicepreview" data-text="${text}" aria-label="${esc(t('voice.test'))} ${text}">
         ${icon('audio')}${ja(text)}${i<2?' '+KBY[text].r:''}
       </button>`).join('')}
    </div>
    ${NATIVE?.openVoiceSettings?`<button class="btn ghost small" data-act="voicesettings" ${source==='device'?'':'hidden'}>${icon('settings')}${esc(t('voice.install'))}</button>`:''}
  </section>`;
}
function refreshVoice(){
  const note=$('#voice-note');
  if(note) note.textContent=voiceNote();
  const install=$('[data-act=voicesettings]');
  if(install) install.hidden=S.set.voice!=='device';
}
window.addEventListener('kakitori-voice',refreshVoice);
window.speechSynthesis?.addEventListener('voiceschanged',refreshVoice);
window.addEventListener('kakitori-speech-error',e=>{
  if(playback && playback.id===e.detail) playback.voiceFailed?.();
});
function stopJourneyAudio(){
  if(studyAudioActive()) audioUntil=performance.now()+500;
  const old=playback;
  playback=null;
  if(!old) return;
  clearTimeout(old.timer);
  old.audio?.pause();
  if(old.native) NATIVE.stopJapanese();
  if(old.web) window.speechSynthesis.cancel();
}
// The teaching clips are synthesized at their own pace. Use pitch-preserving
// playback only for the extra slowdown. A single kana has a dedicated clip.
const SPEECH_RATES={
  // Each pair is [play, slow]. Original's Slow switches to the teaching clip.
  extra:    {kana:[0.87,0.72], phrase:[0.8,0.65], device:[0.50,0.40]},
  learning: {kana:[1,0.82],    phrase:[1,0.75],   device:[0.62,0.46]},
  original: {kana:[1,0.82],    phrase:[1,1],      device:[0.85,0.60]}
};
function speechPlan(single,slow){
  const rates=SPEECH_RATES[S.set.pace], i=slow?1:0;
  return {
    teaching:!single && (S.set.pace!=='original' || slow),
    rate:(single?rates.kana:rates.phrase)[i],
    device:rates.device[i]
  };
}
function playJourney(text,slow=false){
  stopJourneyAudio();
  const request=playback={id:String(++speechSerial)};
  const single=!!KBY[text], repeat=slow && single;
  const plan=speechPlan(single,slow);
  // Katakana prevents isolated は and へ being spoken as the particles wa and e.
  const spoken=KBY[text]?.s==='h'?KBY[text].other:(plan.teaching && PHRASING[text]?.spoken)||text;
  const key=single?kataToHira(text):text;
  const clip=(plan.teaching && LEARNING_CLIPS[key]) || CLIPS[key];
  // Human speech has one natural take. Give short words a little more room
  // at learning pace without resampling single kana or the slower synthesis.
  if(!single && !LEARNING_CLIPS[key] && plan.teaching){
    plan.rate=S.set.pace==='extra'?(slow?0.65:0.76):(slow?0.75:0.90);
  }
  const current=()=>playback===request;
  function replay(callback){
    if(current()) request.timer=setTimeout(()=>{ if(current()) callback(); },180);
  }
  function useClips(){
    if(!current()) return;
    // Android loads only the requested MP3. The browser build is self-contained.
    let data=clip;
    if(typeof clip==='number'){
      try{ data=NATIVE?.pronunciationClip?.(clip); }catch(_){ data=null; }
    }
    if(!data || request.audio){
      if(!request.triedVoice) return useDevice();
      toast(t('practice.noaudio'));
      return;
    }
    const a=request.audio=new Audio('data:audio/mpeg;base64,'+data);
    a.addEventListener('ended',()=>{ audioUntil=performance.now()+500; });
    a.preservesPitch=true;
    a.playbackRate=plan.rate;
    function play(){
      a.play().catch(()=>{
        if(!current()) return;
        if(!request.triedVoice) useDevice();
        else toast(t('practice.noaudio'));
      });
    }
    if(repeat) a.addEventListener('ended',()=>replay(()=>{ a.currentTime=0; play(); }),{once:true});
    play();
  }
  function useDevice(){
    request.triedVoice=true;
    request.voiceFailed=()=>{
      if(!current() || !request.voiceFailed) return;
      request.voiceFailed=null;
      if(S.set.voice==='device' && clip) toast(t('voice.failed'));
      useClips();
    };
    try{
      if(NATIVE?.hasJapaneseVoice?.()){
        const started=NATIVE.playJapaneseAtRate ?
          NATIVE.playJapaneseAtRate(spoken,plan.device,repeat,request.id) :
          NATIVE.playJapanese ? NATIVE.playJapanese(spoken,slow,repeat,request.id) : NATIVE.speakJapanese(spoken);
        if(started){ request.native=true; return; }
      }
      const voice=japaneseVoice();
      if(!voice) return request.voiceFailed();
      request.web=true;
      function speak(again){
        const u=new SpeechSynthesisUtterance(spoken);
        u.lang='ja-JP'; u.voice=voice; u.rate=plan.device;
        u.onerror=()=>request.voiceFailed?.();
        if(again) u.onend=()=>replay(()=>speak(false));
        window.speechSynthesis.speak(u);
      }
      speak(repeat);
    }catch(_){ request.voiceFailed?.(); }
  }
  if(S.set.voice==='device' && deviceReady()) useDevice();
  else useClips();
}
