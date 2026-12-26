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
  edit: { name: 'Change one thing', slots: ['Your photo', 'New material or product'], need: 1, label: 'What should change?', ph: 'e.g. make the wardrobe light oak, or replace the sofa with a grey one' },
  restyle: { name: 'Restyle', slots: ['Your room', 'Style you like'], need: 1, label: 'What should change?', ph: 'e.g. warm wood wardrobe, beige walls, cove light',
    build: (t, n) => 'Redesign the room in image 0. ' + KEEP + (n > 1 ? 'Use the colours, materials and mood of image 1. ' : '') + t + '.' + REAL },
  fresh: { name: 'From text', slots: ['Reference', 'Reference 2'], need: 0, label: 'Describe the image', ph: 'e.g. compact Mumbai bedroom, fluted headboard, bay window seat',
    build: (t, n) => t + '.' + (n ? ' Take the style from the reference image' + (n > 1 ? 's.' : '.') : '') + REAL },
};
const SIZES = { wide: 'Wide', square: 'Square', tall: 'Tall' };
let mode = 'edit', size = 'wide', refs = [null, null], user = null, busy = false, signup = false;

function seg(box, items, cur, pick) {
  box.replaceChildren(...Object.entries(items).map(([k, v]) => {
    const b = el('button', { type: 'button', textContent: v.name || v, onclick: () => { pick(k); [...box.children].forEach(c => c.setAttribute('aria-pressed', c === b)); } });
    b.setAttribute('aria-pressed', k === cur); return b;
  }));
}
function drawMode() {
  $('shape').style.display = mode === 'edit' ? 'none' : ''; $('mkB').style.marginTop = mode === 'edit' ? '18px' : '';
  const m = MODES[mode]; $('prL').textContent = m.label; $('pr').placeholder = m.ph;
  $('slots').replaceChildren(...m.slots.map((name, i) => slot('ref' + i, name, i < m.need ? 'Add or paste a photo' : 'Optional', refs[i], f => load(i, f), () => { refs[i] = null; drawMode(); })));
}
function slot(id, name, hint, r, take, drop) {
    const inp = el('input', { type: 'file', accept: 'image/*', id, onchange: e => take(e.target.files[0]) });
    const lab = el('label', { htmlFor: id }, el('b', { textContent: name }), el('small', { textContent: hint }));
    const box = el('div', { className: 'slot' + (r ? ' full' : '') }, inp, lab);
    if (r) {
      lab.style.backgroundImage = `url(${r.url})`;
      const x = el('button', { type: 'button', className: 'x', onclick: drop }, el('i', { textContent: '×' }));
      x.setAttribute('aria-label', 'Remove ' + name); box.append(x);
    }
    box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); take(e.dataTransfer.files[0]); };
    return box;
}
async function shrink(file, max) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = el('canvas', { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9));
  return { blob, url: URL.createObjectURL(blob), canvas: c };
}
// the model takes references under 512 px, so shrink them here
async function load(i, file) {
  if (!file) return;
  try {
    refs[i] = await shrink(file, 508); refs[i].big = await shrink(file, 1600); say('mkM', ''); drawMode();
  } catch { say('mkM', "Couldn't open that file. Try a JPG or PNG.", true); }
}
const ERR = {
  user_limit: "You've used today's images. They refresh at 5:30 am India time.",
  site_limit: "The studio's free images for today are finished. They refresh at 5:30 am India time.",
  pro_only: 'This tool is part of Pro.', signed_out: 'Your sign-in expired. Sign in again.', bad_reference: "That photo didn't work. Try adding it again.",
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
  const wait = t => { const p = $('stage').querySelector('p'); if (p) p.textContent = t; };
  if (mode === 'edit') { const err = await editOne(t, wait); busy = false; $('mkB').disabled = false;
    if (err) { $('stage').replaceChildren(el('p', { textContent: 'Your image will show up here.' })); say('mkM', err, true); } usage(); return; }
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
// Change one thing: find it, redo only that part, then keep the rest of the original photo
const fail = async error => { let c; try { c = (await error.context.json()).error; } catch {} return ERR[c] || "Couldn't reach the studio. Check your internet and try again."; };
async function editOne(text, wait) {
  const big = refs[0].big.canvas, extra = refs[1];
  wait('Finding what to change…');
  const a = new FormData(); a.append('photo', refs[0].blob, 'photo.jpg'); a.append('text', text);
  const hit = await sb.functions.invoke('find', { body: a }); if (hit.error) return fail(hit.error);
  if (!hit.data.found) return "Couldn't find that in your photo. Name it more plainly, like \"the wall behind the bed\".";
  wait(hit.data.name ? `Changing the ${hit.data.name.toLowerCase()}…` : 'Making the change…');
  const box = hit.data.box, part = StudioBlend.area(box, big.width, big.height), crop = el('canvas', { width: part.w, height: part.h }); crop.getContext('2d').drawImage(big, -part.x, -part.y);
  const [rw, rh] = { wide: [504, 378], square: [504, 504], tall: [378, 504] }[part.size], sm = el('canvas', { width: rw, height: rh }), g = sm.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(crop, 0, 0, rw, rh);
  const f = new FormData(); f.append('size', part.size);
  f.append('prompt', `Edit image 0: ${hit.data.edit.replace(/\.+$/, '')}.${extra ? ' Use the material or product shown in image 1.' : ''} Change only that. Keep everything else in image 0 exactly the same: camera angle, positions, shapes, other objects, light and shadows. Photorealistic.`);
  f.append('ref', await new Promise(r => sm.toBlob(r, 'image/jpeg', .92)), 'ref0.jpg'); if (extra) f.append('ref', extra.blob, 'ref1.jpg');
  const res = await sb.functions.invoke('generate', { body: f }); if (res.error) return fail(res.error);
  let made; try { made = await createImageBitmap(await (await fetch(res.data.url)).blob()); } catch { shots(); return "The image was made but didn't load. Open it from Your images."; }
  const done = StudioBlend.blend(big, made, part, box);
  if (!done) { shots(); return 'That came back almost the same. Describe the new look in more detail.'; }
  const blob = await new Promise(r => done.toBlob(r, 'image/jpeg', .92)), path = `${user.id}/${res.data.id}` + (/\.png\?/.test(res.data.url) ? '.png' : '.jpg');
  show(URL.createObjectURL(blob), refs[0].big.url);
  await sb.storage.from('renders').update(path, blob, { contentType: 'image/jpeg', cacheControl: '0' }); shots();
}
function show(url, before) {
  const img = el('img', { src: url, alt: 'Generated interior' });
  const save = el('button', { className: 'quiet', type: 'button', textContent: 'Download', onclick: async () => {
    try { const b = await (await fetch(url)).blob(), u = URL.createObjectURL(b);
      el('a', { href: u, download: 'silver-soul-' + Date.now() + (b.type === 'image/png' ? '.png' : '.jpg') }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    } catch { say('mkM', "Download didn't work. Open the image again from Your images.", true); } } });
  const again = el('button', { className: 'quiet', type: 'button', textContent: 'Edit this image', onclick: async () => {
    try { const b = await (await fetch(url)).blob(); mode = 'edit'; refs = [null, null]; seg($('modes'), MODES, mode, pickMode); await load(0, b); $('pr').value = ''; $('pr').focus(); }
    catch { say('mkM', "Couldn't open that image. Pick it again from Your images.", true); } } });
  const acts = el('div', { className: 'acts' }, save, again);
  if (before) { const b = el('button', { className: 'quiet', type: 'button', textContent: 'Show original' }); b.onclick = () => { const o = img.src === before; img.src = o ? url : before; b.textContent = o ? 'Show original' : 'Show new'; }; acts.append(b); }
  img.title = 'Open full size'; img.onclick = () => open(img.src, '_blank', 'noopener');
  $('stage').replaceChildren(img, acts);
}
const pickMode = k => { mode = k; say('mkM', ''); drawMode(); };

// ---- photo to SketchUp ----
const SUBS = { mandir: 'Mandir', room: 'Room' };
let sub = 'mandir', pic = null, stop3 = null, lib = null, plan = 'free', busy3 = false, cur3 = null;
const lib3 = () => lib ||= import('./studio3d.js?v=4').catch(e => { lib = null; throw e; });
// the handle choice is applied in the browser, so changing it never uses up a model
const handles = s => s.mandir ? { ...s, mandir: { ...s.mandir, handle: $('hs3').value, handle_color: $('hc3').value } } : s;
$('hs3').onchange = $('hc3').onchange = async () => { $('hc3').disabled = $('hs3').value === 'none'; if (cur3 && !cur3.mandir) return; await view3('v3', handles(cur3 || (await lib3()).MANDIR)); if (cur3) save3(handles(cur3)); };
async function view3(id, scene) { try { const m = await lib3(); stop3?.(); stop3 = null; stop3 = m.preview($(id), scene || m.MANDIR); } catch { $(id).replaceChildren(el('p', { className: 'sub', style: 'padding:24px', textContent: "3D view isn't available in this browser." })); } }
async function load3(f) { if (!f) return; try { pic = await shrink(f, 1024); say('mk3M', ''); draw3(); } catch { say('mk3M', "Couldn't open that file. Try a JPG or PNG.", true); } }
function draw3() {
  $('slot3').replaceChildren(slot('ph3', sub === 'mandir' ? 'Mandir photo' : 'Room photo', 'Add or paste a photo, front view works best', pic, load3, () => { pic = null; draw3(); }));
  const m = sub === 'mandir'; $('hd3').hidden = !m; $('w3L').textContent = m ? 'Mandir width (mm)' : 'Back wall width (mm)'; $('h3L').textContent = m ? 'Mandir height (mm)' : 'Ceiling height (mm)';
  Object.assign($('w3'), m ? { min: 400, max: 4000, placeholder: '1200' } : { min: 1000, max: 12000, placeholder: '3600' }); Object.assign($('h3'), m ? { min: 500, max: 3600, placeholder: '2400' } : { min: 2000, max: 5000, placeholder: '2700' });
}
$('mk3').onsubmit = async e => {
  e.preventDefault(); if (busy3) return; if (!pic) return say('mk3M', 'Add a photo first.', true);
  busy3 = true; $('mk3B').disabled = true; say('mk3M', 'Reading the photo. This can take a minute or two.'); $('acts3').replaceChildren();
  const f = new FormData(); f.append('kind', 'model'); f.append('subject', sub); f.append('photo', pic.blob, 'photo.jpg'); f.append('width', $('w3').value); f.append('height', $('h3').value); f.append('notes', $('n3').value);
  const { data, error } = await sb.functions.invoke('generate', { body: f }); busy3 = false; $('mk3B').disabled = false;
  if (error) { let c; try { c = (await error.context.json()).error; } catch {} say('mk3M', c === 'model_failed' ? "Couldn't read that photo, and it wasn't counted. Try a clearer front view." : c === 'user_limit' ? "You've used today's models. They refresh at 5:30 am India time." : ERR[c] || "Couldn't reach the studio. Check your internet and try again.", true); }
  else { say('mk3M', 'Done. Check the sizes in SketchUp before you use them on site.'); cur3 = data; await view3('v3', handles(data)); save3(handles(data)); if (innerWidth <= 900) $('v3').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  usage();
};
const WH = { bells: ['Bells', 'hanging bell'], om: ['Om', 'om symbol'], ganesh: ['Ganesh idol', 'ganesha idol'], diya: ['Diya', 'diya'], trishul: ['Trishul', 'trishul'], lotus: ['Lotus', 'lotus flower'] };
function save3(scene) {
  $('acts3').replaceChildren(el('button', { className: 'quiet', type: 'button', textContent: 'Download for SketchUp', onclick: async () => {
    const m = await lib3(), u = URL.createObjectURL(new Blob([m.toDae(scene)], { type: 'model/vnd.collada+xml' }));
    el('a', { href: u, download: `silver-soul-${scene.mandir ? 'mandir' : 'room'}.dae` }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } }),
    el('p', { className: 'sub', style: 'flex-basis:100%;margin:0', textContent: 'In SketchUp: File, Import, pick this .dae file, then save it as .skp. To edit, double-click the model to open it, then click the part you want, such as Shutter 1.' }));
  if (!scene.mandir) return;
  const seen = scene.mandir.details || [], keys = [...new Set([...seen, 'bells', 'om', 'ganesh', 'diya'])];
  $('acts3').append(el('p', { style: 'flex-basis:100%;margin:10px 0 0;font-weight:600', textContent: 'Add details from 3D Warehouse' }),
    ...keys.map(k => el('a', { className: 'quiet', href: 'https://3dwarehouse.sketchup.com/search/models?q=' + encodeURIComponent(WH[k][1]), target: '_blank', rel: 'noopener', textContent: WH[k][0] })),
    el('p', { className: 'sub', style: 'flex-basis:100%;margin:0', textContent: (seen.length ? 'Seen in your photo: ' + seen.map(k => WH[k][0]).join(', ') + '. ' : '') + 'Each button opens a search. Pick a small file, then scale it to fit in SketchUp.' }));
}
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (!f || !user) return; e.preventDefault();
  if (!$('p-skp').hidden) { if (plan === 'pro') load3(f); } else if (!$('p-img').hidden) load(refs[0] ? 1 : 0, f); });
const TABS = ['img', 'skp', 'tools'];
function tab(k) { TABS.forEach(t => { $('t-' + t).setAttribute('aria-selected', t === k); $('p-' + t).hidden = t !== k; }); if (k === 'skp' && !$('v3').firstChild) view3('v3'); }
TABS.forEach((t, i) => { $('t-' + t).onclick = () => tab(t); $('t-' + t).onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: 2 }[e.key]; if (d) { const n = TABS[(i + d) % 3]; tab(n); $('t-' + n).focus(); } }; });

// ---- the drawing on the sign-in page: one set of shapes, drawn as lines and in colour ----
(() => {
  const R = (x, y, w, h, v, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" style="fill:var(--${v},none)"/>`, L = (a, b, c, d) => `<path d="M${a} ${b}L${c} ${d}"/>`, P = (d, v) => `<path d="${d}" style="fill:var(--${v},none)"/>`;
  let g = R(0, 0, 720, 345, 'wall') + R(0, 345, 720, 75, 'floor') + R(0, 0, 720, 22, 'pale') + R(0, 22, 720, 5, 'glow');
  g += R(28, 27, 200, 62, 'pale') + R(28, 89, 200, 262, 'wood') + L(94.7, 27, 94.7, 340) + L(161.3, 27, 161.3, 340) + L(28, 340, 228, 340) + [88, 155, 168].map(x => R(x, 195, 3, 42, 'gold2')).join('');
  g += R(228, 120, 262, 132, 'wood') + Array.from({ length: 25 }, (_, i) => L(238 + i * 10, 120, 238 + i * 10, 252)).join('') + R(228, 114, 262, 6, 'glow');
  g += R(268, 212, 190, 96, 'sage', 10) + R(282, 250, 74, 34, 'cloth', 9) + R(370, 250, 74, 34, 'cloth', 9) + R(260, 280, 206, 44, 'cloth', 8) + R(260, 300, 206, 30, 'sage', 4) + R(264, 330, 198, 18, 'wood');
  g += R(236, 300, 22, 48, 'wood') + R(468, 300, 22, 48, 'wood') + L(247, 27, 247, 226) + P('M235 246L259 246L253 226L241 226Z', 'glow') + L(479, 27, 479, 226) + P('M467 246L491 246L485 226L473 226Z', 'glow');
  g += R(520, 62, 172, 208, 'glass') + R(520, 62, 172, 208, 'none') + L(606, 62, 606, 270) + P('M506 46H548Q540 160 546 345H506Z', 'cloth') + P('M706 46H664Q672 160 666 345H706Z', 'cloth') + L(498, 46, 714, 46) + L(520, 46, 522, 345) + L(692, 46, 690, 345) + R(546, 292, 120, 56, 'pale', 3) + R(550, 280, 112, 14, 'sage', 5);
  g += P('M190 378H540L560 398H170Z', 'cloth');
  const box = $('rm'); box.innerHTML = `<g id="room" style="stroke:var(--ln);stroke-width:1.3;fill:none">${g}</g>`;
  $('cmp').querySelector('input').oninput = e => $('cmp').style.setProperty('--p', e.target.value + '%');
})();
new IntersectionObserver((es, o) => { if (es[0].isIntersecting && !user) { o.disconnect(); view3('demo'); } }, { rootMargin: '300px' }).observe($('demo'));

async function usage() {
  const { data, error } = await sb.rpc('my_usage').single(); if (error) return;
  plan = data.plan; const pro = plan === 'pro'; $('mk3').hidden = !pro; $('lock').hidden = pro; $('lockA').href = WA + encodeURIComponent(user.email);
  $('use3').textContent = pro ? `${Math.max(0, data.daily_3d - data.used_3d)} of ${data.daily_3d} models left today.` : '';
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
  $('out').hidden = $('nav').hidden = !!u; $('in').hidden = $('me').hidden = !u; stop3?.(); stop3 = null;
  if (u) { $('mail').textContent = u.email; tab('img'); usage(); shots(); tools(); }
  else { pic = cur3 = null; draw3(); $('v3').replaceChildren(); $('acts3').replaceChildren(); $('mk3').hidden = $('lock').hidden = true; refs = [null, null]; drawMode(); $('shots').replaceChildren(); $('stage').replaceChildren(el('p', { textContent: 'Your image will show up here.' })); }
}
$('flip').onclick = () => { signup = !signup; $('authT').textContent = $('authB').textContent = signup ? 'Create account' : 'Sign in';
  $('flip').textContent = signup ? 'Already have an account? Sign in' : 'New here? Create a free account'; $('pw').autocomplete = signup ? 'new-password' : 'current-password'; $('forgot').hidden = signup; say('authM', ''); };
$('auth').onsubmit = async e => {
  e.preventDefault(); if (!ready) return say('authM', 'Sign in opens soon.');
  $('authB').disabled = true; say('authM', '');
  const cred = { email: $('em').value.trim(), password: $('pw').value };
  const { data, error } = signup ? await sb.auth.signUp({ ...cred, options: { emailRedirectTo: location.href.split(/[?#]/)[0] } }) : await sb.auth.signInWithPassword(cred);
  $('authB').disabled = false;
  if (error) return say('authM', { invalid_credentials: "That email and password don't match.", user_already_exists: 'You already have an account. Sign in instead.', weak_password: 'Pick a longer password.', email_not_confirmed: 'Open the link in your email first.' }[error.code] || error.message, true);
  if (data.user && !data.user.identities?.length) { $('flip').click(); return say('authM', 'You already have an account. Sign in, or use Forgot password.', true); } // Supabase hides repeat sign-ups this way
  if (!data.session) say('authM', 'Check your email and open the link to finish.');
};
$('forgot').onclick = async () => {
  if (!ready) return; if (!$('em').reportValidity()) return;
  $('forgot').disabled = true;
  const { error } = await sb.auth.resetPasswordForEmail($('em').value.trim(), { redirectTo: location.href.split(/[?#]/)[0] });
  $('forgot').disabled = false;
  if (error) return say('authM', error.status === 429 ? 'Too many emails sent. Try again in a while.' : error.message, true);
  say('authM', 'If that email has an account, a reset link is on its way. Check Spam too.');
};
$('npF').onsubmit = async e => {
  e.preventDefault(); $('npB').disabled = true;
  const { error } = await sb.auth.updateUser({ password: $('npP').value }); $('npB').disabled = false;
  if (error) return say('npM', { same_password: 'Pick a password you have not used here before.', weak_password: 'Pick a longer password.' }[error.code] || error.message, true);
  $('npF').reset(); say('npM', ''); $('np').close();
};
$('gplain').onclick = () => ready && sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split(/[?#]/)[0] } });
// Google's own button, so its screen names this site and not Supabase. If it can't load, the plain button above stays.
if (ready && C.google) (async () => {
  const nonce = crypto.randomUUID(), hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)))].map(b => b.toString(16).padStart(2, '0')).join('');
  document.head.append(el('script', { src: 'https://accounts.google.com/gsi/client', async: true, onload: () => {
    google.accounts.id.initialize({ client_id: C.google, nonce: hash, callback: async r => {
      const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token: r.credential, nonce });
      if (error) say('authM', "Google sign-in didn't work. Try again, or use your email.", true); } });
    $('gbtn').replaceChildren(); google.accounts.id.renderButton($('gbtn'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(400, $('login').clientWidth - 60) });
  } }));
})();
$('bye').onclick = () => sb.auth.signOut();
$('mk').onsubmit = make; $('gbox').hidden = !C.google;
seg($('subs'), SUBS, sub, k => { sub = k; draw3(); }); seg($('modes'), MODES, mode, pickMode); seg($('sizes'), SIZES, size, k => size = k);
if (/[?&]join/.test(location.search)) $('flip').click();
view(null); if (ready) sb.auth.onAuthStateChange((ev, s) => setTimeout(() => { view(s?.user || null); if (ev === 'PASSWORD_RECOVERY') $('np').showModal(); }));
})();
