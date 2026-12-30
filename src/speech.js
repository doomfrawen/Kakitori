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
    <div class="voice-samples">
      ${['か','おはようございます。'].map((text,i)=>
      `<button class="btn voice-sample" data-act="voicepreview" data-text="${text}" aria-label="${esc(t('voice.test'))} ${text}">
         ${icon('audio')}${ja(text)}${i===0?' ka':''}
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
function playJourney(text,slow=false){
  stopJourneyAudio();
  const request=playback={id:String(++speechSerial)};
  const single=!!KBY[text], repeat=slow && single;
  // Katakana prevents isolated は and へ being spoken as the particles wa and e.
  const spoken=KBY[text]?.s==='h'?KBY[text].other:text;
  const clip=CLIPS[single?kataToHira(text):text];
  const current=()=>playback===request;
  function replay(callback){
    if(current()) request.timer=setTimeout(()=>{ if(current()) callback(); },180);
  }
  function useClips(){
    if(!current()) return;
    if(!clip || request.audio){
      if(!request.triedVoice) return useDevice();
      toast(t('practice.noaudio'));
      return;
    }
    const a=request.audio=new Audio('data:audio/mpeg;base64,'+clip);
    a.addEventListener('ended',()=>{ audioUntil=performance.now()+500; });
    a.preservesPitch=true;
    a.playbackRate=slow ? (repeat ? 0.82 : 0.72) : 1;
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
        const started=NATIVE.playJapanese ?
          NATIVE.playJapanese(spoken,slow,repeat,request.id) : NATIVE.speakJapanese(spoken);
        if(started){ request.native=true; return; }
      }
      const voice=japaneseVoice();
      if(!voice) return request.voiceFailed();
      request.web=true;
      function speak(again){
        const u=new SpeechSynthesisUtterance(spoken);
        u.lang='ja-JP'; u.voice=voice; u.rate=slow ? 0.6 : 0.9;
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
