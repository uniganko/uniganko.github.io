import {choose_move} from './chess_opponent.mjs';
self.addEventListener('message',event=>{
  const {fen,request_id}=event.data;
  try{self.postMessage({request_id,fen,move:choose_move(fen)})}
  catch{self.postMessage({request_id,fen,error:true})}
});
