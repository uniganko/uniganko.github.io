// Cosmic Chess victory wall: "Last human victory" + the winner's short message.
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
  last_victory: 'Last human victory',
  just_now: 'just now',
  no_victory: 'No human has beaten Obsidian yet.',
  you_won: 'You beat Obsidian. Leave a message for the next human.',
  placeholder: 'Up to 30 characters',
  post: 'Post',
  posting: 'Posting…',
  posted: 'Posted. Obsidian is not amused.',
  failed: 'Could not post. Try again in a moment.',
  blocked: 'Keep it friendly, and no links or numbers.',
  too_soon: 'Someone just posted. Try again in a moment.'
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
      async read() { try { const d = JSON.parse(localStorage.getItem(key)); return d ? {message: d.message, at: new Date(d.at)} : {message: 'Obsidian blinked first.', at: new Date(Date.now() - 3 * 86400000)}; } catch { return {message: 'Obsidian blinked first.', at: new Date(Date.now() - 3 * 86400000)}; } },
      async write(message) { try { localStorage.setItem(key, JSON.stringify({message, at: Date.now()})); } catch {} }
    };
  }
}
async function backend() {
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const {initializeApp} = await import(base + 'firebase-app.js');
  const {getFirestore, doc, getDoc, setDoc, serverTimestamp} = await import(base + 'firebase-firestore.js');
  const ref = doc(getFirestore(initializeApp(FIREBASE_CONFIG)), 'wall', 'latest');
  return {
    async read() { const snap = await getDoc(ref); if (!snap.exists()) return null; const d = snap.data(); return {message: d.message, at: d.at.toDate()}; },
    async write(message) { await setDoc(ref, {message, at: serverTimestamp()}); }
  };
}

async function start() {
  const store = mock ? await mock_backend() : await backend();
  wall.hidden = false;
  wall.innerHTML = `<p class="victory_line"><span class="victory_label"></span> <span class="victory_when"></span></p><p class="victory_message" hidden></p>
<form class="victory_form" hidden><label class="victory_prompt" for="victory_input"></label><div class="victory_row"><input id="victory_input" maxlength="${MAX_LENGTH}" autocomplete="off" spellcheck="false"><button class="primary" type="submit"></button></div><p class="victory_feedback" aria-live="polite"></p></form>`;
  const label = wall.querySelector('.victory_label'), when = wall.querySelector('.victory_when'), quote = wall.querySelector('.victory_message');
  const form = wall.querySelector('form'), input = form.querySelector('input'), button = form.querySelector('button'), feedback = form.querySelector('.victory_feedback');
  form.querySelector('label').textContent = TEXT.you_won; input.placeholder = TEXT.placeholder; button.textContent = TEXT.post;

  async function refresh() {
    let latest = null;
    try { latest = await store.read(); } catch {}
    if (latest) {
      label.textContent = TEXT.last_victory + ':'; when.textContent = time_ago(latest.at);
      quote.hidden = !latest.message; quote.textContent = latest.message ? `“${latest.message}”` : '';
    } else { label.textContent = TEXT.no_victory; when.textContent = ''; quote.hidden = true; }
  }

  document.addEventListener('cosmic:human_win', () => { form.hidden = false; feedback.textContent = ''; input.value = ''; input.disabled = false; button.disabled = false; });
  document.addEventListener('cosmic:new_game', () => { form.hidden = true; });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = input.value.trim().slice(0, MAX_LENGTH);
    if (!message) return;
    if (!is_allowed(message)) { feedback.textContent = TEXT.blocked; return; }
    button.disabled = true; button.textContent = TEXT.posting;
    try { await store.write(message); feedback.textContent = TEXT.posted; input.disabled = true; await refresh(); }
    catch (error) { feedback.textContent = String(error?.code).includes('permission') ? TEXT.too_soon : TEXT.failed; button.disabled = false; }
    button.textContent = TEXT.post;
  });
  await refresh();
}
