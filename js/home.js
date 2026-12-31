// Home page: the sliders, and the turning mandir. The 3D file loads only when it is needed.
let lib; const lib3 = () => lib ||= import('./studio3d.js?v=17');
const lean = navigator.connection?.saveData;
const seen = (el, f, rootMargin = '0px') => new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); f(); } }, { rootMargin }).observe(el);

for (const c of document.querySelectorAll('.cmp')) c.querySelector('input').oninput = e => c.style.setProperty('--p', e.target.value + '%');

// the line work fills in first (CSS), then the 3D view takes over from the same frame; without 3D the still picture stays
const stage = document.getElementById('stage'), box = stage.querySelector('.live');
async function live() {
  const m = await lib3(); box.speed = 1.5; m.preview(box, m.MANDIR);
  await Promise.all(stage.querySelector('.solid').getAnimations().map(a => a.finished)); stage.classList.add('on');
  box.querySelector('[aria-pressed]').click();
  // let the page scroll when the mouse wheel is used over the model
  box.addEventListener('wheel', e => e.stopPropagation(), { capture: true });
  const turn = box.querySelector('[aria-pressed]'); let paused = false;
  new IntersectionObserver(([e]) => { if (e.isIntersecting ? paused : box.spin) { paused = !e.isIntersecting; turn.click(); } }).observe(stage);
}
if (!lean && !matchMedia('(prefers-reduced-motion:reduce)').matches) addEventListener('load', () => (window.requestIdleCallback || setTimeout)(() => seen(stage, () => live().catch(() => {}))));

// The home page shows six picked styles. studio.html lists every style by itself.
