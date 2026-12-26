// Turns a mehrab design (picture or DXF) into one cut panel: { poly, holes, h, loose }.
// Coordinates: width 1, x to the right, z up from the bottom. No page code here.
const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const inside = ([x, y], p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r; } return r; };
const thin = (p, e) => { if (p.length < 3) return p; const a = p[0], b = p.at(-1), L = Math.hypot(b[0] - a[0], b[1] - a[1]); let m = 0, k = 0; for (let i = 1; i < p.length - 1; i++) { const q = p[i], d = L < 1e-9 ? Math.hypot(q[0] - a[0], q[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i; } } return m > e ? [...thin(p.slice(0, k + 1), e).slice(0, -1), ...thin(p.slice(k), e)] : [a, b]; };
const thinLoop = (p, e) => { const h = p.length >> 1; return [...thin(p.slice(0, h + 1), e).slice(0, -1), ...thin([...p.slice(h), p[0]], e).slice(0, -1)]; };
function finish(poly, holes, loose) {
  const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), W = Math.max(...xs) - x0, n = p => p.map(([a, b]) => [+((a - x0) / W).toFixed(5), +((b - z0) / W).toFixed(5)]);
  return { poly: n(poly), holes: holes.map(n), h: (Math.max(...zs) - z0) / W, loose };
}

// ---- pictures: split into areas, guess which are solid, let a tap change one ----
// icon: a bell, Om and so on, which has no opening at the bottom like a mehrab
// frame: the dark shapes are the holes, so cut them out of a sheet with a border all round
export function readPicture({ data, width: w0, height: h0 }, icon, frame) {
  const lum = new Float32Array(w0 * h0); let clear = 0;
  for (let i = 0; i < lum.length; i++) { const a = data[i * 4 + 3] / 255; if (a < .5) clear++; lum[i] = 255 * (1 - a) + a * (.3 * data[i * 4] + .59 * data[i * 4 + 1] + .11 * data[i * 4 + 2]); }
  let tone = lum; const lo = lum.reduce((a, b) => Math.min(a, b), 255), hi = lum.reduce((a, b) => Math.max(a, b), 0);
  if (hi - lo < 40) { if (clear > lum.length * .02 && clear < lum.length * .98) for (let i = 0; i < lum.length; i++) lum[i] = data[i * 4 + 3] < 128 ? 255 : 0; else tone = null; }
  const split = v => { // best cut between two tones, and how far apart they are
    const hist = new Array(256).fill(0); for (const q of v) hist[q | 0]++;
    let tot = v.length, sum = hist.reduce((s, n, i) => s + n * i, 0), wb = 0, sb = 0, best = -1, r = { v, cut: 128, gap: 0, a: 0, b: 0 };
    for (let t = 0; t < 256; t++) { wb += hist[t]; if (!wb || wb === tot) continue; sb += t * hist[t]; const a = sb / wb, b = (sum - sb) / (tot - wb), s = wb * (tot - wb) * (a - b) ** 2; if (s > best) { best = s; r = { v, cut: t, gap: b - a, a, b }; } }
    return r; };
  let two = split(lum);
  if (!tone || two.gap < 60) { // faint or same-brightness colours, like gold on cream: use the channel that shows the shape best
    const ch = f => { const v = new Float32Array(lum.length); for (let i = 0; i < v.length; i++) { const a = data[i * 4 + 3] / 255; v[i] = f(255 * (1 - a) + a * data[i * 4], 255 * (1 - a) + a * data[i * 4 + 1], 255 * (1 - a) + a * data[i * 4 + 2]); } return split(v); };
    for (const c of [ch((r, g, b) => r), ch((r, g, b) => g), ch((r, g, b) => b), ch((r, g, b) => 255 - Math.max(r, g, b) + Math.min(r, g, b))]) if (c.gap > two.gap * 1.2) two = c;
    if (two.gap < 12) return null;
  }
  const { v: val, cut } = two; let mid = 0; for (const q of val) if (q > two.a + two.gap * .25 && q < two.b - two.gap * .25) mid++;
  let dark = (x, y) => val[y * w0 + x] <= cut;
  if (mid > val.length * .3) { // a photo with uneven light: compare with what is around each spot
    const I = new Float64Array((w0 + 1) * (h0 + 1)), R = Math.max(8, Math.max(w0, h0) >> 3); for (let y = 0; y < h0; y++) { let s = 0; for (let x = 0; x < w0; x++) { s += val[y * w0 + x]; I[(y + 1) * (w0 + 1) + x + 1] = I[y * (w0 + 1) + x + 1] + s; } }
    const px = new Uint8Array(w0 * h0); for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) { const a = Math.max(0, x - R), b = Math.max(0, y - R), c = Math.min(w0, x + R + 1), d = Math.min(h0, y + R + 1), m = (I[d * (w0 + 1) + c] - I[b * (w0 + 1) + c] - I[d * (w0 + 1) + a] + I[b * (w0 + 1) + a]) / ((c - a) * (d - b)); px[y * w0 + x] = val[y * w0 + x] <= m * .75 + cut * .25 ? 1 : 0; }
    dark = (x, y) => px[y * w0 + x] === 1;
  }
  const bounds = f => { let a = w0, b = h0, c = -1, d = -1; for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) if (f(x, y)) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };
  const footDark = (f, [a, , c, d]) => { let n = 0, m = 0; for (let y = Math.max(0, d - (h0 * .04 | 0)); y <= d; y++) for (let x = (a + (c - a) * .4) | 0; x <= a + (c - a) * .6; x++) { m++; if (f(x, y)) n++; } return n > m / 2; };
  let rim = 0, rn = 0; for (let x = 0; x < w0; x++) for (const y of [0, h0 - 1]) { rn++; if (dark(x, y)) rim++; } for (let y = 0; y < h0; y++) for (const x of [0, w0 - 1]) { rn++; if (dark(x, y)) rim++; }
  if (rim > rn / 2 && (icon || footDark(dark, [0, 0, w0 - 1, h0 - 1]))) { const f = dark; dark = (x, y) => !f(x, y); } // light design on a dark page
  const box = bounds(dark); if (box[2] - box[0] < 20 || box[3] - box[1] < 20) return null;
  // a dark opening on a light page: keep some panel round it, open at the bottom
  let ink = 0; for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) if (dark(x, y)) ink++;
  const flip = frame || !icon && footDark(dark, box) && ink > .3 * (box[2] - box[0]) * (box[3] - box[1]);
  const mx = flip ? Math.round((box[2] - box[0]) * (frame ? .05 : .07)) : 0, X0 = box[0] - mx, Y0 = box[1] - mx, W = box[2] - box[0] + 1 + 2 * mx, H = box[3] - box[1] + 1 + mx * (frame ? 2 : 1);
  const px = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = x + X0, b = y + Y0; if (a >= 0 && b >= 0 && a < w0 && b < h0 && dark(a, b)) px[y * W + x] = 1; }
  // areas: light joins edge to edge, dark also corner to corner, so a thin line never leaks
  const lab = new Int32Array(W * H).fill(-1), parts = [], q = new Int32Array(W * H);
  for (let s = 0; s < lab.length; s++) if (lab[s] < 0) {
    const id = parts.length, c = px[s]; let n = 0, m = 0, edge = false, rimN = 0; q[m++] = s; lab[s] = id;
    while (n < m) { const i = q[n++], x = i % W, y = (i / W) | 0; if (!x || !y || x === W - 1 || y === H - 1) edge = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const diag = dx && dy, a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= W || b >= H) { if (!diag) rimN++; continue; } const j = b * W + a; if (px[j] !== c) { if (!diag) rimN++; continue; } if ((diag && !c) || lab[j] >= 0) continue; lab[j] = id; q[m++] = j; } }
    parts.push({ dark: !!c, n: m, edge, rim: rimN });
  }
  const inkP = parts.filter(p => p.dark), thick = 2 * inkP.reduce((s, p) => s + p.n, 0) / inkP.reduce((s, p) => s + p.rim, 0);
  const d = { W, H, X0, Y0, lab, parts, solid: [], icon, thick, lines: !flip && thick < Math.max(W, H) * .01, flip, frame };
  guess(d); return d;
}
// picks the reading that gives one usable panel. kind: 'mehrab', 'jali' or an icon
export function readDesign(img, kind) {
  const d = readPicture(img, kind !== 'mehrab'); if (!d) return null; const all = kind !== 'mehrab' && kind !== 'jali', lines = d.lines;
  const as = v => { d.lines = v; guess(d); };
  if (kind !== 'jali') { if (!tracePicture(d, all)) as(!lines); return d; }
  // a jali must hold together and have holes in it
  const score = q => { const r = tracePicture(q); if (!r || !r.holes.length) return 0; const s = q.parts.reduce((n, p, i) => n + (q.solid[i] ? p.n : 0), 0); return Math.min(1, (Math.abs(area(r.view[0])) - r.view.slice(1).reduce((n, l) => n + Math.abs(area(l)), 0)) * q.W * q.W / s); };
  const a = score(d); if (a > .6) return d;
  let b = 0; if (lines) { as(false); b = score(d); if (b > .6) return d; }
  const f = readPicture(img, true, true), c = f ? score(f) : 0; if (c > Math.max(a, b)) return f;
  if (lines && a > b) as(true); return d;
}
export function guess(d) {
  const { W, H, lab, parts } = d;
  if (!d.lines) { d.solid = parts.map(p => p.dark !== d.flip); return; }
  // line drawing: every second ring of lines is solid, and the opening at the bottom centre is cut
  const near = parts.map(() => new Set()); for (let i = 0; i < lab.length; i++) { const a = lab[i]; if (i % W < W - 1 && lab[i + 1] !== a) { near[a].add(lab[i + 1]); near[lab[i + 1]].add(a); } if (i + W < lab.length && lab[i + W] !== a) { near[a].add(lab[i + W]); near[lab[i + W]].add(a); } }
  const depth = parts.map(() => -1); let ring = parts.map((p, i) => i).filter(i => parts[i].edge && !parts[i].dark); const inkEdge = parts.map((p, i) => i).filter(i => parts[i].edge && parts[i].dark); let n = 0;
  ring.forEach(i => depth[i] = 0); inkEdge.forEach(i => depth[i] = 0); let front = [...ring, ...inkEdge];
  while (front.length) { const next = []; n++; const inks = new Set(front.filter(i => parts[i].dark)); front.filter(i => !parts[i].dark).forEach(i => near[i].forEach(j => { if (depth[j] < 0) { depth[j] = n; } if (parts[j].dark) inks.add(j); })); inks.forEach(i => near[i].forEach(j => { if (depth[j] < 0) { depth[j] = n; next.push(j); } })); front = next; }
  d.solid = parts.map((p, i) => p.dark || depth[i] % 2 === 1);
  if (d.icon) return;
  const votes = new Map(); for (let y = (H * .86) | 0; y < H * .96; y++) for (let x = (W * .44) | 0; x < W * .56; x++) { const i = lab[y * W + x]; if (!parts[i].dark) votes.set(i, (votes.get(i) || 0) + 1); }
  const mid = [...votes].sort((a, b) => b[1] - a[1])[0]; if (mid) d.solid[mid[0]] = false;
}
// all: keep every separate piece (an Om has three); otherwise one panel that holds together
export function tracePicture(d, all) {
  const { W, H, lab, solid } = d, w = W + 4, h = H + 4, raw = new Uint8Array(w * h), f = new Float32Array(w * h);
  let keep = null; // in a line drawing, a line counts only where it borders something solid
  if (d.lines) { const r = Math.ceil(d.thick) + 1, a = new Uint8Array(W * H), b = new Uint8Array(W * H); keep = b;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = lab[y * W + x]; if (solid[i] && !d.parts[i].dark) for (let k = Math.max(0, x - r); k <= Math.min(W - 1, x + r); k++) a[y * W + k] = 1; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[y * W + x]) for (let k = Math.max(0, y - r); k <= Math.min(H - 1, y + r); k++) b[k * W + x] = 1; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = lab[y * W + x]; if (solid[i] && !(keep && d.parts[i].dark && !keep[y * W + x])) raw[(y + 2) * w + x + 2] = 1; }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += raw[(y + b) * w + x + a]; f[y * w + x] = s / 9 - .5; }
  for (let i = 0; i < f.length; i++) if (!f[i]) f[i] = -.5;
  const next = new Map(), key = (x, y, k) => (y * w + x) * 2 + k, at = k => { const v = k >> 1, x = v % w, y = (v / w) | 0, a = f[v], b = f[k & 1 ? v + w : v + 1], t = a / (a - b); return k & 1 ? [x, y + t] : [x + t, y]; };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x, s = [f[i] > 0, f[i + 1] > 0, f[i + w + 1] > 0, f[i + w] > 0]; if (s[0] === s[1] && s[1] === s[2] && s[2] === s[3]) continue;
    const e = [key(x, y, 0), key(x + 1, y, 1), key(x, y + 1, 0), key(x, y, 1)], ins = [], outs = []; for (let q = 0; q < 4; q++) { if (s[q] && !s[(q + 1) % 4]) ins.push(q); if (!s[q] && s[(q + 1) % 4]) outs.push(q); }
    if (ins.length === 1) next.set(e[ins[0]], e[outs[0]]); else for (const a of ins) next.set(e[a], e[(a + 3) % 4]); }
  let loops = []; while (next.size) { const st = next.keys().next().value; let c = st; const l = []; do { const [x, y] = at(c); l.push([x / W, -y / W]); const n = next.get(c); next.delete(c); c = n; } while (c !== undefined && c !== st); loops.push(l); }
  // the outline follows pixel steps, so even them out before thinning
  loops = loops.map(l => { for (let n = 0; n < 3 && l.length > 12; n++) l = l.map((p, i) => { const a = l[(i || l.length) - 1], b = l[(i + 1) % l.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; }); return l; });
  loops = loops.filter(l => Math.abs(area(l)) > 2e-5); if (!loops.length) return null;
  let out, eps = .0005; do { out = loops.map(l => thinLoop(l, eps)).filter(l => l.length > 2); eps *= 1.6; } while (out.reduce((s, l) => s + l.length, 0) > 6000 && eps < .02);
  const top = out.reduce((a, b) => Math.abs(area(a)) > Math.abs(area(b)) ? a : b), sg = Math.sign(area(top)), solids = out.filter(l => Math.sign(area(l)) === sg);
  if (all) {
    const p = solids.map(s => [s]); for (const l of out) if (Math.sign(area(l)) !== sg) { const o = p.filter(q => inside(l[0], q[0])).sort((a, b) => Math.abs(area(a[0])) - Math.abs(area(b[0])))[0]; o?.push(l); }
    const xs = solids.flat().map(q => q[0]), zs = solids.flat().map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), T = Math.max(...zs) - z0;
    return { w: (x1 - x0) / T, p: p.map(q => q.map(l => l.map(([a, b]) => [+((a - (x0 + x1) / 2) / T).toFixed(4), +((b - z0) / T).toFixed(4)]))), view: out };
  }
  const holes = out.filter(l => Math.sign(area(l)) !== sg && inside(l[0], top) && !solids.some(s => s !== top && inside(s[0], top) && inside(l[0], s)));
  return { ...finish(top, holes, solids.length - 1), view: [top, ...holes] };
}
// a design drawn for one side only (a corner bracket): which side it hangs on
export function sideOf({ poly, holes, h }) {
  let l = 0, r = 0, n = 0; for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const x = (i + .5) / 72, z = (j + .5) / 24 * h * .45, on = a => inside([a, z], poly) && !holes.some(q => inside([a, z], q)); n++; if (on(x)) l++; if (on(1 - x)) r++; }
  return Math.max(l, r) > n * .08 && Math.min(l, r) < n * .02 ? l > r ? 'left' : 'right' : '';
}
export const areaAt = (d, x, y) => x < 0 || y < 0 || x >= d.W || y >= d.H ? -1 : d.lab[(y | 0) * d.W + (x | 0)];

// ---- DXF: real lines from AutoCAD ----
export function readDxf(text) {
  if (/^AutoCAD Binary DXF/.test(text) || /^AC10/.test(text)) return { error: 'binary' };
  const L = text.split(/\r\n|\r|\n/), T = []; for (let i = 0; i + 1 < L.length; i += 2) T.push([+L[i], L[i + 1].trim()]);
  let unit = 1; const u = T.findIndex(t => t[1] === '$INSUNITS'); if (u >= 0) unit = { 1: 25.4, 2: 304.8, 5: 10, 6: 1000 }[T[u + 1]?.[1]] || 1;
  const s = T.findIndex((t, i) => t[0] === 2 && t[1] === 'ENTITIES' && T[i - 1]?.[1] === 'SECTION'); if (s < 0) return { error: 'empty' };
  const E = []; let skipped = 0, open = null; for (let i = s + 1; i < T.length; i++) { const [c, v] = T[i]; if (c === 0) { if (v === 'ENDSEC') break; E.push({ type: v, g: [] }); } else E.at(-1)?.g.push([c, v]); }
  const paths = [], arc = (cx, cy, r, a, b, rx = r, rot = 0) => { const n = Math.max(6, Math.ceil(Math.abs(b - a) / (Math.PI / 36))), p = []; for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n, x = r * Math.cos(t), y = rx * Math.sin(t); p.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]); } return p; };
  const bulged = (v, closed) => { const p = []; for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; p.push([a.x, a.y]); if (a.b && (closed || i < v.length - 1)) { const th = 4 * Math.atan(a.b), dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); if (l < 1e-9) continue; const r = l / (2 * Math.sin(th / 2)), m = r * Math.cos(th / 2), cx = (a.x + b.x) / 2 - dy / l * m, cy = (a.y + b.y) / 2 + dx / l * m, st = Math.atan2(a.y - cy, a.x - cx); p.push(...arc(cx, cy, Math.abs(r), st, st + th).slice(1, -1)); } } if (closed && p.length) p.push([...p[0]]); return p; };
  for (const e of E) { const n = (c, d = 0) => { const t = e.g.find(t => t[0] === c); return t ? +t[1] : d; }, all = c => e.g.filter(t => t[0] === c).map(t => +t[1]), R = Math.PI / 180;
    if (e.type === 'LINE') paths.push([[n(10), n(20)], [n(11), n(21)]]);
    else if (e.type === 'CIRCLE') { const p = arc(n(10), n(20), n(40), 0, 2 * Math.PI); p[p.length - 1] = [...p[0]]; paths.push(p); }
    else if (e.type === 'ARC') { const a = n(50) * R; let b = n(51) * R; if (b <= a) b += 2 * Math.PI; const p = arc(n(10), n(20), n(40), a, b); paths.push(n(230, 1) < 0 ? p.map(([x, y]) => [-x, y]) : p); }
    else if (e.type === 'ELLIPSE') { const mx = n(11), my = n(21), r = Math.hypot(mx, my), a = n(41); let b = n(42, 2 * Math.PI); if (b <= a) b += 2 * Math.PI; const p = arc(n(10), n(20), r, a, b, r * n(40, 1) * (n(230, 1) < 0 ? -1 : 1), Math.atan2(my, mx)); if (b - a > 2 * Math.PI - 1e-4) p[p.length - 1] = [...p[0]]; paths.push(p); }
    else if (e.type === 'LWPOLYLINE') { const v = []; for (const [c, x] of e.g) { if (c === 10) v.push({ x: +x, y: 0, b: 0 }); else if (c === 20 && v.length) v.at(-1).y = +x; else if (c === 42 && v.length) v.at(-1).b = +x; } const p = bulged(v, n(70) & 1); paths.push(n(230, 1) < 0 ? p.map(([x, y]) => [-x, y]) : p); }
    else if (e.type === 'POLYLINE') open = { v: [], closed: n(70) & 1 };
    else if (e.type === 'VERTEX' && open) open.v.push({ x: n(10), y: n(20), b: n(42) });
    else if (e.type === 'SEQEND' && open) { paths.push(bulged(open.v, open.closed)); open = null; }
    else if (e.type === 'SPLINE') { const k = n(71, 3), U = all(40), xs = all(10), ys = all(20), ws = all(41), C = xs.map((x, i) => [x, ys[i], ws[i] || 1]); if (U.length !== C.length + k + 1) { if (all(11).length > 1) paths.push(all(11).map((x, i) => [x, all(21)[i]])); else skipped++; continue; }
      const at = t => { let j = k; while (j < C.length - 1 && t >= U[j + 1]) j++; const d = []; for (let i = 0; i <= k; i++) { const [x, y, w] = C[j - k + i]; d.push([x * w, y * w, w]); } for (let r = 1; r <= k; r++) for (let i = k; i >= r; i--) { const lo = U[j - k + i], a = (t - lo) / ((U[i + 1 + j - r] - lo) || 1); d[i] = d[i].map((v, q) => d[i - 1][q] * (1 - a) + v * a); } return [d[k][0] / d[k][2], d[k][1] / d[k][2]]; };
      const a = U[k], b = U[C.length], N = Math.min(400, Math.max(24, (C.length - k) * 10)), p = []; for (let i = 0; i <= N; i++) p.push(at(a + (b - a) * i / N)); paths.push(p); }
    else if (['INSERT', 'HATCH', 'REGION', '3DSOLID'].includes(e.type)) skipped++; }
  const good = paths.filter(p => p.length > 1 && p.flat().every(Number.isFinite)); if (!good.length) return { error: skipped ? 'blocks' : 'empty' };
  const xs = good.flat().map(p => p[0]), ys = good.flat().map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0, H = Math.max(...ys) - y0; if (!(W > 0 && H > 0)) return { error: 'empty' };
  // join pieces end to end
  const tol = Math.max(W, H) * 2e-4, same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol, loops = []; let bag = good.map(p => p.slice()), ends = 0;
  while (bag.length) { let p = bag.pop(), go = true; while (go && !same(p[0], p.at(-1))) { go = false; for (let i = 0; i < bag.length; i++) { const q = bag[i]; if (same(p.at(-1), q[0])) p = [...p, ...q.slice(1)]; else if (same(p.at(-1), q.at(-1))) p = [...p, ...q.slice(0, -1).reverse()]; else if (same(p[0], q.at(-1))) p = [...q, ...p.slice(1)]; else if (same(p[0], q[0])) p = [...q.slice().reverse(), ...p.slice(1)]; else continue; bag.splice(i, 1); go = true; break; } }
    if (p.length > 3 && same(p[0], p.at(-1))) loops.push(p.slice(0, -1).filter((a, i, l) => !i || Math.hypot(a[0] - l[i - 1][0], a[1] - l[i - 1][1]) > 1e-9)); else ends++; }
  const paper = { paths: good.map(p => p.map(([x, y]) => [(x - x0) / W, (y - y0) / W])), h: H / W }, width = W * unit;
  // use the real lines only when they already describe one clean panel
  if (!loops.length || ends || skipped) return { paper, width, skipped };
  loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a))); const outer = loops[0], o = [...outer, outer[0]];
  const far = q => { let m = 1e99; for (let i = 0; i < o.length - 1; i++) { const [a, b] = o[i], [c, d] = o[i + 1], l = (c - a) ** 2 + (d - b) ** 2 || 1e-12, t = Math.max(0, Math.min(1, ((q[0] - a) * (c - a) + (q[1] - b) * (d - b)) / l)); m = Math.min(m, Math.hypot(q[0] - a - (c - a) * t, q[1] - b - (d - b) * t)); } return m; };
  const rest = loops.slice(1); if (rest.some(l => l.some(p => !inside(p, outer) || far(p) < tol * 2))) return { paper, width, skipped };
  const deep = rest.map(l => rest.filter(k => k !== l && inside(l[0], k)).length);
  return { width, exact: { outer, holes: rest.filter((_, i) => !deep[i]), off: new Set(), loose: deep.filter(n => n === 1).length }, skipped };
}
export const cutDxf = x => finish(x.outer, x.holes.filter((_, i) => !x.off.has(i)), x.loose);
export const holeAt = (x, u, z) => { const xs = x.outer.map(p => p[0]), zs = x.outer.map(p => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), W = Math.max(...xs) - x0; return x.holes.findIndex(h => inside([x0 + u * W, z0 + z * W], h)); };
