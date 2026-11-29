export function file_name(index) {
  if (index < 0) return '-' + file_name(-index - 1);
  let label = '';
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    label = String.fromCharCode(97 + (value - 1) % 26) + label;
  }
  return label;
}

export function square_name(file, rank) {
  return file_name(file) + rank;
}

export function parse_square(square) {
  const match = /^(-?)([a-z]+)(-?\d+)$/i.exec(square);
  if (!match) return null;
  let file = 0;
  for (const character of match[2].toLowerCase()) file = file * 26 + character.charCodeAt(0) - 96;
  file -= 1;
  if (match[1]) file = -file - 1;
  return {file, rank: Number(match[3])};
}

export function is_visible_square(square) {
  const position = parse_square(square);
  return Boolean(position && position.file >= 0 && position.file < 8 && position.rank >= 1 && position.rank <= 8);
}

export function find_king_square(pieces, color) {
  for (const [square, piece] of pieces) if (piece.type === 'k' && piece.color === color) return square;
  return null;
}

export function is_square_attacked(square, by_color, pieces) {
  const target = parse_square(square);
  if (!target) return false;
  for (const [from, piece] of pieces) {
    if (piece.color !== by_color) continue;
    const start = parse_square(from);
    if (!start) continue;
    const file_delta = target.file - start.file;
    const rank_delta = target.rank - start.rank;
    const abs_file = Math.abs(file_delta);
    const abs_rank = Math.abs(rank_delta);
    if (piece.type === 'p') {
      if (abs_file === 1 && rank_delta === (piece.color === 'w' ? 1 : -1)) return true;
      continue;
    }
    if (piece.type === 'n') {
      if (abs_file * abs_rank === 2) return true;
      continue;
    }
    if (piece.type === 'k') {
      if (Math.max(abs_file, abs_rank) === 1) return true;
      continue;
    }
    const rook_line = file_delta === 0 || rank_delta === 0;
    const bishop_line = abs_file === abs_rank;
    if (piece.type === 'r' && !rook_line || piece.type === 'b' && !bishop_line || piece.type === 'q' && !rook_line && !bishop_line) continue;
    if (!['r', 'b', 'q'].includes(piece.type) || (!file_delta && !rank_delta)) continue;
    const file_step = Math.sign(file_delta);
    const rank_step = Math.sign(rank_delta);
    let file = start.file + file_step;
    let rank = start.rank + rank_step;
    let blocked = false;
    while (file !== target.file || rank !== target.rank) {
      if (pieces.has(square_name(file, rank))) { blocked = true; break; }
      file += file_step;
      rank += rank_step;
    }
    if (!blocked) return true;
  }
  return false;
}

export function generate_cosmic_moves({from, piece, pieces, cosmic_mode, is_visible, is_inside_site}) {
  const start = parse_square(from);
  if (!start || !piece) return [];
  const moves = [];
  const add_move = (file, rank, target) => {
    const to = square_name(file, rank);
    if (!is_inside_site(file, rank) || !cosmic_mode && is_visible(to)) return;
    if (target?.color === piece.color || target?.type === 'k') return;
    moves.push({from, to, piece: piece.type, color: piece.color, ...(target ? {captured: target.type} : {})});
  };
  const piece_at = (file, rank) => pieces.get(square_name(file, rank));

  if (piece.type === 'n') {
    for (const [file_step, rank_step] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
      add_move(start.file + file_step, start.rank + rank_step, piece_at(start.file + file_step, start.rank + rank_step));
    }
    return moves;
  }

  if (piece.type === 'p') {
    const direction = piece.color === 'w' ? 1 : -1;
    const one_rank = start.rank + direction;
    const one = piece_at(start.file, one_rank);
    if (!one && is_inside_site(start.file, one_rank)) {
      add_move(start.file, one_rank, null);
      const home_rank = piece.color === 'w' ? 2 : 7;
      const two_rank = start.rank + direction * 2;
      if (start.rank === home_rank && !piece_at(start.file, two_rank) && (cosmic_mode || !is_visible(square_name(start.file, two_rank)))) {
        add_move(start.file, two_rank, null);
      }
    }
    for (const file_step of [-1, 1]) {
      const target = piece_at(start.file + file_step, one_rank);
      if (target && target.color !== piece.color) add_move(start.file + file_step, one_rank, target);
    }
    return moves;
  }

  const directions = piece.type === 'r'
    ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
    : piece.type === 'b'
      ? [[1, 1], [1, -1], [-1, 1], [-1, -1]]
      : piece.type === 'q'
        ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
        : piece.type === 'k'
          ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
          : [];
  const sliding = piece.type === 'r' || piece.type === 'b' || piece.type === 'q';
  for (const [file_step, rank_step] of directions) {
    let file = start.file + file_step;
    let rank = start.rank + rank_step;
    while (is_inside_site(file, rank)) {
      const target = piece_at(file, rank);
      add_move(file, rank, target);
      if (!sliding || target) break;
      file += file_step;
      rank += rank_step;
    }
  }
  return moves;
}
