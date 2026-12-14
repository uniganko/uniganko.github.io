import {Chess} from './chess_engine.mjs';
import {play_check, play_wood_move} from './chess_audio.mjs?v=20261214a';
import {find_king_square, generate_cosmic_moves, is_square_attacked, is_visible_square, parse_square, square_name} from './chess_cosmic_moves.mjs';

// Site translations live in /assets/i18n.js; English is the fallback.
const t = (text, vars) => window.uni_t ? window.uni_t(text, vars) : text;
const game = new Chess();
const board = document.querySelector('#chess_board');
const status = document.querySelector('#chess_status');
const notice = document.querySelector('#chess_notice');
const undo_button = document.querySelector('#btn_undo');
const promotion_dialog = document.querySelector('#promotion_dialog');
const piece_names = {k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'unicorn knight', p: 'pawn'};
// Match the official unicorn base at its displayed 40/166.48 scale.
const piece_base = "<rect x=\"11.467563671311868\" y=\"39.21143680922634\" width=\"25.064872657376263\" height=\"4.788563190773667\"/>";
const piece_shapes = {
  "n": "unicorn",
  "p": "<g transform=\"translate(0 0)\"><circle cx=\"24\" cy=\"13\" r=\"7\"/><path d=\"M20 20h8c-1 8 0 13 5 19.8H15c5-6.211 6-11.211 5-19.8Z\"/></g>" + piece_base,
  "r": "<g transform=\"translate(0 0)\"><path d=\"M10 6h7v7h4V6h6v7h4V6h7v15l-7 5c-1 5 0 8 4 13.8H13C17 34 18 31 17 26l-7-5Z\"/></g>" + piece_base,
  "b": "<g transform=\"translate(0 0)\"><path d=\"M24 3c-5 6-12 11-12 18 0 5 4 8 9 9-1 4-3 7-7 9.8h20C30 37 28 34 27 30c5-1 9-4 9-9 0-4-2-7-5-10l-9 11-3-3 9-11Z\"/></g>" + piece_base,
  "q": "<g transform=\"translate(0 0)\"><circle cx=\"7\" cy=\"12\" r=\"3\"/><circle cx=\"24\" cy=\"6\" r=\"3\"/><circle cx=\"41\" cy=\"12\" r=\"3\"/><path d=\"m6 15 9 7 9-12 9 12 9-7-9 15c-2 4-2 6 1 9.8H14C17 36 17 34 15 30Z\"/></g>" + piece_base,
  "k": "<g transform=\"translate(0 0)\"><path d=\"M21 3h6v6h6v6h-6v7h-6v-7h-6V9h6Z\"/><path d=\"M12 23c7-3 17-3 24 0-2 5-7 7-6 11l5 5.8H13L18 34c1-4-4-6-6-11Z\"/></g>" + piece_base
};
let selected_square = null;
let legal_moves = [];
let pending_promotion = null;
let last_squares = [];
let focus_square = 'a8';
let opponent_worker = null;
let opponent_request = 0;
let cosmic_mode = false;
let cosmic_turn = 'w';
let cosmic_opponent_timer = null;
let cosmic_check_king_square = null;
// Move sound for the side that just moved, then the check riser if that move gives check. Call after render_board().
function play_move_sounds(color) { play_wood_move(color === 'b'); if (cosmic_mode ? cosmic_check_king_square : game.isCheck()) play_check(); }
let cosmic_pieces = new Map();
let cosmic_history = [];
const squares = [];
const cosmic_layer = document.createElement('div');
cosmic_layer.className = 'cosmic_board_layer';
cosmic_layer.setAttribute('aria-label', t('Destinations and pieces outside the visible board'));
document.body.append(cosmic_layer);

function cancel_opponent() { opponent_request++; opponent_worker?.terminate(); opponent_worker = null; clearTimeout(cosmic_opponent_timer); cosmic_opponent_timer = null; board.removeAttribute('aria-busy'); }
function side_name(color) { return color === 'w' ? t('Ivory') : t('Obsidian'); }
function needs_promotion(piece, square) {
  const destination = parse_square(square);
  return piece?.type === 'p' && destination && (piece.color === 'w' ? destination.rank >= 8 : destination.rank <= 1);
}
function choose_promotion(from, to) {
  pending_promotion = {from, to};
  promotion_dialog.showModal();
  promotion_dialog.querySelector('button').focus();
}
function copy_position(position) { return new Map([...position].map(([square, piece]) => [square, {...piece}])); }
function seed_cosmic_position() {
  return new Map(game.board().flat().filter(Boolean).map(piece => [piece.square, {type: piece.type, color: piece.color}]));
}
function save_game() {
  try {
    const save = cosmic_mode
      ? {version: 2, pgn: game.pgn(), cosmic_mode: true, cosmic_turn, cosmic_pieces: [...cosmic_pieces].map(([square, piece]) => ({square, ...piece})), cosmic_history}
      : {version: 1, pgn: game.pgn()};
    localStorage.setItem('uniganko_cosmic_chess_v1', JSON.stringify(save));
    notice.textContent = t('Saved on this device.');
  } catch { notice.textContent = t('Saving is unavailable. Keep this page open to continue.'); }
}
try {
  const raw = localStorage.getItem('uniganko_cosmic_chess_v1');
  if (raw) {
    const saved = JSON.parse(raw);
    if (![1, 2].includes(saved.version) || typeof saved.pgn !== 'string') throw Error('Invalid save');
    game.loadPgn(saved.pgn);
    if (saved.version === 2 && saved.cosmic_mode && Array.isArray(saved.cosmic_pieces)) {
      cosmic_mode = true;
      cosmic_turn = saved.cosmic_turn === 'b' ? 'b' : 'w';
      cosmic_pieces = new Map(saved.cosmic_pieces.filter(piece => parse_square(piece.square) && piece_shapes[piece.type] && ['w', 'b'].includes(piece.color)).map(piece => [piece.square, {type: piece.type, color: piece.color}]));
      cosmic_history = Array.isArray(saved.cosmic_history) ? saved.cosmic_history.filter(snapshot => Array.isArray(snapshot) || Array.isArray(snapshot?.pieces)).slice(-100).map(snapshot => {
        const pieces = Array.isArray(snapshot) ? snapshot : snapshot.pieces;
        const turn = Array.isArray(snapshot) ? 'w' : snapshot.turn === 'b' ? 'b' : 'w';
        return {pieces: pieces.filter(piece => parse_square(piece.square) && piece_shapes[piece.type] && ['w', 'b'].includes(piece.color)), turn};
      }) : [];
      notice.textContent = t('Your cosmic position has been restored.');
    } else notice.textContent = t('Your game has been restored.');
  }
} catch { game.reset(); notice.textContent = t('Saved game could not be restored. A fresh board is ready.'); }

// Angry glowing eyes for any piece giving check (eye y, half spacing, x offset in the 48 box).
const check_eye_spots = {p: [13.5, 4.2, 0], r: [17, 5, 0], b: [21, 4.4, 0], q: [25, 5, 0], k: [28, 5, 0], n: [17.6, 0, -6]};
function check_eyes_markup(piece) {
  const [y, s, dx] = check_eye_spots[piece.type];
  const c = 24 + dx;
  const k = 1.45;
  const eye = (x, dir) => `<path d="M${x - dir * 2.4 * k} ${y - 1.2 * k}L${x + dir * 1.8 * k} ${y + .6 * k}Q${x + dir * .6 * k} ${y + 1.8 * k} ${x - dir * k} ${y + 1.2 * k}Q${x - dir * 2.1 * k} ${y + .4 * k} ${x - dir * 2.4 * k} ${y - 1.2 * k}Z"/>`;
  // Unicorn faces left: a steep brow dropping toward the snout reads as angry, not worried.
  const unicorn_eye = `<path d="M${c + 2.3 * k} ${y - 2.4 * k}L${c - 2.1 * k} ${y + 1.1 * k}Q${c - .4 * k} ${y + 2 * k} ${c + 1.2 * k} ${y + 1.1 * k}Q${c + 2.3 * k} ${y - .2 * k} ${c + 2.3 * k} ${y - 2.4 * k}Z"/>`;
  const eyes = piece.type === 'n' ? unicorn_eye : eye(c - s, 1) + eye(c + s, -1);
  return `<svg class="check_eyes ${piece.color === 'w' ? 'ivory_eyes' : 'obsidian_eyes'}" viewBox="0 0 48 48" aria-hidden="true">${eyes}</svg>`;
}
function checking_squares() {
  const pieces = current_position();
  const turn = cosmic_mode ? cosmic_turn : game.turn();
  const king_square = find_king_square(pieces, turn);
  if (!king_square) return [];
  const attacker = turn === 'w' ? 'b' : 'w';
  const found = [];
  for (const [square, piece] of pieces) {
    if (piece.color !== attacker) continue;
    // Test one attacker at a time: its teammates stay on the board as blockers but cannot attack.
    const solo = new Map([...pieces].map(([sq, pc]) => [sq, pc.color === attacker && sq !== square ? {...pc, color: 'x'} : pc]));
    if (is_square_attacked(king_square, attacker, solo)) found.push(square);
  }
  return found;
}
let check_attackers = [];
function piece_markup(piece, square) {
  if (!piece) return '';
  if (square && check_attackers.includes(square)) return base_piece_markup(piece) + check_eyes_markup(piece);
  return base_piece_markup(piece);
}
function base_piece_markup(piece) {
  if (piece.type === 'n') return '<span class="chess_piece unicorn_piece ' + (piece.color === 'w' ? 'ivory_piece' : 'obsidian_piece') + '" aria-hidden="true"></span>';
  return `<span class="chess_piece ${piece.color === 'w' ? 'ivory_piece' : 'obsidian_piece'}" aria-hidden="true"><svg viewBox="0 0 48 48">${piece_shapes[piece.type]}</svg></span>`;
}
for (let rank = 8; rank >= 1; rank--) {
  for (let file = 0; file < 8; file++) {
    const square = String.fromCharCode(97 + file) + rank;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chess_square' + ((file + rank) % 2 === 0 ? ' dark_square' : '');
    button.dataset.square = square;
    button.setAttribute('role', 'gridcell');
    button.addEventListener('click', () => activate_square(square));
    board.append(button);
    squares.push(button);
  }
}

function map_site_position(file, rank) {
  const rect = board.getBoundingClientRect();
  const cell = rect.width / 8;
  const page_x = rect.left + window.scrollX + (file + 0.5) * cell;
  const page_y = rect.top + window.scrollY + (8 - rank + 0.5) * cell;
  const site_width = Math.max(document.documentElement.clientWidth, document.documentElement.scrollWidth, document.body.scrollWidth);
  const site_height = Math.max(document.documentElement.clientHeight, document.documentElement.scrollHeight, document.body.scrollHeight);
  return {x: page_x, y: page_y, cell, inside: page_x >= 0 && page_y >= 0 && page_x < site_width && page_y < site_height};
}
function selected_piece() { return cosmic_mode ? cosmic_pieces.get(selected_square) : game.get(selected_square); }
function current_position() { return cosmic_mode ? cosmic_pieces : seed_cosmic_position(); }
function cosmic_moves_for(square) {
  const piece = cosmic_mode ? cosmic_pieces.get(square) : game.get(square);
  if (!piece) return [];
  const position = current_position();
  const candidates = generate_cosmic_moves({
    from: square, piece, pieces: position, cosmic_mode,
    is_visible: is_visible_square,
    is_inside_site: (file, rank) => map_site_position(file, rank).inside
  });
  return candidates.filter(move => {
    const next = copy_position(position);
    next.delete(move.from);
    next.delete(move.to);
    const moved_piece = {...piece};
    if (needs_promotion(moved_piece, move.to)) moved_piece.type = 'q';
    next.set(move.to, moved_piece);
    const king_square = find_king_square(next, piece.color);
    return Boolean(king_square && !is_square_attacked(king_square, piece.color === 'w' ? 'b' : 'w', next));
  });
}
function cosmic_position_state() {
  const king_square = find_king_square(cosmic_pieces, cosmic_turn);
  const in_check = Boolean(king_square && is_square_attacked(king_square, cosmic_turn === 'w' ? 'b' : 'w', cosmic_pieces));
  const has_legal_move = [...cosmic_pieces].some(([square, piece]) => piece.color === cosmic_turn && cosmic_moves_for(square).length > 0);
  return {in_check, has_legal_move, outcome: !has_legal_move ? in_check ? 'checkmate' : 'stalemate' : null};
}
function position_piece_markup(piece, square) { return piece_markup(piece, square); }
function render_cosmic_layer() {
  cosmic_layer.replaceChildren();
  const board_rect = board.getBoundingClientRect();
  const cell = board_rect.width / 8;
  cosmic_layer.style.width = "0px";
  cosmic_layer.style.height = "0px";
  cosmic_layer.style.width = `${Math.max(document.documentElement.clientWidth, document.documentElement.scrollWidth, document.body.scrollWidth)}px`;
  cosmic_layer.style.height = `${Math.max(document.documentElement.clientHeight, document.documentElement.scrollHeight, document.body.scrollHeight)}px`;
  const selected_moves = selected_square ? legal_moves : [];
  for (const move of selected_moves) {
    if (is_visible_square(move.to)) continue;
    const point = map_site_position(parse_square(move.to).file, parse_square(move.to).rank);
    if (!point.inside) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `cosmic_move_target${move.captured ? ' cosmic_capture_target' : ''}`;
    button.style.left = `${point.x - 20}px`;
    button.style.top = `${point.y - 20}px`;
    button.style.width = '40px';
    button.style.height = '40px';
    button.setAttribute('aria-label', t('{square}, move {piece} here', {square: move.to, piece: t(piece_names[selected_piece()?.type] || 'piece')}) + (move.captured ? t(', capture') : ''));
    button.addEventListener('click', () => activate_square(move.to));
    cosmic_layer.append(button);
  }
  if (cosmic_mode) {
    for (const [square, piece] of cosmic_pieces) {
      if (is_visible_square(square)) continue;
      const parsed = parse_square(square);
      const point = map_site_position(parsed.file, parsed.rank);
      if (!point.inside) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `cosmic_piece_target${selected_square === square ? ' is_selected' : ''}${square === cosmic_check_king_square ? ' in_check' : ''}`;
      button.style.left = `${point.x - cell / 2}px`;
      button.style.top = `${point.y - cell / 2}px`;
      button.style.width = `${cell}px`;
      button.style.height = `${cell}px`;
      button.innerHTML = position_piece_markup(piece, square);
      button.setAttribute('aria-label', `${square}, ${side_name(piece.color)} ${t(piece_names[piece.type])}`);
      button.addEventListener('click', () => activate_square(square));
      cosmic_layer.append(button);
    }
  }
}
let human_win_sent = false;
// What the victory card needs: the visible pieces, how many moves Ivory made, and the piece drawings.
function win_snapshot() {
  const pieces = squares.map(button => button.dataset.square).map(square => ({square, piece: cosmic_mode ? cosmic_pieces.get(square) : game.get(square)})).filter(item => item.piece);
  const plies = game.history().length + (cosmic_mode ? cosmic_history.length : 0);
  return {pieces, moves: Math.ceil(plies / 2), shapes: piece_shapes};
}
function render_board() {
  const cosmic_state = cosmic_mode ? cosmic_position_state() : null;
  cosmic_check_king_square = cosmic_state?.in_check ? find_king_square(cosmic_pieces, cosmic_turn) : null;
  check_attackers = checking_squares();
  const history = game.history({verbose: true});
  const last = history.at(-1);
  last_squares = last ? [last.from, last.to] : [];
  for (const button of squares) {
    const square = button.dataset.square;
    const piece = cosmic_mode ? cosmic_pieces.get(square) : game.get(square);
    const possible = legal_moves.find(move => move.to === square);
    button.innerHTML = piece_markup(piece, square) + `<span class="chess_coordinate" aria-hidden="true">${square}</span>`;
    button.setAttribute('aria-label', square + (piece ? `, ${side_name(piece.color)} ${t(piece_names[piece.type])}` : t(', empty')) + (possible ? t(', legal destination') : ''));
    button.setAttribute('aria-selected', String(selected_square === square));
    button.classList.toggle('legal_move', Boolean(possible));
    button.classList.toggle('legal_capture', Boolean(possible && piece));
    button.classList.toggle('last_move', !cosmic_mode && last_squares.includes(square));
    button.classList.toggle('in_check', square === cosmic_check_king_square);
    button.tabIndex = square === focus_square ? 0 : -1;
  }
  undo_button.disabled = cosmic_mode ? cosmic_history.length === 0 : history.length === 0;
  const has_offboard_piece = cosmic_mode && [...cosmic_pieces.keys()].some(square => !is_visible_square(square));
  let message = cosmic_mode
    ? cosmic_state.outcome === 'checkmate'
      ? t('Checkmate. {side} wins.', {side: side_name(cosmic_turn === 'w' ? 'b' : 'w')})
      : cosmic_state.outcome === 'stalemate'
        ? t('Draw by stalemate.')
        : cosmic_turn === 'b'
          ? `${cosmic_state.in_check ? t('Check!') + ' ' : ''}${document.hidden ? t('Obsidian will move when you return.') : t('Obsidian is thinking…')}`
          : `${cosmic_state.in_check ? t('Check!') + ' ' : ''}${has_offboard_piece ? t('Beyond the visible board · Your move.') : t('Your move · Ivory.')}`
    : game.turn() === 'b' ? (document.hidden ? t('Obsidian will move when you return.') : t('Obsidian is thinking…')) : t('Your move · Ivory.');
  if (!cosmic_mode) {
    if (game.isCheckmate()) message = t('Checkmate. {side} wins.', {side: side_name(game.turn() === 'w' ? 'b' : 'w')});
    else if (game.isStalemate()) message = t('Draw by stalemate.');
    else if (game.isThreefoldRepetition()) message = t('Draw by repetition.');
    else if (game.isInsufficientMaterial()) message = t('Draw: insufficient material.');
    else if (game.isDraw()) message = t('Draw.');
    else if (game.isCheck()) message += ' ' + t('Check!');
  }
  status.textContent = message;
  if ((message === t('Checkmate. {side} wins.', {side: t('Ivory')})) !== human_win_sent) { human_win_sent = !human_win_sent; window.cosmic_last_win = human_win_sent ? win_snapshot() : null; if (human_win_sent) document.dispatchEvent(new CustomEvent('cosmic:human_win', {detail: window.cosmic_last_win})); }
  render_cosmic_layer();
}
function clear_selection() { selected_square = null; legal_moves = []; }
function enter_cosmic_mode(from, to, promotion) {
  cosmic_pieces = seed_cosmic_position();
  cosmic_history = [];
  cosmic_turn = 'w';
  cosmic_mode = true;
  perform_cosmic_move(from, to, promotion);
}
function perform_cosmic_move(from, to, promotion = 'q') {
  const move = legal_moves.find(candidate => candidate.to === to);
  const piece = cosmic_pieces.get(from);
  if (!piece || !move) return;
  cosmic_history.push({pieces: [...cosmic_pieces].map(([square, item]) => ({square, ...item})), turn: cosmic_turn});
  if (cosmic_history.length > 100) cosmic_history.shift();
  cosmic_pieces.delete(from);
  cosmic_pieces.delete(to);
  if (needs_promotion(piece, to)) piece.type = promotion;
  cosmic_pieces.set(to, piece);
  cosmic_turn = piece.color === 'w' ? 'b' : 'w';
  focus_square = is_visible_square(to) ? to : focus_square;
  clear_selection();
  save_game();
  render_board();
  play_move_sounds(piece.color);
  if (cosmic_turn === 'b') request_cosmic_opponent();
}
function complete_move(move, focus_player = true) {
  try {
    const mover = game.turn();
    game.move(move);
    focus_square = move.to;
    clear_selection();
    save_game();
    render_board();
    play_move_sounds(mover);
    if (focus_player) squares.find(button => button.dataset.square === focus_square)?.focus({preventScroll: true});
    request_opponent();
  } catch { status.textContent = t('That move is not available. Choose a highlighted square.'); }
}
function activate_square(square) {
  if (cosmic_mode) {
    if (cosmic_turn !== 'w' || cosmic_position_state().outcome) return;
    const chosen = legal_moves.some(move => move.to === square);
    if (selected_square && chosen) {
      if (needs_promotion(cosmic_pieces.get(selected_square), square)) choose_promotion(selected_square, square);
      else perform_cosmic_move(selected_square, square);
      return;
    }
    const piece = cosmic_pieces.get(square);
    if (piece?.color === cosmic_turn) {
      if (selected_square === square) clear_selection();
      else { selected_square = square; legal_moves = cosmic_moves_for(square); }
    } else clear_selection();
    render_board();
    return;
  }
  focus_square = square;
  if (game.isGameOver() || game.turn() !== 'w') return;
  const chosen = legal_moves.filter(move => move.to === square);
  if (selected_square && chosen.length) {
    if (chosen.some(move => move.promotion) || needs_promotion(game.get(selected_square), square)) {
      choose_promotion(selected_square, square);
      return;
    }
    if (!is_visible_square(square)) { enter_cosmic_mode(selected_square, square); return; }
    complete_move({from: selected_square, to: square});
    return;
  }
  const piece = game.get(square);
  if (piece && piece.color === game.turn()) {
    if (selected_square === square) clear_selection();
    else { selected_square = square; legal_moves = [...game.moves({square, verbose: true}), ...cosmic_moves_for(square)]; }
  } else clear_selection();
  render_board();
}
function opponent_fallback() { if (cosmic_mode) return; const legal = game.moves({verbose: true}); const move = legal.find(candidate => candidate.captured) || legal[0]; if (move) complete_move(move, false); }
function request_opponent() {
  if (cosmic_mode) { request_cosmic_opponent(); return; }
  if (game.turn() !== 'b' || game.isGameOver() || document.hidden || opponent_worker) return;
  clear_selection(); render_board(); board.setAttribute('aria-busy', 'true');
  const request_id = ++opponent_request; const fen = game.fen();
  try {
    opponent_worker = new Worker(new URL('./chess_worker.mjs', import.meta.url), {type: 'module'});
    opponent_worker.addEventListener('message', event => {
      if (event.data.request_id !== opponent_request || event.data.fen !== game.fen() || game.turn() !== 'b' || cosmic_mode) return;
      const result = event.data; cancel_opponent();
      if (result.error || !result.move) { opponent_fallback(); return; }
      try { game.move(result.move); clear_selection(); save_game(); render_board(); play_move_sounds('b'); } catch { opponent_fallback(); }
    });
    opponent_worker.addEventListener('error', () => { if (request_id !== opponent_request) return; cancel_opponent(); opponent_fallback(); });
    opponent_worker.postMessage({request_id, fen});
  } catch { cancel_opponent(); opponent_fallback(); }
}
function request_cosmic_opponent() {
  if (!cosmic_mode || cosmic_turn !== 'b' || document.hidden || cosmic_opponent_timer !== null || cosmic_position_state().outcome) return;
  clear_selection();
  render_board();
  cosmic_opponent_timer = setTimeout(() => {
    cosmic_opponent_timer = null;
    if (!cosmic_mode || cosmic_turn !== 'b' || document.hidden) return;
    const available = [];
    for (const [from, piece] of cosmic_pieces) {
      if (piece.color !== 'b') continue;
      available.push(...cosmic_moves_for(from));
    }
    if (!available.length) { render_board(); return; }
    const captures = available.filter(move => move.captured);
    const move = (captures.length ? captures : available)[Math.floor(Math.random() * (captures.length ? captures.length : available.length))];
    selected_square = move.from;
    legal_moves = cosmic_moves_for(move.from);
    perform_cosmic_move(move.from, move.to);
  }, 550);
}

board.addEventListener('keydown', event => {
  if (event.key === 'Escape') { clear_selection(); render_board(); return; }
  const index = squares.indexOf(document.activeElement);
  if (index < 0) return;
  const offsets = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8};
  let next = index;
  if (event.key in offsets) { event.preventDefault(); next = Math.max(0, Math.min(63, index + offsets[event.key])); }
  else if (event.key === 'Home') { event.preventDefault(); next = Math.floor(index / 8) * 8; }
  else if (event.key === 'End') { event.preventDefault(); next = Math.floor(index / 8) * 8 + 7; }
  else return;
  focus_square = squares[next].dataset.square;
  for (const button of squares) button.tabIndex = button === squares[next] ? 0 : -1;
  squares[next].focus();
});
promotion_dialog.querySelectorAll('[data-promotion]').forEach(button => button.addEventListener('click', () => {
  if (!pending_promotion) return;
  const move = {...pending_promotion, promotion: button.dataset.promotion};
  pending_promotion = null;
  promotion_dialog.close();
  if (cosmic_mode) perform_cosmic_move(move.from, move.to, move.promotion);
  else if (!is_visible_square(move.to)) enter_cosmic_mode(move.from, move.to, move.promotion);
  else complete_move(move);
}));
promotion_dialog.addEventListener('cancel', () => { pending_promotion = null; clear_selection(); render_board(); });
promotion_dialog.addEventListener('close', () => squares.find(button => button.dataset.square === focus_square)?.focus({preventScroll: true}));
undo_button.addEventListener('click', () => {
  cancel_opponent();
  if (cosmic_mode && cosmic_history.length) {
    const restore = snapshot => {
      cosmic_pieces = new Map(snapshot.pieces.map(piece => [piece.square, {type: piece.type, color: piece.color}]));
      cosmic_turn = snapshot.turn;
    };
    restore(cosmic_history.pop());
    if (cosmic_turn === 'b' && cosmic_history.length) restore(cosmic_history.pop());
    if (!cosmic_history.length && [...cosmic_pieces.keys()].every(is_visible_square) && game.history().length === 0) { cosmic_mode = false; cosmic_turn = 'w'; }
  } else if (!cosmic_mode && game.history().length) { game.undo(); if (game.turn() === 'b' && game.history().length) game.undo(); }
  clear_selection(); save_game(); render_board();
});
document.querySelector('#btn_new_game').addEventListener('click', () => { cancel_opponent(); game.reset(); cosmic_mode = false; cosmic_turn = 'w'; cosmic_pieces.clear(); cosmic_history = []; clear_selection(); focus_square = 'a8'; save_game(); render_board(); document.dispatchEvent(new Event('cosmic:new_game')); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { cancel_opponent(); render_board(); } else request_opponent(); });
window.addEventListener('pagehide', cancel_opponent);
window.addEventListener('pageshow', request_opponent);
const resize_observer = new ResizeObserver(render_cosmic_layer);
resize_observer.observe(board);
// Anything that changes the page layout (victory wall, fonts, translations, images) can move the board,
// so pieces and routes outside the visible board are redrawn whenever the page or the chess block changes size.
resize_observer.observe(document.body);
resize_observer.observe(board.closest('.play') || board.parentElement);
document.fonts?.ready.then(render_cosmic_layer).catch(() => {});
window.addEventListener('load', render_cosmic_layer);
window.addEventListener('resize', render_cosmic_layer, {passive: true});
window.addEventListener('scroll', render_cosmic_layer, {passive: true});
render_board();
request_opponent();
