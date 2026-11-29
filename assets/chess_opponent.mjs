import {Chess} from './chess_engine.mjs';
const values={p:100,n:320,b:335,r:500,q:900,k:0};
export function choose_move(fen,{time_limit=280,node_limit=4000,max_depth=3}={}){
  const game=new Chess(fen);
  if(game.isGameOver())return null;
  const deadline=performance.now()+time_limit;
  let nodes=0;
  let exhausted=false;
  function evaluate(){let total=0;for(const row of game.board())for(const piece of row){if(!piece)continue;const file=piece.square.charCodeAt(0)-97;const rank=Number(piece.square[1])-1;const center=3.5-(Math.abs(file-3.5)+Math.abs(rank-3.5))/2;const advance=piece.color==='w'?rank:7-rank;const positional=piece.type==='p'?advance*5+center*3:piece.type==='n'||piece.type==='b'?center*12:0;total+=(piece.color==='b'?1:-1)*(values[piece.type]+positional)}return total}
  function ordered_moves(){return game.moves({verbose:true}).sort((a,b)=>((values[b.captured]||0)*10-(values[b.piece]||0)+(b.promotion?800:0))-((values[a.captured]||0)*10-(values[a.piece]||0)+(a.promotion?800:0)))}
  function search(depth,alpha,beta,ply){nodes++;if(nodes>=node_limit||performance.now()>=deadline){exhausted=true;return evaluate()}if(game.isCheckmate())return game.turn()==='b'?-100000+ply:100000-ply;if(game.isDraw())return 0;if(depth===0)return evaluate();const maximize=game.turn()==='b';let best=maximize?-Infinity:Infinity;for(const move of ordered_moves()){game.move(move);const score=search(depth-1,alpha,beta,ply+1);game.undo();if(maximize){best=Math.max(best,score);alpha=Math.max(alpha,best)}else{best=Math.min(best,score);beta=Math.min(beta,best)}if(beta<=alpha||exhausted)break}return best}
  const candidates=ordered_moves();let selected=candidates[0];
  for(let depth=1;depth<=max_depth;depth++){let best=-Infinity;let candidate=selected;for(const move of candidates){game.move(move);const score=search(depth-1,-Infinity,Infinity,1);game.undo();if(exhausted)break;if(score>best){best=score;candidate=move}}if(exhausted)break;selected=candidate}
  return {from:selected.from,to:selected.to,...(selected.promotion?{promotion:selected.promotion}:{})};
}
