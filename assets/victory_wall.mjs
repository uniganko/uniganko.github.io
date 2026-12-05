// Cosmic Chess victory wall: "Last human to beat Obsidian" + the winner's short message.
// Backend: Firebase Firestore (doc wall/latest). Until FIREBASE_CONFIG is filled, add ?mock to the URL to test with local data.

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBGMXl-1bxCAWWYDGKCdgWH5fDNREzXHSQ',
  authDomain: 'uniganko-site.firebaseapp.com',
  projectId: 'uniganko-site',
  storageBucket: 'uniganko-site.firebasestorage.app',
  messagingSenderId: '986092391724',
  appId: '1:986092391724:web:990a4757492aa9f755b089'
}; // public web config (not a secret); access is controlled by the Firestore rules
const MAX_LENGTH = 30;

// Every visible string lives here so the site translation can replace them.
const TEXT = {
  last_victory: 'Last human to beat Obsidian',
  left_message: 'They left a message:',
  just_now: 'just now',
  no_victory: 'No human has beaten Obsidian yet.',
  you_won: 'You beat Obsidian. Leave a message for the next human.',
  placeholder: 'Up to 30 characters',
  post: 'Post',
  posting: 'Posting…',
  posted: 'Posted. Obsidian is not amused.',
  failed: 'Could not post. Try again in a moment.',
  blocked: 'Keep it friendly, and no links or numbers.',
  too_soon: 'Someone just posted. Try again in a moment.',
  share: 'Share your victory',
  share_name: 'Winner’s name (optional)',
  card_kicker: 'COSMIC CHESS',
  card_title: 'Obsidian blinked first.',
  move_one: '{n} move',
  move_many: '{n} moves',
  today: 'Today is {date}.',
  card_footer: 'Your move. Good luck.',
  card_code: 'Victory',
  share_text: 'I beat Obsidian in Cosmic Chess. Your move.'
};
// Translated pages provide window.uni_t (assets/i18n.js); English stays as the fallback.
if (window.uni_t) for (const key in TEXT) TEXT[key] = window.uni_t(TEXT[key]);

const mock = new URLSearchParams(location.search).has('mock');
const wall = document.querySelector('#victory_wall');
if (wall && (FIREBASE_CONFIG || mock)) start().catch(() => { wall.hidden = true; });

// Strong insults and slurs in the site's languages. Mild words (bosta, damn, crap...) are allowed on purpose.
const BLOCKED = [
  'fuck','fuk','fck','cunt','bitch','whore','slut','nigg','fag','retard','pussy','nazi','hitler','porra','caralh','buceta','boceta','puta','viad','bicha','cuzao','arrombad','fdp','pqp','vagabund','foder','fodid','joder','cabron','pendej','chinga','verga','maricon','gilipoll','zorra','culero','hijueput','putain','salope','connard','connass','encul','batard','fotze','hurensohn','wichser','arschloch','schlampe','schwuchtel','cazzo','stronz','vaffancul','troia','frocio','minchia','coglion','сука','блят','бля','хуй','хуё','пизд','пидор','мудак','шлюх','orospu','siktir','yarrak','pezevenk','kurwa','chuj','pierdol','jebac','jebać','pizda','anjing','bangsat','kontol','memek','ngentot','goblok','くそ','死ね','ちんこ','まんこ','씨발','시발','병신','좆','개새끼','他妈','操你','傻逼','婊子','滚蛋','شرموط','منيوك','चूत','भोसड','मादरचोद','बहनचोद','लौड़ा','chutiya','madarchod','behenchod','bhosd','twat','ебат','ебан','ебл'
];
const LEET = {'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s','!':'i'};

function normalize(text) {
  return text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[013457@$!]/g, c => LEET[c]).replace(/[._\-*]+/g, '').replace(/(.)\1{2,}/g, '$1');
}
// Words checked one by one (so "can I get" never matches across spaces); letters typed apart ("f u c k") are joined first.
function words_of(text) {
  const parts = normalize(text).split(/\s+/).filter(Boolean), words = [];
  let run = '';
  for (const part of parts) { if ([...part].length === 1) run += part; else { if (run) words.push(run); run = ''; words.push(part); } }
  if (run) words.push(run);
  return words;
}
function is_allowed(text) {
  if (/https?:|www\.|\.(com|net|org|br|io|gg|ly|me)\b|@\w/i.test(text)) return false;
  if ((text.match(/\d/g) || []).length >= 5) return false;
  const words = words_of(text), flat = words.join('');
  return !BLOCKED.some(bad => { const b = normalize(bad); return b.length >= 5 ? flat.includes(b) : words.some(w => w.includes(b)); });
}

function time_ago(date) {
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  const format = new Intl.RelativeTimeFormat(document.documentElement.lang || 'en', {numeric: 'auto'});
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  return TEXT.just_now;
}

async function mock_backend() {
  {
    const key = 'cosmic_wall_mock';
    return {
      async read() { try { const d = JSON.parse(localStorage.getItem(key)); return d ? {message: d.message, name: d.name || '', at: new Date(d.at)} : {message: 'Obsidian blinked first.', at: new Date(Date.now() - 3 * 86400000)}; } catch { return {message: 'Obsidian blinked first.', at: new Date(Date.now() - 3 * 86400000)}; } },
      async record() { try { localStorage.setItem(key, JSON.stringify({message: '', at: Date.now()})); } catch {} },
      async write(fields) { try { const d = JSON.parse(localStorage.getItem(key)) || {}; localStorage.setItem(key, JSON.stringify({...d, ...fields, at: d.at || Date.now()})); } catch {} }
    };
  }
}
async function backend() {
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const {initializeApp} = await import(base + 'firebase-app.js');
  const {getFirestore, doc, getDoc, setDoc, updateDoc, serverTimestamp} = await import(base + 'firebase-firestore.js');
  const ref = doc(getFirestore(initializeApp(FIREBASE_CONFIG)), 'wall', 'latest');
  let recorded = false;
  return {
    async read() { const snap = await getDoc(ref); if (!snap.exists()) return null; const d = snap.data(); return {message: d.message, name: typeof d.name === 'string' ? d.name : '', at: d.at.toDate()}; },
    // A win is recorded as soon as it happens (empty message); the winner's message is added to that same record.
    async record() { await setDoc(ref, {message: '', at: serverTimestamp()}); recorded = true; },
    async write(fields) { if (recorded) await updateDoc(ref, fields); else await setDoc(ref, {message: '', ...fields, at: serverTimestamp()}); }
  };
}

async function start() {
  const store = mock ? await mock_backend() : await backend();
  wall.hidden = false;
  wall.innerHTML = `<p class="victory_line"><span class="victory_label"></span> <strong class="victory_winner" hidden></strong> <span class="victory_when"></span></p><p class="victory_line victory_note" hidden></p><p class="victory_message" hidden></p><p class="victory_today"></p>
<form class="victory_form" hidden><label class="victory_prompt" for="victory_input"></label><input class="victory_name" maxlength="20" autocomplete="off" spellcheck="false"><div class="victory_row"><input id="victory_input" maxlength="${MAX_LENGTH}" autocomplete="off" spellcheck="false"><button class="primary" type="submit"></button></div><p class="victory_feedback" aria-live="polite"></p></form>
<div class="victory_share" hidden><button class="chess_secondary" type="button"></button></div>`;
  const today = wall.querySelector('.victory_today'), label = wall.querySelector('.victory_label'), when = wall.querySelector('.victory_when'), winner = wall.querySelector('.victory_winner'), quote = wall.querySelector('.victory_message'), note = wall.querySelector('.victory_note');
  const form = wall.querySelector('form'), input = form.querySelector('#victory_input'), button = form.querySelector('button'), feedback = form.querySelector('.victory_feedback');
  const share = wall.querySelector('.victory_share'), share_name = form.querySelector('.victory_name'), share_button = share.querySelector('button');
  share_name.placeholder = TEXT.share_name; share_name.setAttribute('aria-label', TEXT.share_name); share_button.textContent = TEXT.share;
  let last_win = null, sent_name = '';
  share_button.addEventListener('click', async () => {
    if (!last_win) return;
    const name = share_name.value.trim();
    if (name && !is_allowed(name)) { feedback.textContent = TEXT.blocked; return; }
    share_button.disabled = true;
    if (name && name !== sent_name) { try { await store.write({name}); sent_name = name; await refresh(); } catch {} }
    try { await share_victory(last_win, name); } catch {}
    share_button.disabled = false;
  });
  form.querySelector('label').textContent = TEXT.you_won; input.placeholder = TEXT.placeholder; button.textContent = TEXT.post;

  async function refresh() {
    today.textContent = TEXT.today.replace('{date}', new Date().toLocaleDateString(document.documentElement.lang || undefined, {day: 'numeric', month: 'long', year: 'numeric'}));
    let latest = null;
    try { latest = await store.read(); } catch {}
    if (latest) {
      label.textContent = TEXT.last_victory + ':'; when.textContent = time_ago(latest.at);
      winner.hidden = !latest.name; winner.textContent = latest.name ? latest.name + ' ·' : '';
      note.hidden = quote.hidden = !latest.message; note.textContent = TEXT.left_message; quote.textContent = latest.message ? `“${latest.message}”` : '';
    } else { label.textContent = TEXT.no_victory; when.textContent = ''; winner.hidden = true; note.hidden = quote.hidden = true; }
  }

  // Record each win once, even if the winner never writes a message (a restored finished game is not a new win).
  async function record_win(detail) {
    const id = detail ? detail.moves + ':' + detail.pieces.map(p => p.square + p.piece.color + p.piece.type).join('') : '';
    try { if (localStorage.getItem('cosmic_win_recorded') === id) return; localStorage.setItem('cosmic_win_recorded', id); } catch {}
    try { await store.record(); await refresh(); } catch {}
  }
  function on_win(detail) { record_win(detail); last_win = detail || null; share.hidden = !last_win; form.hidden = false; feedback.textContent = ''; input.value = ''; sent_name = ''; share_name.disabled = false; input.disabled = false; button.disabled = false; }
  document.addEventListener('cosmic:human_win', event => on_win(event.detail));
  if (window.cosmic_last_win) on_win(window.cosmic_last_win);
  document.addEventListener('cosmic:new_game', () => { form.hidden = true; share.hidden = true; last_win = null; });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = input.value.trim().slice(0, MAX_LENGTH), name = share_name.value.trim().slice(0, 20);
    if (!message && !name) return;
    if ((message && !is_allowed(message)) || (name && !is_allowed(name))) { feedback.textContent = TEXT.blocked; return; }
    button.disabled = true; button.textContent = TEXT.posting;
    const fields = {}; if (message) fields.message = message; if (name) fields.name = name;
    try {
      // If the database refuses the name field, the message still goes up without it.
      try { await store.write(fields); }
      catch (error) { if (!name || !message) throw error; delete fields.name; await store.write(fields); }
      if (fields.name) sent_name = name;
      feedback.textContent = TEXT.posted; input.disabled = true; share_name.disabled = !!fields.name; await refresh();
    }
    catch (error) { feedback.textContent = String(error?.code).includes('permission') ? TEXT.too_soon : TEXT.failed; button.disabled = false; }
    button.textContent = TEXT.post;
  });
  await refresh();
}

// ---------- Victory card (an image the winner can share or save) ----------
// The code on the card is decorative: without a server nothing can truly prove the win.
function victory_code(win, name, date) {
  let h = 2166136261;
  for (const c of `${name}|${win.moves}|${date.toISOString().slice(0, 16)}|${win.pieces.map(p => p.square + p.piece.color + p.piece.type).join('')}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = ''; h >>>= 0;
  for (let i = 0; i < 8; i++) { out += abc[h % 32]; h = Math.floor(h / 32) || (h + 7919) * 31 % 4294967291; }
  return out.slice(0, 4) + '-' + out.slice(4);
}
function load_image(src) { return new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = src; }); }
function svg_url(markup, fill) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="${fill}">${markup}</svg>`); }
function tinted(img, w, h, color) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.drawImage(img, 0, 0, w, h); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, w, h); return c;
}

// The Obsidian king, standing alone, eyes going dark with a little smoke. No fallen pieces on purpose.
// The Obsidian king, standing alone with the same rising smoke as the Cosmic Chess banner (no eyes, no fallen pieces).
function king_art() {
  const flames = document.querySelector('.d_flames');
  let smoke = '';
  if (flames) {
    const copy = flames.cloneNode(true);
    copy.querySelectorAll('animate').forEach(node => node.remove());
    copy.removeAttribute('class'); copy.removeAttribute('style');
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('viewBox', '6 -24 50 40'); copy.setAttribute('x', '-3'); copy.setAttribute('y', '-41.5'); copy.setAttribute('width', '75'); copy.setAttribute('height', '60');
    copy.setAttribute('overflow', 'visible');
    smoke = copy.outerHTML;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -44 88 92" overflow="visible">
<defs><filter id="king_rim" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="0" stdDeviation=".5" flood-color="#8f9cf0"/><feDropShadow dx="0" dy="0" stdDeviation="2.2" flood-color="#6c7bd8" flood-opacity=".8"/></filter></defs>
${smoke}
<g fill="#141834" filter="url(#king_rim)"><path d="M21 3h6v6h6v6h-6v7h-6v-7h-6V9h6Z"/><path d="M12 23c7-3 17-3 24 0-2 5-7 7-6 11l5 5.8H13L18 34c1-4-4-6-6-11Z"/><rect x="11.47" y="39.21" width="25.06" height="4.79"/></g></svg>`;
}

async function draw_card(win, name, date) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  try { await document.fonts.ready; } catch {}
  const bg = x.createRadialGradient(W / 2, 560, 60, W / 2, 640, 900); bg.addColorStop(0, '#1c2142'); bg.addColorStop(.55, '#0d1124'); bg.addColorStop(1, '#070b13');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 140; i++) { x.fillStyle = `rgba(245,244,255,${.15 + rnd() * .5})`; x.beginPath(); x.arc(rnd() * W, rnd() * H, rnd() * 1.6 + .3, 0, 7); x.fill(); }
  x.textAlign = 'center';
  x.fillStyle = '#b1a4ff'; x.font = '700 26px "Space Mono", monospace'; x.fillText(TEXT.card_kicker.split('').join(' '), W / 2, 78);
  try { const king = await load_image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(king_art())); const kh = 300, kw = kh * 88 / 92; x.drawImage(king, (W - kw) / 2, 70, kw, kh); } catch {}
  const fit = (text, size, weight, min) => { x.font = `${weight} ${size}px "Space Grotesk", sans-serif`; while (x.measureText(text).width > W - 120 && size > min) { size -= 2; x.font = `${weight} ${size}px "Space Grotesk", sans-serif`; } };
  if (name) {
    x.fillStyle = '#f5f4ff'; fit(name, 84, 700, 40); x.fillText(name, W / 2, 432);
    x.fillStyle = '#b1a4ff'; fit(TEXT.card_title, 40, 500, 26); x.fillText(TEXT.card_title, W / 2, 488);
  } else { x.fillStyle = '#f5f4ff'; fit(TEXT.card_title, 78, 700, 40); x.fillText(TEXT.card_title, W / 2, 440); }
  // board
  const size = 560, cell = size / 8, bx = (W - size) / 2, by = name ? 530 : 490;
  x.save(); x.shadowColor = '#6c7bd899'; x.shadowBlur = 50; x.fillStyle = '#141a38'; x.fillRect(bx, by, size, size); x.restore();
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { x.fillStyle = (r + f) % 2 ? '#141a38' : '#20284f'; x.fillRect(bx + f * cell, by + r * cell, cell, cell); }
  x.strokeStyle = '#6c7bd866'; x.lineWidth = 2; x.strokeRect(bx, by, size, size);
  let uni = null; try { uni = await load_image('assets/img_uniganko_uni.svg'); } catch {}
  for (const {square, piece} of win.pieces) {
    const f = square.charCodeAt(0) - 97, r = 8 - Number(square.slice(1));
    if (!(f >= 0 && f < 8 && r >= 0 && r < 8)) continue;
    const px = bx + f * cell, py = by + r * cell, ivory = piece.color === 'w';
    const color = ivory ? '#f4f2ff' : '#141834';
    x.save(); x.shadowColor = ivory ? '#b4a8f0cc' : '#a9b4ff'; x.shadowBlur = ivory ? 14 : 9;
    if (piece.type === 'n' && uni) {
      const h = cell * .83, w = h * uni.width / uni.height;
      x.drawImage(tinted(uni, Math.round(w * 2), Math.round(h * 2), color), px + (cell - w) * .2465, py + (cell - h) / 2, w, h);
    } else if (win.shapes?.[piece.type]) {
      const img = await load_image(svg_url(win.shapes[piece.type], color)); x.drawImage(img, px + cell * .08, py + cell * .08, cell * .84, cell * .84);
    }
    x.restore();
  }
  // footer
  const fy = by + size + 70;
  const locale = document.documentElement.lang || undefined;
  x.fillStyle = '#f5f4ff'; x.font = '500 38px "Space Grotesk", sans-serif';
  x.fillText(`${(win.moves === 1 ? TEXT.move_one : TEXT.move_many).replace('{n}', win.moves)} · ${date.toLocaleDateString(locale, {day: 'numeric', month: 'short', year: 'numeric'})}`, W / 2, fy);
  x.fillStyle = '#a5a4bb'; x.font = '400 26px "Space Mono", monospace'; x.fillText(`${TEXT.card_code} ${victory_code(win, name, date)}`, W / 2, fy + 52);
  x.fillStyle = '#b1a4ff'; x.font = '700 34px "Space Grotesk", sans-serif'; x.fillText('uniganko.com', W / 2, H - 70);
  x.fillStyle = '#a5a4bb'; x.font = '400 22px "Space Mono", monospace'; x.fillText(TEXT.card_footer.toUpperCase(), W / 2, H - 30);
  return c;
}

async function share_victory(win, name) {
  const canvas = await draw_card(win, name, new Date());
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const file = new File([blob], 'cosmic-chess-victory.png', {type: 'image/png'});
  if (navigator.canShare?.({files: [file]})) {
    try { await navigator.share({files: [file], text: TEXT.share_text + ' https://www.uniganko.com/#play'}); return; } catch (error) { if (error?.name === 'AbortError') return; }
  }
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = file.name;
  document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
// For local tests: window.__victory_card(detail, name) returns the card canvas.
if (mock) window.__victory_card = draw_card;
