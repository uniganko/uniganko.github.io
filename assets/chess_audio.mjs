const sound_button=document.querySelector('#btn_chess_sound');
const move_audio=document.querySelector('#chess_audio');
const notice=document.querySelector('#chess_notice');
let sound_enabled=true;
try{sound_enabled=localStorage.getItem('uniganko_chess_sound_v1')!=='off'}catch{}
move_audio.volume=.85;
function update_button(){sound_button.textContent=(window.uni_t||(x=>x))(sound_enabled?'Sound on':'Sound off');sound_button.setAttribute('aria-pressed',String(sound_enabled));sound_button.classList.toggle('primary',sound_enabled);sound_button.classList.toggle('chess_secondary',!sound_enabled)}
function playback_unavailable(error){if(!sound_enabled||error?.name==='AbortError')return;notice.textContent=(window.uni_t||(x=>x))('Sound could not start. Turn sound off and on to retry.')}
// Ivory plays the wood sample around its own pitch; Obsidian plays it slower and lower, so each side has its own voice.
// Every move shifts the pitch a little (about +-6%) so repeated moves never sound identical.
export function play_wood_move(obsidian=false){
  if(!sound_enabled||document.hidden)return;
  const variation=1+(Math.random()*2-1)*.06;
  try{move_audio.preservesPitch=false;move_audio.playbackRate=(obsidian?.78:1)*variation;move_audio.currentTime=0;move_audio.play()?.catch(playback_unavailable)}catch(error){playback_unavailable(error)}
}
// Check: a reversed crystal bell (tuned by Carol, 2026-12-14). One clear D note with crystal partials
// swells from silence slowly, bursts at the end (exponential curve) and stops dry after 0.75 s.
// Follows the move sound's mute too (portal builds mute #chess_audio while paused).
let audio_context=null;
export function play_check(){
  if(!sound_enabled||document.hidden||move_audio.muted)return;
  try{
    audio_context??=new (window.AudioContext||window.webkitAudioContext)();
    if(audio_context.state==='suspended')audio_context.resume();
    const start=audio_context.currentTime+.08,swell=.75,peak=start+swell,note=880*Math.pow(2,5/12);
    const gain=audio_context.createGain();
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(.22,peak);
    gain.gain.linearRampToValueAtTime(0,peak+.02);
    gain.connect(audio_context.destination);
    for(const [ratio,detune,level] of [[1,0,1],[2,3,.7],[3,-4,.35],[4.2,6,.25]]){
      const tone=audio_context.createOscillator(),partial=audio_context.createGain();
      tone.type='sine';tone.frequency.value=note*ratio;tone.detune.value=detune;partial.gain.value=level;
      tone.connect(partial);partial.connect(gain);tone.start(start);tone.stop(peak+.05);
    }
  }catch{}
}
sound_button.addEventListener('click',()=>{sound_enabled=!sound_enabled;try{localStorage.setItem('uniganko_chess_sound_v1',sound_enabled?'on':'off')}catch{}update_button();if(sound_enabled){notice.textContent='';play_wood_move()}else{move_audio.pause();move_audio.currentTime=0}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)move_audio.pause()});
update_button();
