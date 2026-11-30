const sound_button=document.querySelector('#btn_chess_sound');
const move_audio=document.querySelector('#chess_audio');
const notice=document.querySelector('#chess_notice');
let sound_enabled=true;
try{sound_enabled=localStorage.getItem('uniganko_chess_sound_v1')!=='off'}catch{}
move_audio.volume=.85;
function update_button(){sound_button.textContent=(window.uni_t||(x=>x))(sound_enabled?'Sound on':'Sound off');sound_button.setAttribute('aria-pressed',String(sound_enabled));sound_button.classList.toggle('primary',sound_enabled);sound_button.classList.toggle('chess_secondary',!sound_enabled)}
function playback_unavailable(error){if(!sound_enabled||error?.name==='AbortError')return;notice.textContent=(window.uni_t||(x=>x))('Sound could not start. Turn sound off and on to retry.')}
export function play_wood_move(){
  if(!sound_enabled||document.hidden)return;
  try{move_audio.currentTime=0;move_audio.play()?.catch(playback_unavailable)}catch(error){playback_unavailable(error)}
}
sound_button.addEventListener('click',()=>{sound_enabled=!sound_enabled;try{localStorage.setItem('uniganko_chess_sound_v1',sound_enabled?'on':'off')}catch{}update_button();if(sound_enabled){notice.textContent='';play_wood_move()}else{move_audio.pause();move_audio.currentTime=0}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)move_audio.pause()});
update_button();
