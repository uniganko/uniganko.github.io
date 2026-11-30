(() => {
  const targets = ['.hero', '#play', '#games', '#about', '#me', '.bottom']
    .map((selector) => document.querySelector(selector))
    .filter(Boolean);
  if (targets.length < 2) return;

  const t = (text) => window.uni_t ? window.uni_t(text) : text;
  const nav = document.createElement('nav');
  nav.className = 'section_nav';
  nav.setAttribute('aria-label', t('Jump between sections'));
  nav.innerHTML =
    '<button type="button" data-go="top" aria-label="' + t('Back to top') + '">⤒</button>' +
    '<button type="button" data-go="prev" aria-label="' + t('Previous section') + '">↑</button>' +
    '<button type="button" data-go="next" aria-label="' + t('Next section') + '">↓</button>';
  document.body.appendChild(nav);

  const buttons = {
    top: nav.querySelector('[data-go="top"]'),
    prev: nav.querySelector('[data-go="prev"]'),
    next: nav.querySelector('[data-go="next"]')
  };
  const reduced_motion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch_only = matchMedia('(hover: none)');
  const margin = 12;
  let idle_timer = 0;

  function top_of(element) {
    return element.getBoundingClientRect().top + window.scrollY;
  }

  // Where the page ends up when a section is chosen: its top (minus the margin), capped by how far the page can scroll.
  function position_of(element) {
    if (element === targets[0]) return 0;
    const max_scroll = document.documentElement.scrollHeight - window.innerHeight;
    return Math.max(0, Math.min(top_of(element) - margin, max_scroll));
  }

  // Previous and next are decided by scroll position alone, so short sections that share the screen still count.
  function previous_target() {
    let found = null;
    targets.forEach((element) => { if (position_of(element) < window.scrollY - 4) found = element; });
    return found;
  }

  function next_target() {
    return targets.find((element) => position_of(element) > window.scrollY + 4) || null;
  }

  function at_bottom() {
    return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  }

  function scroll_to(y) {
    window.scrollTo({ top: Math.max(0, y), behavior: reduced_motion.matches ? 'auto' : 'smooth' });
  }

  function update() {
    const near_top = window.scrollY < 40;
    buttons.top.hidden = near_top;
    buttons.prev.hidden = near_top || !previous_target();
    buttons.next.hidden = at_bottom() || !next_target();
    nav.classList.toggle('is_empty', buttons.top.hidden && buttons.prev.hidden && buttons.next.hidden);
    if (touch_only.matches) {
      nav.classList.add('is_visible');
      clearTimeout(idle_timer);
      idle_timer = setTimeout(() => nav.classList.remove('is_visible'), 1800);
    }
  }

  nav.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.go === 'top') scroll_to(0);
    if (button.dataset.go === 'prev') {
      const target = previous_target();
      if (target) scroll_to(position_of(target));
    }
    if (button.dataset.go === 'next') {
      const target = next_target();
      if (target) scroll_to(position_of(target));
    }
  });

  let frame = 0;
  window.addEventListener('scroll', () => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; update(); });
  }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
