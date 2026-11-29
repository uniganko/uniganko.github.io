(() => {
  const targets = ['.hero', '#games', '#about', '#play', '.bottom']
    .map((selector) => document.querySelector(selector))
    .filter(Boolean);
  if (targets.length < 2) return;

  const nav = document.createElement('nav');
  nav.className = 'section_nav';
  nav.setAttribute('aria-label', 'Jump between sections');
  nav.innerHTML =
    '<button type="button" data-go="top" aria-label="Back to top">⤒</button>' +
    '<button type="button" data-go="prev" aria-label="Previous section">↑</button>' +
    '<button type="button" data-go="next" aria-label="Next section">↓</button>';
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

  function previous_target() {
    const y = window.scrollY;
    return [...targets].reverse().find((element) => top_of(element) < y - margin) || null;
  }

  function next_target() {
    const y = window.scrollY;
    return targets.find((element) => top_of(element) > y + margin) || null;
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
      if (target) scroll_to(top_of(target) - margin);
    }
    if (button.dataset.go === 'next') {
      const target = next_target();
      if (target) scroll_to(top_of(target) - margin);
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
