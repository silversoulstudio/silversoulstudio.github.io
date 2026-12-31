// Home page: the sliders, the turning mandir and the style gallery. The 3D file loads only when it is needed.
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

// styles added to the tool later show up here by themselves, drawn from the front
const grid = document.querySelector('.styles');
if (!lean) seen(grid, async () => {
  const m = await lib3().catch(() => null); if (!m) return;
  for (const [k, v] of Object.entries(m.STYLES)) if (!grid.querySelector(`[href$="=${k}"]`)) {
    const a = document.createElement('a'); a.className = 'sty'; a.href = 'studio.html?style=' + k;
    a.style = `--w:${v.width + 40};--y:${v.base ? 0 : 26}%`;
    a.innerHTML = `<div class="pic">${m.front(m.styleOf(k))}</div><span><b></b><small>${v.width} × ${v.height} mm</small></span>`; a.querySelector('b').textContent = v.name; grid.lastElementChild.before(a);
  }
}, '300px');
