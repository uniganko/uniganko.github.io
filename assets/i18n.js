// Site language: runtime strings, first-visit language detection and the language button.
(() => {
  const LANGS = ['en', 'pt', 'es', 'ja', 'ko', 'zh-hans', 'zh-hant', 'th', 'de', 'fr', 'id', 'it', 'ru', 'pl', 'tr'];
  const KEY = 'uniganko_lang';
  const strings = window.UNI_STR || {};
  window.uni_t = (text, vars) => {
    let out = Object.prototype.hasOwnProperty.call(strings, text) ? strings[text] : text;
    if (vars) out = out.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? vars[key] : all));
    return out;
  };

  const path = location.pathname;
  const match = path.match(/^\/([a-z]{2}(?:-han[st])?)(?=\/|$)/);
  const current = match && LANGS.includes(match[1]) ? match[1] : 'en';
  const rest = current === 'en' ? path : path.slice(current.length + 1) || '/';
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch {}

  function preferred() {
    for (const tag of navigator.languages || [navigator.language || '']) {
      const lower = String(tag).toLowerCase();
      if (lower.startsWith('zh')) return /-(tw|hk|mo|hant)/.test(lower) ? 'zh-hant' : 'zh-hans';
      const base = lower.split('-')[0] === 'in' ? 'id' : lower.split('-')[0];
      if (LANGS.includes(base)) return base;
    }
    return 'en';
  }

  // First visit to an English page: follow the browser language once. A choice made with the button always wins.
  if (!saved && current === 'en' && !/bot|crawl|spider|slurp/i.test(navigator.userAgent)) {
    const wanted = preferred();
    try { localStorage.setItem(KEY, wanted); } catch {}
    if (wanted !== 'en') { location.replace('/' + wanted + rest + location.search + location.hash); return; }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const box = document.querySelector('.lang_switch');
    if (!box) return;
    const button = box.querySelector('.lang_current');
    const options = [...box.querySelectorAll('.lang_option')];
    const set_open = (open) => {
      box.classList.toggle('open', open);
      button.setAttribute('aria-expanded', String(open));
    };
    button.addEventListener('click', () => {
      const open = !box.classList.contains('open');
      set_open(open);
      if (open) options[0]?.focus({preventScroll: true});
    });
    options.forEach((option) => option.addEventListener('click', (event) => {
      try { localStorage.setItem(KEY, option.dataset.lang); } catch {}
      if (location.hash) { event.preventDefault(); location.href = option.getAttribute('href') + location.hash; }
    }));
    document.addEventListener('click', (event) => { if (!box.contains(event.target)) set_open(false); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && box.classList.contains('open')) { set_open(false); button.focus(); }
    });
  });
})();
