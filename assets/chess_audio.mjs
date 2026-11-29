import {marble_slide, marble_capture} from './chess_sfx.mjs';
const sound_button=document.querySelector('#btn_chess_sound');
const notice=document.querySelector('#chess_notice');
let sound_enabled=true;
let context=null;
let output=null;
try{sound_enabled=localStorage.getItem('uniganko_chess_sound_v1')!=='off'}catch{}
function update_button(){sound_button.textContent=sound_enabled?'Sound on':'Sound off';sound_button.setAttribute('aria-pressed',String(sound_enabled));sound_button.classList.toggle('primary',sound_enabled);sound_button.classList.toggle('chess_secondary',!sound_enabled)}
// Browsers only allow audio after the player interacts, so the context is created on the first move.
function audio(){
  if(!context){const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return null;context=new Context();output=context.createGain();output.gain.value=.9;output.connect(context.destination)}
  if(context.state==='suspended')context.resume().catch(()=>{notice.textContent='Sound could not start. Turn sound off and on to retry.'});
  return context;
}
export function play_wood_move(captured=false){
  if(!sound_enabled||document.hidden)return;
  try{const c=audio();if(!c)return;(captured?marble_capture:marble_slide)(c,output)}catch{notice.textContent='Sound could not start. Turn sound off and on to retry.'}
}
sound_button.addEventListener('click',()=>{sound_enabled=!sound_enabled;try{localStorage.setItem('uniganko_chess_sound_v1',sound_enabled?'on':'off')}catch{}update_button();if(sound_enabled){notice.textContent='';play_wood_move()}else if(context){context.suspend().catch(()=>{})}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&context)context.suspend().catch(()=>{})});
update_button();
