// Phones: tuck the page links behind a Menu button. Without JavaScript the links stay visible.
(() => {
  const box = document.querySelector('.nl') || document.getElementById('nav'); if (!box) return;
  const css = document.createElement('style');
  css.textContent = '.mb{display:none;font:600 14px Inter,system-ui,sans-serif;background:none;border:1px solid rgba(43,36,31,.3);border-radius:100px;padding:0 16px;min-height:44px;color:#2b241f;cursor:pointer}' +
    '@media(max-width:820px){.mb.on{display:block;margin-left:auto}nav>div{gap:8px!important}nav>div>a:first-child{font-size:11px!important;letter-spacing:.02em!important;white-space:nowrap}nav>div>a.btn{min-height:44px;box-sizing:border-box;display:flex!important;align-items:center;padding:0 13px!important;white-space:nowrap}.mb{padding:0 13px}' +
    '.lx{display:none!important}.lx.open{display:flex!important;flex-direction:column;order:9;width:100%;gap:0!important;padding:0 0 6px}.lx.open a{padding:13px 0!important;font-size:16px!important;border-top:1px solid rgba(43,36,31,.14)}}@media(max-width:375px){nav>div>a:first-child svg{display:none}}';
  document.head.append(css);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'mb on'; b.textContent = 'Menu'; b.setAttribute('aria-expanded', 'false');
  box.id ||= 'links'; b.setAttribute('aria-controls', box.id); box.classList.add('lx');
  const set = o => { box.classList.toggle('open', o); b.setAttribute('aria-expanded', o); b.textContent = o ? 'Close' : 'Menu'; };
  b.onclick = () => set(!box.classList.contains('open')); box.addEventListener('click', e => e.target.closest('a') && set(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('open')) { set(false); b.focus(); } });
  box.before(b);
  // the account page hides these links after sign-in, so hide the button with them
  if (box.id === 'nav') { const f = () => b.classList.toggle('on', !box.hidden); f(); new MutationObserver(f).observe(box, { attributes: true, attributeFilter: ['hidden'] }); }
})();
