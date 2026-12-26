(() => {
const $ = id => document.getElementById(id), C = window.STUDIO, ready = !!(C.url && C.key);
const WA = 'https://wa.me/917040982521?text=' + encodeURIComponent('Hi, I want to unlock Pro on Silver Soul Studio. My account email is ');
const sb = ready ? supabase.createClient(C.url, C.key) : null;
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const say = (id, t, bad) => { $(id).textContent = t; $(id).classList.toggle('bad', !!bad); };

// ---- modes: the model numbers reference images from 0 ----
const KEEP = 'Keep the same camera angle, walls, windows, doors and proportions. ';
const REAL = ' Photorealistic interior photograph, natural light, realistic materials.';
const MODES = {
  restyle: { name: 'Restyle', slots: ['Your room', 'Style you like'], need: 1, label: 'What should change?', ph: 'e.g. warm wood wardrobe, beige walls, cove light',
    build: (t, n) => 'Redesign the room in image 0. ' + KEEP + (n > 1 ? 'Use the colours, materials and mood of image 1. ' : '') + t + '.' + REAL },
  material: { name: 'Material', slots: ['Your room', 'Material swatch'], need: 2, label: 'Where does the material go?', ph: 'e.g. on the wardrobe shutters and loft',
    build: t => 'Edit image 0. Apply the material shown in image 1 to: ' + t + '. ' + KEEP + 'Change nothing else.' + REAL },
  fresh: { name: 'From text', slots: ['Reference', 'Reference 2'], need: 0, label: 'Describe the image', ph: 'e.g. compact Mumbai bedroom, fluted headboard, bay window seat',
    build: (t, n) => t + '.' + (n ? ' Take the style from the reference image' + (n > 1 ? 's.' : '.') : '') + REAL },
};
const SIZES = { wide: 'Wide', square: 'Square', tall: 'Tall' };
let mode = 'restyle', size = 'wide', refs = [null, null], user = null, busy = false, signup = false;

function seg(box, items, cur, pick) {
  box.replaceChildren(...Object.entries(items).map(([k, v]) => {
    const b = el('button', { type: 'button', textContent: v.name || v, onclick: () => { pick(k); [...box.children].forEach(c => c.setAttribute('aria-pressed', c === b)); } });
    b.setAttribute('aria-pressed', k === cur); return b;
  }));
}
function drawMode() {
  const m = MODES[mode]; $('prL').textContent = m.label; $('pr').placeholder = m.ph;
  $('slots').replaceChildren(...m.slots.map((name, i) => {
    const r = refs[i], inp = el('input', { type: 'file', accept: 'image/*', id: 'ref' + i, onchange: e => load(i, e.target.files[0]) });
    const lab = el('label', { htmlFor: 'ref' + i }, el('b', { textContent: name }), el('small', { textContent: i < m.need ? 'Add photo' : 'Optional' }));
    const box = el('div', { className: 'slot' + (r ? ' full' : '') }, inp, lab);
    if (r) {
      lab.style.backgroundImage = `url(${r.url})`;
      const x = el('button', { type: 'button', className: 'x', onclick: () => { refs[i] = null; drawMode(); } }, el('i', { textContent: '×' }));
      x.setAttribute('aria-label', 'Remove ' + name); box.append(x);
    }
    box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); load(i, e.dataTransfer.files[0]); };
    return box;
  }));
}
// the model takes references under 512 px, so shrink them here
async function load(i, file) {
  if (!file) return;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 508 / Math.max(bmp.width, bmp.height));
    const c = el('canvas', { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9));
    refs[i] = { blob, url: URL.createObjectURL(blob) }; say('mkM', ''); drawMode();
  } catch { say('mkM', "Couldn't open that file. Try a JPG or PNG.", true); }
}
const ERR = {
  user_limit: "You've used today's images. They refresh at 5:30 am India time.",
  site_limit: "The studio's free images for today are finished. They refresh at 5:30 am India time.",
  signed_out: 'Your sign-in expired. Sign in again.', bad_reference: "That photo didn't work. Try adding it again.",
  not_set_up: 'Image making opens soon.', model_failed: "The image didn't come through, and it wasn't counted. Try again.",
};
async function make(e) {
  e.preventDefault(); if (busy) return;
  const m = MODES[mode], t = $('pr').value.trim().replace(/\.+$/, ''), miss = m.slots.slice(0, m.need).findIndex((_, i) => !refs[i]);
  if (miss >= 0) return say('mkM', `Add a photo for "${m.slots[miss]}" first.`, true);
  const pics = refs.filter(Boolean);
  if (!t && !(mode === 'restyle' && pics.length > 1)) { say('mkM', 'Write a line about what you want.', true); return $('pr').focus(); }
  busy = true; $('mkB').disabled = true; say('mkM', '');
  $('stage').replaceChildren(el('div', { className: 'busy' }), el('p', { textContent: 'Making your image…' }));
  if (innerWidth <= 900) $('stage').scrollIntoView({ block: 'center', behavior: 'smooth' });
  const f = new FormData(); f.append('prompt', m.build(t || 'Match the style closely', pics.length)); f.append('size', size);
  pics.forEach((r, i) => f.append('ref', r.blob, `ref${i}.jpg`));
  const { data, error } = await sb.functions.invoke('generate', { body: f });
  busy = false; $('mkB').disabled = false;
  if (error) {
    let c; try { c = (await error.context.json()).error; } catch {}
    $('stage').replaceChildren(el('p', { textContent: 'Your image will show up here.' }));
    say('mkM', ERR[c] || "Couldn't reach the studio. Check your internet and try again.", true);
  } else { show(data.url); shots(); }
  usage();
}
function show(url) {
  const img = el('img', { src: url, alt: 'Generated interior' });
  const save = el('button', { className: 'quiet', type: 'button', textContent: 'Download', onclick: async () => {
    try { const b = await (await fetch(url)).blob(), u = URL.createObjectURL(b);
      el('a', { href: u, download: 'silver-soul-' + Date.now() + (b.type === 'image/png' ? '.png' : '.jpg') }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    } catch { say('mkM', "Download didn't work. Open the image again from Your images.", true); } } });
  const again = el('button', { className: 'quiet', type: 'button', textContent: 'Edit this image', onclick: async () => {
    try { const b = await (await fetch(url)).blob(); mode = 'restyle'; refs = [null, null]; seg($('modes'), MODES, mode, pickMode); await load(0, b); $('pr').value = ''; $('pr').focus(); }
    catch { say('mkM', "Couldn't open that image. Pick it again from Your images.", true); } } });
  $('stage').replaceChildren(img, el('div', { className: 'acts' }, save, again));
}
const pickMode = k => { mode = k; say('mkM', ''); drawMode(); };

async function usage() {
  const { data, error } = await sb.rpc('my_usage').single(); if (error) return;
  const left = Math.max(0, data.daily - data.used);
  $('use').replaceChildren(`${left} of ${data.daily} images left today. `);
  if (data.plan === 'free') $('use').append(el('a', { href: WA + encodeURIComponent(user.email), target: '_blank', rel: 'noopener', textContent: 'Get more with Pro' }));
}
async function shots() {
  const { data } = await sb.from('generations').select('path').eq('status', 'done').not('path', 'is', null).order('created_at', { ascending: false }).limit(20);
  if (!data?.length) return $('shots').replaceChildren(el('p', { className: 'sub', textContent: 'Nothing here yet.' }));
  const { data: s } = await sb.storage.from('renders').createSignedUrls(data.map(d => d.path), 3600);
  $('shots').replaceChildren(...(s || []).filter(x => x.signedUrl).map(x => {
    const b = el('button', { onclick: () => { show(x.signedUrl); $('stage').scrollIntoView({ block: 'center' }); } }, el('img', { src: x.signedUrl, alt: '', loading: 'lazy' }));
    b.setAttribute('aria-label', 'Open image'); return b;
  }));
}
async function tools() {
  const { data, error } = await sb.rpc('my_tools');
  if (error) return $('tools').replaceChildren(el('p', { className: 'sub', textContent: "Couldn't load your tools. Refresh the page." }));
  $('tools').replaceChildren(...data.map(t => {
    let act;
    if (!t.unlocked) act = el('a', { className: 'quiet', href: WA + encodeURIComponent(user.email), target: '_blank', rel: 'noopener', textContent: 'Unlock with Pro' });
    else if (t.file_path) act = el('button', { className: 'quiet', textContent: 'Download', onclick: async () => {
      const { data: d } = await sb.storage.from('downloads').createSignedUrl(t.file_path, 120, { download: true }); if (d) location.href = d.signedUrl; } });
    else act = el('a', { className: 'quiet', href: t.url, target: '_blank', rel: 'noopener', textContent: 'Open' });
    return el('div', { className: 'tool' }, el('div', {}, el('b', { textContent: t.title }), el('p', { textContent: t.blurb })), act);
  }));
}
// ---- sign in ----
function view(u) {
  if (u && user?.id === u.id) return; user = u;
  $('out').hidden = !!u; $('in').hidden = $('me').hidden = !u;
  if (u) { $('mail').textContent = u.email; usage(); shots(); tools(); }
  else { refs = [null, null]; drawMode(); $('shots').replaceChildren(); $('stage').replaceChildren(el('p', { textContent: 'Your image will show up here.' })); }
}
$('flip').onclick = () => { signup = !signup; $('authT').textContent = $('authB').textContent = signup ? 'Create account' : 'Sign in';
  $('flip').textContent = signup ? 'Already have an account? Sign in' : 'New here? Create an account'; $('pw').autocomplete = signup ? 'new-password' : 'current-password'; say('authM', ''); };
$('auth').onsubmit = async e => {
  e.preventDefault(); if (!ready) return say('authM', 'Sign in opens soon.');
  $('authB').disabled = true; say('authM', '');
  const cred = { email: $('em').value.trim(), password: $('pw').value };
  const { data, error } = signup ? await sb.auth.signUp({ ...cred, options: { emailRedirectTo: location.href.split(/[?#]/)[0] } }) : await sb.auth.signInWithPassword(cred);
  $('authB').disabled = false;
  if (error) return say('authM', { invalid_credentials: "That email and password don't match.", user_already_exists: 'You already have an account. Sign in instead.', weak_password: 'Pick a longer password.', email_not_confirmed: 'Open the link in your email first.' }[error.code] || error.message, true);
  if (!data.session) say('authM', 'Check your email and open the link to finish.');
};
$('google').onclick = () => ready && sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split(/[?#]/)[0] } });
$('bye').onclick = () => sb.auth.signOut();
$('mk').onsubmit = make; $('gbox').hidden = !C.google;
seg($('modes'), MODES, mode, pickMode); seg($('sizes'), SIZES, size, k => size = k);
view(null); if (ready) sb.auth.onAuthStateChange((_, s) => setTimeout(() => view(s?.user || null)));
})();
