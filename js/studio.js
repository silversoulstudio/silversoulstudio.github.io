(() => {
const $ = id => document.getElementById(id), C = window.STUDIO, ready = !!(C.url && C.key);
const WA = 'https://wa.me/917040982521?text=' + encodeURIComponent('Hi, I want to buy credits for Silver Soul Studio. My account email is ');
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
  user_limit: "That's a lot of tries for one day. Try again after 5:30 am India time, or message us on WhatsApp.",
  site_limit: "The studio's AI is finished for today. It's back at 5:30 am India time. No credits were used.",
  no_tokens: "You don't have enough credits for this. Buy more to carry on.", model_limit: "You've made today's models. You can make more after 5:30 am India time, and buyers can make 20 a day.", signed_out: 'Your sign-in expired. Sign in again.', bad_reference: "That photo didn't work. Try adding it again.",
  not_set_up: 'Image making opens soon.', model_failed: "The image didn't come through, so no credits were used. Try again.",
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
let asked = new URLSearchParams(location.search).get('style'); // studio.html?style=haveli opens that style, ?style=photo the empty mandir tab
const askedStyle = async () => { const m = await lib3(), k = asked; return Object.hasOwn(m.STYLES, k) ? { name: m.STYLES[k].name, scene: m.styleOf(k) } : null; };
let sub = 'mandir', pic = null, stop3 = null, lib = null, busy3 = false, cur3 = null;
let acct = {}, gen = null, open3 = false, now3 = null; // the account, the saved model on show, whether its download is paid, and the scene on show
let lib3d = null; const lib3 = () => lib ||= import('./studio3d.js?v=16').then(m => lib3d = m).catch(e => { lib = null; throw e; });
// styles, mehrab, handles and details are applied in the browser, so changing them never uses up a model
const PARTS = { bells: 'Bells', om: 'Om', trishul: 'Trishul', ganesh: 'Ganesh', lotus: 'Lotus', diya: 'Diya', lattice: 'Top lattice', fan: 'Jali fan', shelves: 'Side shelves', pendant: 'Hanging light' };
const LOOKS = { combo: 'Wallpaper arch and louvers', arch: 'Wallpaper in an arch', paper: 'Wallpaper all over', louvers: 'Louvers', glow_om: 'Glowing Om and lotus', glow_mandala: 'Glowing mandala', glow_stems: 'Glowing lotus stems', plain: 'Plain' };
const DOORS = { none: 'None', glass: 'Clear glass', fluted: 'Fluted glass', arch: 'Arch cut-out' }, COLOURS = { pearl: 'Pearl white', cream: 'Cream', beige: 'Beige', walnut: 'Walnut' };
let door = '', hue = ''; // tall doors and body colour; empty follows the design
const ARCHES = { scalloped: 'Scalloped', multifoil: 'Mughal', round: 'Round', pointed: 'Pointed', ogee: 'Ogee', trefoil: 'Trefoil', angular: 'Angular', none: 'None' };
const PANELS = ['mehrab', 'jali', 'side'], kindOf = k => k === 'side' ? 'jali' : k, SIDES = ['sl3', 'sr3']; // one cut panel each; every other design may be several loose pieces
let look = '', paper = null; // the back wall; choosing a back jali replaces it
const looked = () => jali ? '' : look, papered = () => ['combo', 'arch', 'paper'].includes(looked()), glowing = () => !jali && /^glow/.test(look || lib3d.STYLES[style]?.m.look), bare = () => !arch && ['combo', 'arch'].includes(looked()); // the back arch stands alone unless a mehrab is picked
let want = {}, style = '', arch = '', jali = '', designs = {}; // want: what the person switched; anything else follows the style or photo
const details = s => Object.keys(PARTS).filter(k => want[k] ?? ((s.mandir.details || []).includes(k) && !((jali === 'mine' || papered() || glowing()) && ['om', 'trishul', 'ganesh'].includes(k)))); // nothing in front of your own jali or wallpaper unless asked
// the photo reader takes louvers for a top lattice, so a photo gets one only when the note asks; the button still adds it
const askedLattice = t => /lattice/i.test(t) && !/\b(no|not|without|remove|don'?t)\b[^.,]*lattice/i.test(t);
const styled = s => {
  if (!s.mandir) return s;
  const has = k => style ? s.mandir[k] : undefined, pickd = { cabinet: has('cabinet'), doors: door || has('doors'), door_open: $('op3').value ? $('op3').value === 'open' : has('door_open'), fluted: $('fr3').value ? $('fr3').value === 'fluted' : has('fluted'), look: jali ? '' : look || has('look') || '', handle: $('hs3').value || has('handle') || 'knob' };
  s = { ...s, mandir: { ...s.mandir, ...pickd, ...lib3d.COLOURS[hue] } }; if ($('cb3').value) s.mandir = lib3d.setCabinet(s.mandir, $('cb3').value);
  s = { ...s, mandir: lib3d.setSize(s.mandir, +$('b3').value, +$('d3').value) };
  if ($('dp3').value) s = { ...s, mandir: { ...s.mandir, same_depth: true } };
  for (const [id, kind] of [['sh3', 'shutters'], ['dr3', 'drawer']]) if ($(id).value !== '') s = { ...s, mandir: lib3d.setCount(s.mandir, kind, +$(id).value) };
  if ($('tr3').value) s = { ...s, mandir: lib3d.setTray(s.mandir, $('tr3').value === 'yes') };
  const [L, R] = SIDES.map(i => $(i).value === 'mine' && !designs.side ? '' : $(i).value);
  if (L || R) { const off = s.mandir.sides ? '' : 'open'; s = { ...s, mandir: { ...s.mandir, sides: true, side_left: L || off, side_right: R || off } }; }
  const own = {}; for (const k in designs) if (k !== 'mehrab') own[k] = k === 'jali' ? { ...designs[k].shape, fit: designs[k].fit } : designs[k].shape;
  return { ...s, mandir: { ...s.mandir, ...(arch && arch !== 'mine' ? { arch } : bare() ? { arch: 'none' } : {}), ...(jali ? { back_jali: jali } : {}), mehrab: arch === 'mine' ? { ...designs.mehrab.shape, d: designs.mehrab.thick, side: designs.mehrab.one ? '' : designs.mehrab.side } : undefined, own, led: $('led3').value, paper: papered() ? paper : undefined, details: details(s), handle_color: $('hc3').value } };
};
const size3 = (id, lo, hi) => { const v = +$(id).value; return v ? Math.min(hi, Math.max(lo, v)) : 0; };
async function picked() { const m = await lib3(); return style ? m.styleOf(style, size3('w3', 400, 4000), size3('h3', 500, 3600)) : cur3?.mandir ? cur3 : m.MANDIR; }
const tile = (on, name, svg, onclick) => { const b = el('button', { type: 'button', onclick, ariaPressed: String(on) }); b.innerHTML = svg; b.append(name); return b; };
async function options() {
  const m = await lib3(), s = await picked(), on = details(s), now = arch || (bare() ? 'none' : s.mandir.arch);
  $('st3').replaceChildren(...(cur3?.mandir ? [tile(!style, 'Your photo', m.front(cur3), () => pick(''))] : []), ...Object.entries(m.STYLES).map(([k, v]) => tile(style === k, v.name, m.front(m.styleOf(k)), () => pick(k))));
  const pic = k => { const p = k === 'none' ? [[0, 0], [0, 1], [1, 1], [1, 0]] : m.archOf(k); return `<svg viewBox="0 0 100 72" aria-hidden="true"><path d="M6 72V4H94V72H82${[...p].reverse().map(([x, z]) => `L${(18 + x * 64).toFixed(1)} ${(66 - z * 50).toFixed(1)}`).join('')}V72Z"/></svg>`; };
  const thumb = q => { const k = Math.min(100, 72 / q.h), x = (100 - k) / 2, P = l => 'M' + l.map(([a, b]) => `${(x + a * k).toFixed(1)} ${(72 - b * k).toFixed(1)}`).join('L') + 'Z'; return `<svg viewBox="0 0 100 72" aria-hidden="true"><path fill-rule="evenodd" d="${[q.poly, ...q.holes].map(P).join('')}"/></svg>`; }, mine = designs.mehrab && thumb(designs.mehrab.shape);
  $('ar3').replaceChildren(...(mine ? [tile(now === 'mine', 'Yours', mine, () => { arch = 'mine'; restyle(); })] : []), ...Object.entries(ARCHES).map(([k, t]) => tile(now === k, t, pic(k), () => { arch = k; restyle(); })));
  const box = x => `<svg viewBox="0 0 100 72" aria-hidden="true"><rect x="20" y="6" width="60" height="60" fill="none" stroke="#8d6b4a" stroke-width="2"/>${x}</svg>`;
  const lines = (x, y, w, h) => Array.from({ length: Math.round(w / 6) }, (_, i) => `<path d="M${x + 3 + i * 6} ${y}v${h}" stroke="#8d6b4a" stroke-width="2"/>`).join(''), arc = (y, h) => `<path d="M32 ${y + h}V${y + 14}a18 14 0 0 1 36 0V${y + h}Z" fill="#d9a08c"/>`;
  const icons = { combo: lines(32, 10, 36, 13) + arc(28, 36), arch: arc(12, 52), paper: '<rect x="22" y="8" width="56" height="56" fill="#d9a08c"/>', louvers: lines(20, 8, 60, 56), plain: '' };
  for (const k in LOOKS) if (/^glow/.test(k)) icons[k] = `<path transform="translate(20 66) scale(.1 -.1)" fill="#b98a45" d="${m.engrave(k, null, [30, 30, 570, 570], () => 1 / 0).H.map(p => 'M' + p.map(q => q.map(v => v.toFixed(0)).join(' ')).join('L') + 'Z').join('')}"/>`;
  $('bk3').replaceChildren(tile(!looked(), 'As in the design', box('<path d="M38 36l8 8l16 -16" fill="none" stroke="#8d6b4a" stroke-width="3"/>'), () => { look = ''; restyle(); }), ...Object.entries(LOOKS).map(([k, t]) => tile(looked() === k, t, box(icons[k]), () => { look = k; jali = ''; restyle(); }))); drawPaper();
  $('jl3').replaceChildren(designs.jali ? tile(jali === 'mine', 'Yours', thumb(designs.jali.shape), () => { jali = 'mine'; restyle(); }) : tile(false, 'Add yours', box('<path d="M50 24v24M38 36h24" stroke="#8d6b4a" stroke-width="3"/>'), () => askOwn('jali')),
    tile(!jali, 'As in the design', box('<path d="M38 36l8 8l16 -16" fill="none" stroke="#8d6b4a" stroke-width="3"/>'), () => { jali = ''; restyle(); }), tile(jali === 'none', 'None', box(''), () => { jali = 'none'; restyle(); }));
  const tick = box('<path d="M38 36l8 8l16 -16" fill="none" stroke="#8d6b4a" stroke-width="3"/>'), leaves = x => box(`<path d="M50 6v60" stroke="#8d6b4a" stroke-width="2"/>${x}`), pane = '<path d="M25 11h20v50h-20ZM55 11h20v50h-20Z" fill="#d9ebee"/>', dIcon = { none: box(''), glass: leaves(pane), fluted: leaves(pane + lines(24, 11, 22, 50) + lines(54, 11, 22, 50)), arch: leaves('<path d="M27 60V34Q30 18 46 14V60ZM73 60V34Q70 18 54 14V60Z" fill="#d9ebee" stroke="#8d6b4a"/>') };
  $('do3').replaceChildren(tile(!door, 'As in the design', tick, () => { door = ''; restyle(); }), ...Object.entries(DOORS).map(([k, t]) => tile(door === k, t, dIcon[k], () => { door = k; restyle(); })));
  $('cl3').replaceChildren(tile(!hue, 'As in the design', tick, () => { hue = ''; restyle(); }), ...Object.entries(COLOURS).map(([k, t]) => { const c = m.COLOURS[k]; return tile(hue === k, t, box(`<path d="M21 7h58v58h-58Z" fill="${c.body}"/><path d="M54 14h18v44h-18Z" fill="${c.back}"/><path d="M46 26v20" stroke="${c.accent}" stroke-width="3"/>`), () => { hue = k; restyle(); }); }));
  $('dt3').replaceChildren(...Object.entries(PARTS).map(([k, t]) => el('button', { type: 'button', textContent: t, ariaPressed: String(on.includes(k)), onclick: () => { want[k] = !on.includes(k); restyle(); } })));
}
// wallpaper: your picture, the one in the mandir photo, or the lotus drawn here
async function setPaper(c, own) { const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); paper = { canvas: c, w: c.width, h: c.height, bytes: new Uint8Array(await blob.arrayBuffer()), url: c.toDataURL('image/jpeg', .6), own }; }
function lotus() {
  const c = el('canvas', { width: 900, height: 1300 }), g = c.getContext('2d'), bg = g.createLinearGradient(0, 0, 0, 1300); bg.addColorStop(0, '#f3e6d2'); bg.addColorStop(1, '#e8d3b4'); g.fillStyle = bg; g.fillRect(0, 0, 900, 1300);
  const stem = (x, y, b) => { g.strokeStyle = '#5b6b4c'; g.lineWidth = 9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b, (y + 1300) / 2, x + b / 3, 1300); g.stroke(); };
  const leaf = (x, y, s, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#4f8577'; g.beginPath(); g.ellipse(0, 0, 230 * s, 120 * s, 0, .25, 6.05); g.lineTo(0, 0); g.fill(); g.strokeStyle = '#7fae9c'; g.lineWidth = 4; for (let i = 1; i < 9; i++) { const t = .25 + i * .65; g.beginPath(); g.moveTo(0, 0); g.lineTo(205 * s * Math.cos(t), 105 * s * Math.sin(t)); g.stroke(); } g.restore(); };
  const petal = (x, y, a, l, w, f) => { g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(0, 0, 0, -l); q.addColorStop(0, '#f3b9a4'); q.addColorStop(1, f); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-w, -l * .35, -w * .8, -l * .75, 0, -l); g.bezierCurveTo(w * .8, -l * .75, w, -l * .35, 0, 0); g.fill(); g.restore(); };
  const flower = (x, y, s) => { for (const [a, l, f] of [[1.35, 170, '#c9433f'], [.95, 190, '#d4544c'], [.55, 205, '#dd675b'], [.2, 215, '#e67a6a']]) for (const v of [-a, a]) petal(x, y, v, l * s, 58 * s, f); petal(x, y, 0, 200 * s, 60 * s, '#ec8b79'); };
  stem(450, 330, 30); stem(210, 560, 50); stem(680, 640, -40); leaf(690, 1010, 1, -.15); leaf(190, 1120, 1, .12); leaf(470, 1230, .8, 0); flower(450, 340, 1.05); flower(210, 570, .9); flower(690, 660, .85); petal(330, 860, .1, 130, 40, '#cf4a45'); return c;
}
function drawPaper() {
  const box = $('wp3'); box.hidden = !papered(); if (box.hidden) return box.replaceChildren();
  const take = async f => { if (!f) return; try { await setPaper((await shrink(f, 1400)).canvas, true); restyle(); } catch { box.append(el('p', { className: 'msg bad', textContent: "Couldn't open that file. Try a JPG or PNG." })); } };
  box.replaceChildren(slot('ph5', 'Add your wallpaper', 'A lotus design is used until you add one', paper?.own ? paper : null, take, () => { paper = null; restyle(); }),
    ...(pic?.big ? [el('div', { className: 'row3' }, el('button', { type: 'button', className: 'quiet', textContent: 'Take it from the mandir photo', onclick: () => fromPhoto('paper') }))] : []));
}
function pick(k) { if (!cur3) { gen = null; open3 = false; } style = k; want = {}; if (arch !== 'mine') arch = ''; if (jali !== 'mine') jali = ''; door = hue = $('cb3').value = $('fr3').value = $('op3').value = ''; if (lib3d.STYLES[k]?.m.look) look = ''; restyle(); }
function sizes(s, m) { // say what was built, from the real parts
  const p = m.mandir(s.mandir).flatMap(o => o.parts), t = [['Shutter', 'shutter'], ['Drawer', 'drawer'], ['Tray', 'tray']].map(([k, n]) => { const f = p.filter(q => new RegExp('^' + k + ' \\d+$').test(q.name)); return f.length ? `${f.length} ${n}${f.length > 1 ? 's' : ''}, ${Math.round(f[0].w)} mm wide` : ''; }).filter(Boolean);
  $('sz3').textContent = (t.length ? `At ${s.mandir.width} mm: ${t.join('; ')}.` : '') + ` Base ${s.mandir.base} mm high, ${s.mandir.depth} mm deep.` + ($('tr3').value === 'yes' && !p.some(q => /^Tray/.test(q.name)) ? ' No room for a tray in this one.' : '');
}
async function restyle() {
  if (sub !== 'mandir') return; const f = document.activeElement?.closest?.('.tiles,.chips'), i = f ? [...f.children].indexOf(document.activeElement) : -1;
  const m = await lib3(), q = m.STYLES[style]; $('w3').placeholder = q?.width || 1200; $('h3').placeholder = q?.height || 2400;
  if (papered() && !paper) await setPaper(lotus());
  const s = styled(await picked()); await options(); $('op3').disabled = !s.mandir.doors || s.mandir.doors === 'none'; $('sl3').disabled = $('sr3').disabled = $('dp3').disabled = s.mandir.cabinet === 'capsule'; if (i >= 0) f.children[i]?.focus({ preventScroll: true });
  sizes(s, m); await view3('v3', s); if (cur3 || style) save3(s);
}
$('sh3').onchange = $('dr3').onchange = $('tr3').onchange = $('hs3').onchange = $('b3').onchange = $('d3').onchange = $('dp3').onchange = $('hc3').onchange = $('led3').onchange = $('cb3').onchange = $('fr3').onchange = $('op3').onchange = () => { $('hc3').disabled = $('hs3').value === 'none'; restyle(); };
$('w3').onchange = $('h3').onchange = () => { if (style) restyle(); };

function askOwn(k) { $('ow3').value = k; drawOwn(); $('ow3').scrollIntoView({ block: 'center', behavior: 'smooth' }); $('ph4')?.focus({ preventScroll: true }); }
SIDES.forEach(i => $(i).onchange = () => { if ($(i).value === 'mine' && !designs.side) askOwn('side'); restyle(); });

// your own design for one part: trace it, tap to correct, use it
let cutter = null; const cut3 = () => cutter ||= import('./mehrab.js?v=6').catch(e => { cutter = null; throw e; });
$('ow3').onchange = () => drawOwn();
const NOSHAPE = "Couldn't find a shape in that picture. Crop it to just the design, or take a screenshot of it, and try again.";
async function loadOwn(f) {
  if (!f) return; const k = $('ow3').value, bad = t => drawOwn(t);
  try {
    const m = await cut3(); let D;
    if (/\.dwg$/i.test(f.name)) return bad('In AutoCAD, use Save As and choose DXF, then add that file.');
    if (/\.dxf$/i.test(f.name)) {
      if (!PANELS.includes(k)) return bad('DXF works for the mehrab and jalis only. For this part, add a picture.');
      if (f.size > 2e7) return bad('That DXF is too big. Save just that design on its own.');
      const x = m.readDxf(await f.text());
      if (x.error) return bad(x.error === 'binary' ? 'Save it as a normal (ASCII) DXF and try again.' : x.error === 'blocks' ? 'The design is inside a block or hatch. Explode it in AutoCAD, then save the DXF again.' : "Couldn't find a design in that DXF.");
      if (x.exact) D = { x: x.exact, width: Math.round(x.width) };
      else { // open or overlapping lines: draw them, then trace like a picture
        const W = 1000, H = Math.min(2000, Math.max(50, Math.round(W * x.paper.h))), c = el('canvas', { width: W + 20, height: H + 20 }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W + 20, H + 20); g.lineWidth = 2.5;
        for (const p of x.paper.paths) { g.beginPath(); p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](10 + a * W, 10 + (x.paper.h - b) * W)); g.stroke(); }
        D = { d: m.readDesign(g.getImageData(0, 0, W + 20, H + 20), kindOf(k)), width: Math.round(x.width), traced: true };
        if (k === 'mehrab' && D.d && !D.d.lines) { D.d.lines = true; m.guess(D.d); }
      }
    } else {
      const bmp = await createImageBitmap(f), q = Math.min(6, 1600 / Math.max(bmp.width, bmp.height)), c = el('canvas', { width: Math.max(1, Math.round(bmp.width * q)), height: Math.max(1, Math.round(bmp.height * q)) }), g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); D = { d: m.readDesign(g.getImageData(0, 0, c.width, c.height), kindOf(k)), pic: c };
    }
    if (!D.x && !D.d) return bad(NOSHAPE);
    designs[k] = { ...designs[k], thick: designs[k]?.thick || 18, width: 0, ...D }; if (!recut(k, m)) { delete designs[k]; if (k === 'mehrab' && arch === 'mine') arch = ''; if (k === 'jali' && jali === 'mine') jali = ''; if (k === 'side') SIDES.forEach(i => { if ($(i).value === 'mine') $(i).value = ''; }); return bad(NOSHAPE); }
    if (k === 'mehrab') arch = 'mine'; else if (k === 'jali') jali = 'mine'; else if (k === 'side') { if (!SIDES.some(i => $(i).value === 'mine')) SIDES.forEach(i => $(i).value = 'mine'); } else want[k] = true;
    drawOwn(); restyle();
  } catch { bad("Couldn't open that file. Try a JPG, PNG or DXF."); }
}
// take one part out of the mandir photo: mark its corners, straighten it, then trace it
async function fromPhoto(k) {
  const m = await cut3(), big = pic.big, W = big.width, H = big.height, name = k === 'paper' ? 'wallpaper' : $('ow3').selectedOptions[0].textContent.toLowerCase();
  const c = el('canvas', { style: 'display:block;margin:0 auto;max-width:100%;max-height:62vh;touch-action:none;cursor:crosshair' }), g = c.getContext('2d'), title = el('h2', { id: 'cutT' }), tip = el('p', { className: 'sub' }), msg = el('p', { className: 'msg bad' });
  const b = (t, f, cls = 'quiet') => el('button', { type: 'button', className: cls, textContent: t, onclick: f }), acts = el('div', { className: 'row3' });
  const box = el('dialog', { className: 'card', style: 'margin:auto;width:min(1100px,calc(100% - 24px));color:var(--ink)' }, title, tip, c, msg, acts); box.setAttribute('aria-labelledby', 'cutT'); box.onclose = () => box.remove(); document.body.append(box);
  let src = big, pts = [[.3, .25], [.7, .25], [.7, .7], [.3, .7]].map(([x, y]) => [x * W, y * H]), held = -1, flat = null;
  const px = () => c.width / (c.getBoundingClientRect().width || c.width);
  const path = l => { g.beginPath(); l.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); };
  const draw = () => {
    const u = px(); g.drawImage(src, 0, 0); g.lineWidth = 2.5 * u; g.strokeStyle = '#e0312f';
    path([...pts, pts[0]]); g.stroke();
    pts.forEach(p => { g.beginPath(); g.arc(p[0], p[1], 7 * u, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3 * u; g.strokeStyle = '#5b1e46'; g.stroke(); });
    if (held >= 0) { const R = 60 * u, [x, y] = pts[held], X = x < c.width / 2 ? c.width - R - 8 * u : R + 8 * u, Y = R + 8 * u, s = R / 3; // a finger hides the spot, so show it bigger
      g.save(); g.beginPath(); g.arc(X, Y, R, 0, 7); g.clip(); g.fillStyle = '#fff'; g.fillRect(X - R, Y - R, 2 * R, 2 * R); g.drawImage(src, x - s, y - s, 2 * s, 2 * s, X - R, Y - R, 2 * R, 2 * R); g.lineWidth = u; g.strokeStyle = '#e0312f'; path([[X - R, Y], [X + R, Y]]); g.stroke(); path([[X, Y - R], [X, Y + R]]); g.stroke(); g.restore(); }
  };
  const at = e => { const q = c.getBoundingClientRect(); return [Math.min(c.width - 1, Math.max(0, (e.clientX - q.left) * c.width / q.width)), Math.min(c.height - 1, Math.max(0, (e.clientY - q.top) * c.height / q.height))]; };
  c.onpointerdown = e => { e.preventDefault(); const p = at(e), near = pts.map((q, i) => [Math.hypot(q[0] - p[0], q[1] - p[1]), i]).sort((x, y) => x[0] - y[0])[0]; msg.textContent = '';
    if (near && near[0] < 24 * px()) held = near[1]; else return; c.setPointerCapture(e.pointerId); draw(); };
  c.onpointermove = e => { if (held < 0) return; pts[held] = at(e); draw(); };
  c.onpointerup = c.onpointercancel = () => { if (held < 0) return; held = -1; draw(); };
  const show = (s, t, d, ...a) => { src = s; c.width = s.width; c.height = s.height; title.textContent = t; tip.textContent = d; acts.replaceChildren(...a, b('Cancel', () => box.close())); draw(); };
  const corners = () => { show(big, `Mark the ${name}`, k === 'mehrab' ? 'Drag the 4 points to the corners of the mehrab panel. If idols or lamps cover it, use a ready mehrab shape instead.' : `Drag the 4 points to the corners of the ${k === 'paper' ? 'wallpaper. For an arch, use the box around it' : 'jali'}.`, ...(k === 'paper' ? [b('Use this wallpaper', () => next(), 'go')] : k === 'mehrab' ? [b('Read it for me', () => next('front'), 'go')] : [b('Pattern all over', () => next('lattice'), 'go'), b('Shapes on a plain panel', () => next('plain'), 'go')])); };
  const next = async kind => {
    const turn = pts.map((p, i) => { const q = pts[(i + 1) % 4], r = pts[(i + 2) % 4]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]); });
    flat = turn.every(t => t > 100) && m.straighten(big.getContext('2d').getImageData(0, 0, W, H), pts); if (!flat) { msg.textContent = 'The points are crossed. Put them at top left, top right, bottom right and bottom left.'; return; }
    const s = el('canvas', { width: flat.width, height: flat.height }); s.getContext('2d').putImageData(new ImageData(flat.data, flat.width, flat.height), 0, 0);
    if (k === 'paper') { await setPaper(s, true); box.close(); return restyle(); }
    msg.textContent = 'Reading it. This takes a few seconds.'; await new Promise(r => setTimeout(r, 60));
    const front = k === 'mehrab'; designs[k] = { thick: designs[k]?.thick || 18, width: 0, d: m.readJali(flat, false, kind), pic: s, flat, kind, photo: true };
    if (!designs[k].d || !recut(k, m)) { delete designs[k]; msg.textContent = `Couldn't read the ${name} there. Put the points right on its corners.`; return; }
    if (front) arch = 'mine'; else if (k === 'jali') jali = 'mine'; else if (!SIDES.some(i => $(i).value === 'mine')) SIDES.forEach(i => $(i).value = 'mine');
    box.close(); drawOwn(); restyle();
  };
  box.showModal(); corners();
}
function recut(k, m) { const D = designs[k], s = D.x ? m.cutDxf(D.x) : m.tracePicture(D.d, !PANELS.includes(k)); if (s) { D.shape = s; if (k === 'mehrab') D.side = m.sideOf(s); } return !!s; }
function drawOwn(err) {
  const k = $('ow3').value, D = designs[k], box = $('own3'), name = $('ow3').selectedOptions[0].textContent;
  if (!D) { const s = slot('ph4', `Add your ${name}`, PANELS.includes(k) ? 'Add or paste a picture, or add a DXF' : 'Add or paste a picture, front view', null, loadOwn); s.querySelector('input').accept = PANELS.includes(k) ? 'image/*,.dxf' : 'image/*'; box.replaceChildren(s, el('div', { className: 'row3' }, pasteB(), ...(pic?.big && PANELS.includes(k) ? [el('button', { type: 'button', className: 'quiet', textContent: 'Take it from the mandir photo', onclick: () => fromPhoto(k) })] : [])), el('p', { className: 'msg' + (err ? ' bad' : ''), textContent: err || '' })); return; }
  const s = D.shape, W = 800, ratio = D.x ? s.h : D.d.H / D.d.W, H = Math.max(40, Math.round(W * ratio)), c = el('canvas', { width: W, height: H }), g = c.getContext('2d'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Your ${name} design. Brown is solid.`);
  const pair = D.side && !D.one, redo = async f => { const m = await cut3(), was = D.d, old = D.x ? new Set(D.x.off) : D.d.solid.slice(), lines = D.d?.lines; f(m); if (!recut(k, m)) { if (D.x) D.x.off = old; else { D.d = was; D.d.solid = old; D.d.lines = lines; } } drawOwn(); restyle(); };
  if (D.pic) { g.globalAlpha = .3; g.drawImage(D.pic, D.d.X0, D.d.Y0, D.d.W, D.d.H, 0, 0, W, H); g.globalAlpha = 1; }
  g.beginPath(); for (const l of D.x ? [s.poly, ...s.holes] : s.view) { l.forEach(([a, b], i) => { const X = D.x ? a * W : (a - 2 / D.d.W) * W, Y = D.x ? H - b * W : (-b - 2 / D.d.W) * W; g[i ? 'lineTo' : 'moveTo'](X, Y); }); g.closePath(); } g.fillStyle = 'rgba(91,30,70,.85)'; g.fill('evenodd');
  c.onclick = e => { const r = c.getBoundingClientRect(), z = Math.min(r.width / W, r.height / H), x = (e.clientX - r.left - (r.width - W * z) / 2) / z / W, y = (e.clientY - r.top - (r.height - H * z) / 2) / z / W; redo(m => { if (D.x) { const i = m.holeAt(D.x, x, s.h - y); if (i >= 0) D.x.off.has(i) ? D.x.off.delete(i) : D.x.off.add(i); } else { const i = m.areaAt(D.d, x * D.d.W, y * D.d.W); if (i >= 0) D.d.solid[i] = !D.d.solid[i]; } }); };
  const b = (t, f) => el('button', { type: 'button', className: 'quiet', textContent: t, onclick: f });
  const note = [D.photo ? 'Similar design from your photo. For exact cutting, upload your DXF.' : D.x ? 'Using the real lines from your DXF.' : D.traced ? 'Traced from your DXF, because its lines overlap or have gaps.' : '', pair ? 'It is drawn for one side, so it is mirrored to both sides.' : s.loose ? `${s.loose} loose ${s.loose === 1 ? 'piece was' : 'pieces were'} left out because nothing holds ${s.loose === 1 ? 'it' : 'them'}.` : ''].filter(Boolean).join(' ');
  box.replaceChildren(c, el('p', { className: 'sub tip', style: 'margin-top:8px', textContent: 'Brown is solid. Tap any area to change it between solid and cut-out. ' + note }),
    el('div', { className: 'row3' }, ...(D.x ? [] : [b('Swap solid and cut-out', () => redo(m => { if (D.flat) D.d = m.readJali(D.flat, D.swap = !D.swap, D.kind) || D.d; else if (kindOf(k) === 'jali' && D.pic) D.d = m.readPicture(D.pic.getContext('2d').getImageData(0, 0, D.pic.width, D.pic.height), true, !D.d.frame) || D.d; else D.d.solid = D.d.solid.map(v => !v); })), ...(D.flat ? [...[['Copy left side to right', true], ['Copy right side to left', false]].map(([t, v]) => b(t, () => redo(m => { const q = m.copyHalf(D.flat, v), d = m.readJali(q, D.swap, D.kind); if (d) { D.flat = q; D.d = d; const c = el('canvas', { width: q.width, height: q.height }); c.getContext('2d').putImageData(new ImageData(q.data, q.width, q.height), 0, 0); D.pic = c; } })))] : [b(D.d.lines ? 'Use only the dark parts' : 'Fill between the lines', () => redo(m => { D.d.lines = !D.d.lines; m.guess(D.d); }))])]), ...(D.side ? [b(D.one ? 'Put it on both sides' : 'Use it as one piece', () => { D.one = !D.one; drawOwn(); restyle(); })] : []), b('Remove', () => { delete designs[k]; if (k === 'mehrab' && arch === 'mine') arch = ''; if (k === 'jali' && jali === 'mine') jali = ''; if (k === 'side') SIDES.forEach(i => { if ($(i).value === 'mine') $(i).value = ''; }); drawOwn(); restyle(); })));
  if (!PANELS.includes(k)) return; const J = k !== 'mehrab', T = k === 'side' ? 18 : 8;
  if (k === 'jali') box.append(el('label', { htmlFor: 'ft4', textContent: 'Fit on the back' }), el('select', { id: 'ft4', style: 'margin-bottom:12px', onchange: e => { D.fit = e.target.value; restyle(); } }, el('option', { value: '', textContent: 'Fill the back, keep the shape', selected: !D.fit }), el('option', { value: 'stretch', textContent: 'Stretch to the edges', selected: D.fit === 'stretch' })));
  const th = el('select', { id: 'th4', onchange: e => { D.thick = +e.target.value; restyle(); } }, ...[12, 18, 25].map(v => el('option', { value: v, textContent: v + ' mm', selected: D.thick === v }))), wd = el('input', { id: 'wd4', type: 'number', inputMode: 'numeric', min: 100, max: 6000, value: D.width || 900, onchange: e => { D.width = Math.min(6000, Math.max(100, +e.target.value || 900)); e.target.value = D.width; hgt(); } });
  const hp = el('p', { className: 'sub tip' }), hgt = () => { hp.textContent = `On its own: ${D.width || 900} × ${Math.round((D.width || 900) * s.h)} mm${J ? `, ${T} mm thick` : ''}. In a mandir it is sized by itself.`; }; hgt();
  box.append(el('div', { className: J ? '' : 'two', style: 'margin-bottom:8px' }, J ? '' : el('div', {}, el('label', { htmlFor: 'th4', textContent: 'Thickness' }), th), el('div', {}, el('label', { htmlFor: 'wd4', textContent: `${J ? 'Jali' : 'Mehrab'} width on its own (mm)` }), wd)), hp,
    b(D.photo ? 'Download draft DXF' : 'Download DXF for CNC', async () => { const m = await cut3(), u = URL.createObjectURL(new Blob([m.toDxf(s, D.width || 900)], { type: 'application/dxf' })); el('a', { href: u, download: `silver-soul-${k === 'side' ? 'side-jali' : k}.dxf` }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }),
    b(`Download only the ${J ? 'jali' : 'mehrab'}`, async () => dae({ panel: { poly: s.poly, holes: s.holes, d: J ? T : D.thick, width: D.width || 900, color: J ? '#b98a45' : '#e9e0d0', name: J ? name : 'Mehrab' } }, J ? k === 'side' ? 'side-jali' : 'jali' : 'mehrab')));
}
const save = (data, type, name) => { const u = URL.createObjectURL(new Blob([data], { type })); el('a', { href: u, download: name }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
async function fbx(scene, name) { save((await lib3()).toFbx(scene), 'application/octet-stream', `silver-soul-${name}.fbx`); }
async function glb(scene, name) { save((await lib3()).toGlb(scene), 'model/gltf-binary', `silver-soul-${name}.glb`); }
// a plain zip, nothing compressed: SketchUp needs the wallpaper picture next to the .dae
function zip(files) {
  const crc = b => { let c = -1; for (const v of b) { c ^= v; for (let i = 0; i < 8; i++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
  const head = (size, fields) => { const d = new DataView(new ArrayBuffer(size)); fields.forEach(([o, v, s]) => s === 4 ? d.setUint32(o, v, true) : d.setUint16(o, v, true)); return d; };
  const out = [], dir = []; let at = 0, size = 0;
  for (const [name, data] of files) { const n = new TextEncoder().encode(name), k = crc(data), L = data.length;
    out.push(head(30, [[0, 0x04034b50, 4], [4, 20, 2], [12, 0x21, 2], [14, k, 4], [18, L, 4], [22, L, 4], [26, n.length, 2]]), n, data);
    dir.push(head(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [14, 0x21, 2], [16, k, 4], [20, L, 4], [24, L, 4], [28, n.length, 2], [42, at, 4]]), n); at += 30 + n.length + L; size += 46 + n.length; }
  return new Blob([...out, ...dir, head(22, [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, at, 4]])]);
}
async function dae(scene, name) { const m = await lib3(), x = m.toDae(scene), p = scene.mandir?.paper; if (p) save(zip([[`silver-soul-${name}.dae`, new TextEncoder().encode(x)], [m.PAPER, p.bytes]]), 'application/zip', `silver-soul-${name}.zip`); else save(x, 'model/vnd.collada+xml', `silver-soul-${name}.dae`); }
async function view3(id, scene) { try { const m = await lib3(); stop3?.(); stop3 = null; stop3 = m.preview($(id), scene || m.MANDIR); } catch { $(id).replaceChildren(el('p', { className: 'sub', style: 'padding:24px', textContent: "3D view isn't available in this browser." })); } }
async function load3(f) { if (!f) return; try { pic = await shrink(f, 1024); pic.big = (await shrink(f, 2000)).canvas; const old = Object.keys(designs).filter(k => designs[k].photo); for (const k of old) { delete designs[k]; if (k === 'mehrab' && arch === 'mine') arch = ''; if (k === 'jali' && jali === 'mine') jali = ''; if (k === 'side') SIDES.forEach(i => { if ($(i).value === 'mine') $(i).value = ''; }); } say('mk3M', ''); draw3(); drawOwn(); if (old.length) restyle(); } catch { say('mk3M', "Couldn't open that file. Try a JPG or PNG.", true); } }
function draw3() {
  $('slot3').replaceChildren(slot('ph3', sub === 'mandir' ? 'Mandir photo' : 'Room photo', 'Add or paste a photo, front view works best', pic, load3, () => { pic = null; draw3(); drawOwn(); }));
  if (pic?.big && sub === 'mandir') $('slot3').append(el('div', { className: 'row3' }, ...[['mehrab', 'Trace its mehrab'], ['jali', 'Trace its back jali']].map(([k, t]) => el('button', { type: 'button', className: 'quiet', textContent: t, onclick: () => { $('ow3').value = k; drawOwn(); fromPhoto(k); } }))));
  const m = sub === 'mandir'; $('mopt').hidden = !m; $('w3L').textContent = m ? 'Mandir width (mm)' : 'Back wall width (mm)'; $('h3L').textContent = m ? 'Mandir height (mm)' : 'Ceiling height (mm)';
  Object.assign($('w3'), m ? { min: 400, max: 4000, placeholder: '1200' } : { min: 1000, max: 12000, placeholder: '3600' }); Object.assign($('h3'), m ? { min: 500, max: 3600, placeholder: '2400' } : { min: 2000, max: 5000, placeholder: '2700' });
}
$('mk3').onsubmit = async e => {
  e.preventDefault(); if (busy3) return; if (!pic) return say('mk3M', 'Add a photo first.', true);
  busy3 = true; $('mk3B').disabled = true; say('mk3M', 'Reading the photo. This can take a minute or two.');
  const f = new FormData(); f.append('kind', 'model'); f.append('subject', sub); f.append('photo', pic.blob, 'photo.jpg'); f.append('width', $('w3').value); f.append('height', $('h3').value); f.append('notes', $('n3').value);
  const { data, error } = await sb.functions.invoke('generate', { body: f }); busy3 = false; $('mk3B').disabled = false;
  if (error) { let c; try { c = (await error.context.json()).error; } catch {} say('mk3M', c === 'model_failed' ? "Couldn't read that photo, so it wasn't counted. Try a clearer front view." : ERR[c] || "Couldn't reach the studio. Check your internet and try again.", true); }
  else { say('mk3M', 'Done. Check the sizes in SketchUp before you use them on site.'); const lb = await lib3(); if (data.mandir) { data.mandir = lb.fitPhoto(data.mandir, $('n3').value); if (!askedLattice($('n3').value)) data.mandir.details = (data.mandir.details || []).filter(k => k !== 'lattice'); } cur3 = data; style = arch = jali = ''; open3 = false; gen = (await sb.from('generations').select('id').eq('kind', 'model').eq('status', 'done').gt('refs', 0).order('created_at', { ascending: false }).limit(1).maybeSingle()).data?.id || null; if (designs.mehrab) arch = 'mine'; if (designs.jali) jali = 'mine'; if (data.mandir) { await options(); sizes(styled(data), lb); } await view3('v3', styled(data)); save3(styled(data)); keep().then(models); if (innerWidth <= 900) $('v3').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  usage();
};
function save3(scene) {
  now3 = scene; if (!open3 && !acct.is_owner) return $('acts3').replaceChildren(el('button', { className: 'go', id: 'un3', type: 'button', textContent: `Unlock the download · ${credits(acct.model_tokens)}`, onclick: unlock }),
    el('p', { className: 'sub', style: 'flex-basis:100%;margin:0', textContent: 'For SketchUp and Coohom. You pay once for this model, then you can change it and download it again.' }), el('p', { className: 'msg', id: 'un3M', role: 'status', style: 'flex-basis:100%;margin:0' }));
  const name = scene.mandir ? 'mandir' : 'room', b = (t, f) => el('button', { className: 'quiet', type: 'button', textContent: t, onclick: () => { keep(); f(scene, name); } });
  $('acts3').replaceChildren(b('Download for SketchUp 2024 (.glb)', glb), b('Download for Coohom (.fbx)', fbx), b('Older SketchUp (.dae)', dae),
    el('p', { className: 'sub', style: 'flex-basis:100%;margin:0', textContent: 'In SketchUp: File, Import, pick the .glb file, then save it as .skp. Double-click to open the model, then click the part you want, such as Shutter 1. In Coohom: upload the .fbx under My uploads, because a .glb turns black there. The .dae is for older SketchUp and leaves out the part names.' + (scene.mandir?.paper ? ' It comes as a zip: unzip it first and keep the wallpaper picture next to the .dae.' : '') }));
}
// a model keeps its sizes and options, so it can be opened again after paying or on another device; your own pictures stay on your computer
const snap = () => ({ s: cur3, w: (cur3?.mandir || cur3?.room)?.width || +$('w3').value || 0, h: (cur3?.mandir || cur3?.room)?.height || +$('h3').value || 0, pick: { want, style, look, arch: arch === 'mine' ? '' : arch, jali: jali === 'mine' ? '' : jali, door, hue }, own: !!(Object.keys(designs).length || paper?.own), ctl: Object.fromEntries([...$('mopt').querySelectorAll('select[id],input[type=number]')].filter(c => c.id !== 'ow3').map(c => [c.id, c.value])) });
const keep = async () => { if (gen) await sb.rpc('save_model', { p_gen: gen, p_scene: snap() }); };
async function unlock() {
  $('un3').disabled = true; say('un3M', ''); await keep();
  const { data, error } = await sb.rpc('unlock_model', { p_gen: gen, p_scene: snap() }).single();
  if (!error) { gen = data.gen_id; open3 = true; save3(now3); usage(); return models(); }
  $('un3').disabled = false; await usage(); if (!error.message.includes('no_tokens')) return say('un3M', "That didn't work, and no credits were used. Try again.", true);
  $('un3M').replaceChildren(`This takes ${credits(acct.model_tokens)} and you have ${acct.tokens}. `, buy(), gen ? '. Your model is saved below under Your models.' : '. Keep this page open, then press the button again.');
}
async function models() {
  const { data } = await sb.from('generations').select('id,tokens,created_at,scene').eq('kind', 'model').not('scene', 'is', null).order('created_at', { ascending: false }).limit(12);
  $('mods').hidden = !data?.length; if (!data?.length) return; const m = await lib3();
  $('modl').replaceChildren(...data.map(g => { const x = g.scene, room = x.s && !x.s.mandir;
    return tile(g.id === gen, `${room ? 'Room' : x.pick.style ? m.STYLES[x.pick.style]?.name || 'Mandir' : 'Mandir'} ${x.w || ''}${x.w && x.h ? ' × ' : ''}${x.h || ''}${g.tokens ? ' · Paid' : ''}`, room ? '' : m.front(x.pick.style ? m.styleOf(x.pick.style, x.w, x.h) : x.s), () => reopen(g)); }));
}
async function reopen({ id, tokens, scene: x }) {
  const m = await lib3(), room = x.s && !x.s.mandir; if (sub !== (room ? 'room' : 'mandir')) $('subs').children[room ? 1 : 0].click();
  gen = id; open3 = tokens > 0; cur3 = x.s; pic = paper = null; designs = {}; ({ want, style, look, arch, jali, door = '', hue = '' } = x.pick); $('cb3').value = $('fr3').value = $('op3').value = ''; $('w3').value = x.w || ''; $('h3').value = x.h || ''; for (const k in x.ctl) if ($(k)) $(k).value = x.ctl[k];
  $('hc3').disabled = $('hs3').value === 'none'; draw3(); drawOwn(); if (room) { await view3('v3', x.s); save3(x.s); } else await restyle(); models();
  say('mk3M', x.own ? "Opened. Your own pictures aren't saved, so add them again if you need them." : 'Opened.'); $('v3').scrollIntoView({ block: 'center', behavior: 'smooth' });
}
const LINK = "That copied a link or text, not the picture. Right-click the picture and choose Copy image, then paste again.";
const sayPaste = t => { if (!$('p-skp').hidden) inOwn && sub === 'mandir' && !designs[$('ow3').value] ? drawOwn(t) : say('mk3M', t, true); else say('mkM', t, true); };
function putPicture(f) { if (!$('p-skp').hidden) { inOwn && sub === 'mandir' ? loadOwn(f) : load3(f); } else if (!$('p-img').hidden) load(refs[0] ? 1 : 0, f); }
function pasteB() { // the same as Ctrl+V, for phones and for people who don't know the shortcut
  return el('button', { type: 'button', className: 'quiet', textContent: 'Paste copied picture', onclick: async () => {
    try { for (const i of await navigator.clipboard.read()) { const t = i.types.find(t => t.startsWith('image/')); if (t) return putPicture(new File([await i.getType(t)], 'pasted', { type: t })); } sayPaste(LINK); }
    catch { sayPaste('Your browser blocked that. Allow the clipboard when it asks, or press Ctrl + V.'); }
  } });
}
$('pb1').append(pasteB()); $('pb3').append(pasteB());
// a pasted picture goes to "your own design" if that is what was used last, otherwise to the main photo
let inOwn = false; for (const t of ['pointerdown', 'focusin']) addEventListener(t, e => { inOwn = !!e.target.closest?.('#ow3,#own3'); });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (!user) return;
  if (f) { e.preventDefault(); putPicture(f); } else if (!e.target.closest?.('input,textarea') && e.clipboardData?.getData('text')) sayPaste(LINK); });
const TABS = ['img', 'skp', 'tools'];
function tab(k) { TABS.forEach(t => { $('t-' + t).setAttribute('aria-selected', t === k); $('p-' + t).hidden = t !== k; }); if (k === 'skp' && !$('v3').firstChild) { view3('v3'); options().catch(() => {}); drawOwn(); } }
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
new IntersectionObserver((es, o) => { if (es[0].isIntersecting && !user) { o.disconnect(); askedStyle().catch(() => null).then(q => view3('demo', q?.scene)); } }, { rootMargin: '300px' }).observe($('demo'));

const credits = v => v + (v === 1 ? ' credit' : ' credits');
const buy = () => el('a', { href: WA + encodeURIComponent(user.email), target: '_blank', rel: 'noopener', textContent: 'Buy credits: ₹199 for 50, ₹499 for 150' });
async function usage() {
  const { data, error } = await sb.rpc('my_usage').single(); if (error) return; acct = data; $('give').hidden = !data.is_owner;
  if (data.is_owner) return $('use').textContent = $('use3').textContent = 'Everything is free on the owner account.';
  const have = `You have ${credits(data.tokens)}. `;
  $('use').replaceChildren(have + `An image takes ${credits(data.image_tokens)}. `, buy());
  $('use3').replaceChildren(`Making a model is free, ${data.models_left} left today. The download takes ${credits(data.model_tokens)}. ` + have, buy());
}
$('give').onsubmit = async e => {
  e.preventDefault(); const mail = $('giveE').value.trim(), n = +$('giveN').value; $('giveB').disabled = true;
  const { data, error } = await sb.rpc('owner_add_tokens', { p_email: mail, p_amount: n }); $('giveB').disabled = false;
  if (error) { const m = Object.entries({ no_account: 'No account uses that email. Ask them to sign up first.', below_zero: "They don't have that many credits to take away.", bad_amount: 'Enter a whole number up to 5,000.' }).find(([k]) => error.message.includes(k)); return say('giveM', m ? m[1] : "That didn't save. Try again.", true); }
  $('give').reset(); say('giveM', `Done. ${mail} now has ${data} credits.`);
};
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
async function openAsked() { if (!asked) return; const ok = await askedStyle().catch(() => null), k = asked; asked = ''; if (ok && user) pick(k); }
function view(u) {
  if (u && user?.id === u.id) return; user = u;
  $('out').hidden = $('nav').hidden = !!u; $('in').hidden = $('me').hidden = !u; stop3?.(); stop3 = null;
  if (u) { $('mail').textContent = u.email; tab(asked ? 'skp' : 'img'); usage(); shots(); tools(); models(); openAsked(); }
  else { pic = cur3 = gen = now3 = null; acct = {}; open3 = false; $('mods').hidden = true; $('modl').replaceChildren(); want = {}; $('b3').value = $('d3').value = $('dp3').value = $('sh3').value = $('dr3').value = $('tr3').value = $('sl3').value = $('sr3').value = $('cb3').value = $('fr3').value = $('op3').value = $('sz3').textContent = ''; door = hue = ''; designs = {}; style = arch = jali = ''; $('ow3').value = 'mehrab'; drawOwn(); draw3(); $('v3').replaceChildren(); $('acts3').replaceChildren(); refs = [null, null]; drawMode(); $('shots').replaceChildren(); $('stage').replaceChildren(el('p', { textContent: 'Your image will show up here.' })); }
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
if (asked) askedStyle().then(q => q && !user && say('authM', `Sign in to open the ${q.name} mandir.`)).catch(() => {});
view(null); if (ready) sb.auth.onAuthStateChange((ev, s) => setTimeout(() => { view(s?.user || null); if (ev === 'PASSWORD_RECOVERY') $('np').showModal(); }));
})();
