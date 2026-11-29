(() => {
  const hero_art = document.querySelector('.hero_art');
  if (!hero_art) return;
  const motion_preference = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer_preference = matchMedia('(hover: hover) and (pointer: fine)');
  let animation_frame = 0;
  let pointer_x = 0;
  let pointer_y = 0;
  let enabled = false;
  function reset_position() {
    cancelAnimationFrame(animation_frame);
    animation_frame = 0;
    hero_art.style.removeProperty('--pointer_x');
    hero_art.style.removeProperty('--pointer_y');
  }
  function update_position() {
    animation_frame = 0;
    const horizontal = Math.max(-1, Math.min(1, pointer_x / window.innerWidth * 2 - 1));
    const vertical = Math.max(-1, Math.min(1, pointer_y / window.innerHeight * 2 - 1));
    hero_art.style.setProperty('--pointer_x', horizontal.toFixed(3));
    hero_art.style.setProperty('--pointer_y', vertical.toFixed(3));
  }
  function move_piece(event) {
    if (event.pointerType !== 'mouse' || !enabled) return;
    pointer_x = event.clientX;
    pointer_y = event.clientY;
    if (!animation_frame) animation_frame = requestAnimationFrame(update_position);
  }
  function configure_motion() {
    const should_enable = !motion_preference.matches && pointer_preference.matches;
    if (enabled === should_enable) return;
    enabled = should_enable;
    if (enabled) {
      window.addEventListener('pointermove', move_piece, {passive:true});
      document.documentElement.addEventListener('pointerleave', reset_position);
      window.addEventListener('blur', reset_position);
    } else {
      window.removeEventListener('pointermove', move_piece);
      document.documentElement.removeEventListener('pointerleave', reset_position);
      window.removeEventListener('blur', reset_position);
      reset_position();
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset_position(); });
  motion_preference.addEventListener('change', configure_motion);
  pointer_preference.addEventListener('change', configure_motion);
  configure_motion();
})();
