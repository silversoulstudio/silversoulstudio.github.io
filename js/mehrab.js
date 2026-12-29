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

// ---- a part of a mandir photo: straighten the four marked corners into a flat front view ----
// corners: top left, top right, bottom right, bottom left, in photo pixels
const solve8 = (a, b) => { // the 3x3 map that takes the four points a to b
  const M = a.flatMap(([x, y], i) => { const [u, v] = b[i]; return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]]; });
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-9) return null; for (let r = 0; r < 8; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 9; k++) M[r][k] -= f * M[c][k]; } }
  return [...M.map((r, i) => r[8] / r[i]), 1];
};
// real width / height of the marked rectangle, for a usual phone lens; a side-on photo squeezes the width
export function trueRatio(q, w, h) {
  const m = solve8([[0, 0], [1, 0], [1, 1], [0, 1]], q.map(([x, y]) => [x - w / 2, y - h / 2])); if (!m) return 1;
  const f = .8 * Math.max(w, h); return Math.hypot(m[0] / f, m[3] / f, m[6]) / Math.hypot(m[1] / f, m[4] / f, m[7]);
}
export function straighten({ data, width: w, height: h }, q, long = 900) {
  const r = trueRatio(q, w, h), W = Math.max(40, Math.round(r > 1 ? long : long * r)), H = Math.max(40, Math.round(r > 1 ? long / r : long)), m = solve8([[0, 0], [W, 0], [W, H], [0, H]], q), out = new Uint8ClampedArray(W * H * 4); if (!m) return null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = x + .5, Y = y + .5, k = m[6] * X + m[7] * Y + 1, a = Math.min(w - 1.001, Math.max(0, (m[0] * X + m[1] * Y + m[2]) / k - .5)), b = Math.min(h - 1.001, Math.max(0, (m[3] * X + m[4] * Y + m[5]) / k - .5)), i = a | 0, j = b | 0, s = a - i, t = b - j, o = (j * w + i) * 4, z = (y * W + x) * 4;
    for (let c = 0; c < 4; c++) out[z + c] = (data[o + c] * (1 - s) + data[o + 4 + c] * s) * (1 - t) + (data[o + w * 4 + c] * (1 - s) + data[o + w * 4 + 4 + c] * s) * t; }
  return { data: out, width: W, height: H };
}
// how strong the edge is at each pixel, 0 to 1
export function edges({ data, width: w, height: h }) {
  const g = new Float32Array(w * h); let top = 1;
  for (let n = 0; n < 2; n++) { const o = new Float32Array(data); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let c = 0; c < 3; c++) { let v = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) v += data[((y + b) * w + x + a) * 4 + c]; o[(y * w + x) * 4 + c] = v / 9; } data = o; } // photo grain is not an edge
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let m = 0; for (let c = 0; c < 3; c++) { const p = (a, b) => data[((y + b) * w + x + a) * 4 + c]; m = Math.max(m, Math.hypot(p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1), p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1))); } g[y * w + x] = m; }
  const s = Float32Array.from(g).sort(); top = s[(s.length * .995) | 0] || 1; for (let i = 0; i < g.length; i++) g[i] = Math.min(1, g[i] / top); return { g, w, h };
}
export function snap({ g, w, h }, [x, y], r = 5) { let b = -1, o = [x | 0, y | 0]; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = (x | 0) + i, c = (y | 0) + j; if (a < 0 || c < 0 || a >= w || c >= h) continue; const v = g[c * w + a] - Math.hypot(i, j) * .06; if (v > b) { b = v; o = [a, c]; } } return o; }
// the smooth curve between two taps that fits the edge best: one tap at each corner gives one clean scallop
export function follow({ g, w, h }, a, b) {
  const m = 10 + Math.hypot(b[0] - a[0], b[1] - a[1]) * .5, x0 = Math.max(0, Math.min(a[0], b[0]) - m | 0), y0 = Math.max(0, Math.min(a[1], b[1]) - m | 0), W = Math.min(w - 1, Math.max(a[0], b[0]) + m | 0) - x0 + 1, H = Math.min(h - 1, Math.max(a[1], b[1]) + m | 0) - y0 + 1;
  const cost = new Float32Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), s = (a[1] - y0) * W + a[0] - x0, e = (b[1] - y0) * W + b[0] - x0, q = [[0, s]]; cost[s] = 0;
  const up = i => { while (i) { const p = (i - 1) >> 1; if (q[p][0] <= q[i][0]) break; [q[p], q[i]] = [q[i], q[p]]; i = p; } }, down = () => { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= q.length) break; if (k + 1 < q.length && q[k + 1][0] < q[k][0]) k++; if (q[i][0] <= q[k][0]) break; [q[k], q[i]] = [q[i], q[k]]; i = k; } };
  while (q.length) { const [c, i] = q[0], l = q.pop(); if (q.length) { q[0] = l; down(); } if (i === e) break; if (c > cost[i]) continue; const x = i % W, y = (i / W) | 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if ((!u && !v) || X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X, n = c + Math.hypot(u, v) * (.15 + (1 - g[(Y + y0) * w + X + x0]) ** 2); if (n < cost[j]) { cost[j] = n; from[j] = i; q.push([n, j]); up(q.length - 1); } } }
  let l = []; for (let i = e; i >= 0; i = from[i]) l.unshift([i % W + x0, ((i / W) | 0) + y0]);
  if (l.length < 8) return [a, b];
  let len = [0]; for (let i = 1; i < l.length; i++) len.push(len[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
  let A = 0, B = 0, C = 0; const P = [0, 0], Q = [0, 0]; // least squares for the two middle points of a cubic
  l.forEach((p, i) => { const t = len[i] / len.at(-1), u = 1 - t, m1 = 3 * u * u * t, m2 = 3 * u * t * t; A += m1 * m1; B += m1 * m2; C += m2 * m2; for (let k = 0; k < 2; k++) { const d = p[k] - u ** 3 * a[k] - t ** 3 * b[k]; P[k] += m1 * d; Q[k] += m2 * d; } });
  const D = A * C - B * B, c1 = [0, 1].map(k => (P[k] * C - Q[k] * B) / D), c2 = [0, 1].map(k => (Q[k] * A - P[k] * B) / D);
  return Array.from({ length: 33 }, (_, i) => { const t = i / 32, u = 1 - t; return [0, 1].map(k => u ** 3 * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * b[k]); });
}
// left half of the opening, bottom to top centre -> the whole panel, mirrored, in the same form as a DXF
export function panelOf(line, H) {
  const c = line.at(-1)[0]; if (line.length < 3 || c < 20) return null; const n = 1 / (2 * c), low = line[0][0] * n < .03, end = low ? line[0][1] : H;
  let l = thin(line, .3).map(([x, y]) => [Math.min(.5, Math.max(.004, x * n)), (end - y) * n]); if (!low) l.unshift([l[0][0], 0]); l.at(-1)[0] = .5;
  const top = end * n; if (l.some(p => p[1] > top)) return null;
  return { outer: [[0, 0], [0, top], [1, top], [1, 0], ...l.slice(0, -1).map(([x, z]) => [1 - x, z]), l.at(-1), ...l.slice(0, -1).reverse()], holes: [], off: new Set(), loose: 0 };
}
// rebuild a picture from its sharp steps only (keep: 1 on an edge), so light that fades softly is gone
function relight(v, keep, w, h) {
  const N = w * h, d = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x < w - 1 && (keep[i] || keep[i + 1])) { const q = v[i + 1] - v[i]; d[i] += q; d[i + 1] -= q; } if (y < h - 1 && (keep[i] || keep[i + w])) { const q = v[i + w] - v[i]; d[i] += q; d[i + w] -= q; } }
  const relax = (u, b, w, h, n) => { for (let k = 0; k < n; k++) for (let c = 0; c < 2; c++) for (let y = 0; y < h; y++) for (let x = (y + c) & 1; x < w; x += 2) { const i = y * w + x; let s = 0, m = 0; if (x) { s += u[i - 1]; m++; } if (x < w - 1) { s += u[i + 1]; m++; } if (y) { s += u[i - w]; m++; } if (y < h - 1) { s += u[i + w]; m++; } u[i] = (s - b[i]) / m; } };
  const solve = (u, b, w, h) => { if (Math.min(w, h) < 6) return relax(u, b, w, h, 40); relax(u, b, w, h, 2); const W = (w + 1) >> 1, H = (h + 1) >> 1, B = new Float32Array(W * H), U = new Float32Array(W * H);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let l = 0; if (x) l += u[i - 1] - u[i]; if (x < w - 1) l += u[i + 1] - u[i]; if (y) l += u[i - w] - u[i]; if (y < h - 1) l += u[i + w] - u[i]; B[(y >> 1) * W + (x >> 1)] += (b[i] - l) / 2; }
    solve(U, B, W, H); if (W > 40) solve(U, B, W, H); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) u[y * w + x] += U[(y >> 1) * W + (x >> 1)] ; relax(u, b, w, h, 2); };
  const u = new Float32Array(N); for (let k = 0; k < 10; k++) solve(u, d, w, h); return u;
}
// a jali in a photo: black = solid, white = cut. Reads it several ways and keeps the one whose outlines sit best on
// the sharp edges of the photo: light from a LED strip fades softly, a real cut does not.
// kind: 'lattice', a jali all over; 'plain', shapes cut in a plain panel, where soft light is not a cut;
// 'front', a mehrab, whose holes can be brighter or darker than it and which is open at the bottom
// nth: 0 is the best reading, 1 the next one that looks different, and so on
export function flatten(img, swap, kind, nth = 0) {
  const front = kind === 'front', flat = kind === 'plain';
  const { data, width: w, height: h } = img, N = w * h, L = Math.max(w, h), R = Math.round(L / 20), { g } = edges(img);
  const box = (v, r) => { const I = new Float64Array((w + 1) * (h + 1)), o = new Float32Array(N); for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += v[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, x - r), b = Math.max(0, y - r), c = Math.min(w, x + r + 1), d = Math.min(h, y + r + 1); o[y * w + x] = (I[d * (w + 1) + c] - I[b * (w + 1) + c] - I[d * (w + 1) + a] + I[b * (w + 1) + a]) / ((c - a) * (d - b)); } return o; };
  const far = (v, r, sg) => { // smallest (sg 1) or largest (sg -1) value within r, one direction at a time
    const pass = (v, n, m, at) => { const o = new Float32Array(N), q = new Int32Array(n); for (let j = 0; j < m; j++) { let a = 0, b = 0; for (let i = 0; i < n + r; i++) { if (i < n) { const u = v[at(i, j)] * sg; while (b > a && v[at(q[b - 1], j)] * sg >= u) b--; q[b++] = i; } if (i >= r) { while (q[a] < i - 2 * r) a++; o[at(i - r, j)] = v[at(q[a], j)]; } } } return o; };
    return pass(pass(v, w, h, (i, j) => j * w + i), h, w, (i, j) => i * w + j); };
  const px = i => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]], from = f => { const v = new Float32Array(N); for (let i = 0; i < N; i++) v[i] = f(...px(i)); return box(v, 1); };
  const bins = new Map(); for (let i = 0; i < N; i += 3) { const p = px(i), k = p.map(q => q >> 4).join(); const e = bins.get(k) || [0, 0, 0, 0]; e[0]++; p.forEach((q, j) => e[j + 1] += q); bins.set(k, e); }
  const m = [...bins.values()].sort((a, b) => b[0] - a[0])[0], pan = [1, 2, 3].map(j => m[j] / m[0]); // the panel's own colour: what differs from it, brighter or darker, is a hole
  const light = from((r, g, b) => .3 * r + .59 * g + .11 * b), blue = from((r, g, b) => b), warm = from((r, g, b) => r - b), other = from((r, g, b) => -Math.hypot(r - pan[0], g - pan[1], b - pan[2]));
  const top = (v, r) => { const o = far(far(v, r, 1), r, -1); return v.map((q, i) => q - o[i]); }; // drops anything wider than 2r, such as a band of glow
  const read = (v, R, plain) => { // plain: shapes cut in a plain panel, so soft light on it is not a cut
    let m = box(v, R), s; for (let n = 0; n < 3; n++) { // halfway between the light and the dark side near each spot
      const up = v.map((q, i) => q > m[i] ? 1 : 0), c = box(up, R), hi = box(v.map((q, i) => up[i] * q), R), lo = box(v.map((q, i) => (1 - up[i]) * q), R); s = c.map((k, i) => k > .02 && k < .98 ? (hi[i] / k - lo[i] / (1 - k)) / 2 : 0); m = box(m.map((q, i) => s[i] ? (hi[i] / c[i] + lo[i] / (1 - c[i])) / 2 : q), R >> 2); }
    const mean = s.reduce((a, b) => a + b, 0) / N, z = box(v.map((q, i) => Math.max(-1, Math.min(1, (q - m[i]) / (s[i] + 1)))), Math.max(1, L / 450 | 0)), e = Math.round(Math.min(w, h) * .015);
    const pick = sign => { const on = new Uint8Array(N); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; on[i] = x < e || y < e || x >= w - e || (!front && y >= h - e) || s[i] < mean * .4 || z[i] * sign > 0 ? 1 : 0; }
      const seen = new Uint8Array(N), q = [0]; seen[0] = 1; let n = 0, all = 0; for (let i = 0; i < N; i++) all += on[i]; while (q.length) { const i = q.pop(), x = i % w; n++; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && on[j] && !seen[j]) { seen[j] = 1; q.push(j); } } return { on, seen, held: n / all }; };
    const a = pick(1), b = pick(-1), { on, seen: panel } = (a.held >= b.held) !== !!swap ? a : b; // solid is the side that holds together in one piece
    // light on a plain panel: anything you can reach from the panel without crossing a sharp edge is still panel
    const q = [], lit = new Uint8Array(N); if (plain) for (let i = 0; i < N; i++) if (panel[i] && !wall[i]) q.push(i); while (q.length) { const i = q.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !on[j] && !wall[j]) { on[j] = lit[j] = 1; q.push(j); } }
    if (plain) { const E = Math.min(w, h) * .1, out = i => { const x = i % w, y = (i / w) | 0; return Math.min(x, y, w - 1 - x, h - 1 - y) < E; }; for (let i = 0; i < N; i++) if (lit[i] && out(i)) q.push(i); while (q.length) { const i = q.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !on[j] && g[j] < EDGE && out(j)) { on[j] = lit[j] = 1; q.push(j); } } }
    let rimL = []; for (let i = 0; i < N; i++) if (lit[i]) rimL.push(i); for (let k = 0; k < 7; k++) { const nx = []; for (const i of rimL) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !on[j] && (g[j] < EDGE || g[j] >= g[i])) { on[j] = 1; nx.push(j); } } rimL = nx; } // back up to the crest of the edge
    const seen = new Uint8Array(N); for (let k = 0; k < N; k++) if (!seen[k]) { const c = on[k], l = [k]; let rim = 0, sharp = 0, bx = [w, h, 0, 0]; seen[k] = 1; for (let n = 0; n < l.length; n++) { const i = l[n], x = i % w, y = (i / w) | 0; bx = [Math.min(bx[0], x), Math.min(bx[1], y), Math.max(bx[2], x), Math.max(bx[3], y)]; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N) { if (on[j] !== c) { rim++; sharp += near[i]; } else if (!seen[j]) { seen[j] = 1; l.push(j); } } } const bw = bx[2] - bx[0] + 1, bh = bx[3] - bx[1] + 1, line = !c && l.length < rim * L * .004 && Math.max(bw / w, bh / h) > .3 && (Math.min(bx[0], w - 1 - bx[2]) < w * .07 || Math.min(bx[1], h - 1 - bx[3]) < h * .07); // the thin line where the light meets the frame
      if (line || l.length < N * .0002 || (!c && l.length < rim * .8) || (plain && !c && sharp < rim * .18)) for (const i of l) on[i] = 1 - c; } // crumbs, and soft patches of light
    on.lit = lit; return on;
  };
  // how well a reading's outlines sit on the sharp edges, near each spot and overall
  const REAL = .6, SOFT = .12, strong = box(far(g, R, -1), R), sg = flat ? g : g.map((q, i) => q < SOFT ? 0 : Math.min(1, q / Math.max(.15, strong[i]))), sn = far(sg, 2, -1), e = Math.round(Math.min(w, h) * .015) + 3, inner = i => { const x = i % w, y = (i / w) | 0; return x >= e && y >= e && x < w - e && y < h - e; };
  const judge = on => { const l = new Float32Array(N), p = new Float32Array(N), t = new Float32Array(N), u = new Float32Array(N); for (let i = 0; i < N - w; i++) if (inner(i) && (on[i] !== on[i + 1] || on[i] !== on[i + w])) { l[i] = 1; p[i] = Math.min(1, sn[i] * 1.5); }
    const by = far(l, 3, -1); for (let i = 0; i < N; i++) if (sg[i] > .25 && inner(i)) { t[i] = sg[i]; if (by[i]) u[i] = sg[i]; }
    const F = (p, l, u, t) => { const P = p / (l || 1), Q = u / (t || 1); return 1.25 * P * Q / (.25 * P + Q || 1); }, sum = v => v.reduce((a, b) => a + b, 0), [bp, bl, bu, bt] = [p, l, u, t].map(v => box(v, R));
    return { on, score: F(sum(p), sum(l), sum(u), sum(t)), local: bp.map((q, i) => bl[i] + bt[i] < 1e-4 ? .5 : F(q, bl[i], bu[i], bt[i])) }; };
  const tidy = (on, edge = sn, real = REAL) => { for (const c of [1, 0]) { const seen = new Uint8Array(N); for (let k = 0; k < N; k++) if (!seen[k] && on[k] === c) { const l = [k]; let rim = 0, sharp = 0; seen[k] = 1; for (let n = 0; n < l.length; n++) { const i = l[n], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N) { if (on[j] !== c) { rim++; sharp += edge[i]; } else if (!seen[j]) { seen[j] = 1; l.push(j); } } }
    if (l.length < N * (front ? .0002 : .0004) || (!c && (sharp < rim * real || (!front && l.length < rim * L * .004)))) for (const i of l) on[i] = 1 - c; } } return on; }; // solid crumbs first, so one inside a false hole cannot turn into a hole; then slivers and holes with no real edge round them
  const EDGE = .12, near = far(g, 2, -1), wall = far(g.map(q => q > EDGE ? 1 : 0), 3, -1), ways = { light, blue, warm, panel: other, colour: from((r, g, b) => 255 * (Math.max(r, g, b) - Math.min(r, g, b)) / (Math.max(r, g, b) + 1)) }; for (const [k, v] of [['light', light], ['blue', blue]]) for (const d of [36, 22]) { ways[k + ' shapes ' + d] = top(v, Math.round(L / d)); }
  const steps = t => { const keep = far(g.map(q => q > t ? 1 : 0), 1, -1); return [0, 1, 2].map(c => relight(from((...p) => p[c]), keep, w, h)); }, grey = c => c[0].map((q, i) => .3 * q + .59 * c[1][i] + .11 * c[2][i]);
  if (front) { for (const k in ways) if (!/^light/.test(k)) delete ways[k];
    for (const t of [.08, .16]) { const c = steps(t), v = grey(c), on = Float32Array.from(read(v, Math.round(L / 5))), B = Math.round(L / 8), n = box(on, B), at = c.map(q => { const m = box(q.map((u, i) => u * on[i]), B); return m.map((u, i) => u / (n[i] || 1)); }); // the panel's colour near each spot
      ways['steps ' + t] = v; ways['steps panel ' + t] = v.map((_, i) => -Math.hypot(...c.map((q, j) => q[i] - at[j][i]))); } }
  else ways['steps'] = grey(steps(.12));
  // light trapped between a shape and the frame: split the holes along the sharp edges, and drop a piece much yellower than the pieces near it
  const unglow = on => { const id = new Int32Array(N), ps = [null], T = .2; for (let k = 0; k < N; k++) if (!id[k] && !on[k] && g[k] < T) { const l = [k]; let r = 0, b = 0, X = 0, Y = 0; id[k] = ps.length; for (let n = 0; n < l.length; n++) { const i = l[n], x = i % w; r += data[i * 4]; b += data[i * 4 + 2]; X += x; Y += (i / w) | 0; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !id[j] && !on[j] && g[j] < T) { id[j] = id[k]; l.push(j); } } ps.push({ n: l.length, t: b / (r + 1), x: X / l.length, y: Y / l.length }); }
    const big = ps.filter(p => p && p.n > N * 5e-5), glow = ps.map(p => { if (!p || p.n <= N * 5e-5) return false; const t = big.filter(q => q !== p && Math.hypot(q.x - p.x, q.y - p.y) < L / 9).map(q => q.t).sort((a, b) => a - b); return t.length > 3 && p.t < t[t.length >> 1] - .05; }); if (!glow.some(q => q)) return on;
    let todo = []; for (let i = 0; i < N; i++) if (!id[i] && !on[i]) todo.push(i);
    for (let t = T; t < 1.05; t += .05) for (let more = true; more;) { more = false; const add = []; for (const i of todo) if (g[i] < t) { const x = i % w, j = [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w].find(j => j >= 0 && j < N && id[j]); if (j !== undefined) add.push(i, id[j]); } for (let n = 0; n < add.length; n += 2) { id[add[n]] = add[n + 1]; more = true; } if (more) todo = todo.filter(i => !id[i]); } // each edge pixel joins the piece on its side
    for (let i = 0; i < N; i++) if (glow[id[i]]) on[i] = on.lit[i] = 1; return on; };
  const calm = on => { const by = far(Float32Array.from(on.lit), 4, -1); for (let n = 0; n < 4; n++) { const m = box(on, 2); for (let i = 0; i < N; i++) if (by[i]) on[i] = m[i] > .5 ? 1 : 0; } return on; }; // an outline that light was taken off is rough
  const all = Object.keys(ways).flatMap(k => (front ? [0] : flat ? [1] : [1, 0].slice(['light', 'blue', 'warm', 'colour'].includes(k) ? 0 : 1)).map(p => ({ k: k + (p ? ' plain' : ''), ...judge((q => flat ? calm(unglow(q)) : q)(read(ways[k], k.startsWith('steps') ? Math.round(L / 5) : R, p))) }))), list = [];
  // each area from the readings that fit it best
  if (!flat) {
  const vote = new Float32Array(N), sum = new Float32Array(N); for (const q of all) for (let i = 0; i < N; i++) { const m = q.local[i] ** 10; sum[i] += m; if (q.on[i]) vote[i] += m; }
  const mix = tidy(Uint8Array.from(vote, (q, i) => q >= sum[i] / 2 ? 1 : 0));
  const arch = new Uint8Array(N); if (front) { const open = all.filter(q => q.k.startsWith('steps')).sort((a, b) => b.score - a.score)[0].on, seen = new Uint8Array(N), q = []; for (let x = w >> 2; x < w * .75; x++) { const i = (h - 1) * w + x; if (!open[i]) { seen[i] = 1; q.push(i); } } // the arch opening: whatever hangs behind it is not part of the panel
    while (q.length) { const i = q.pop(), x = i % w; mix[i] = 0; arch[i] = 1; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !open[j] && !seen[j]) { seen[j] = 1; q.push(j); } } }
  if (front) { // a hole with something dark behind it is nearly the colour of the panel: cap the difference from the panel, so the bright holes do not hide the dim ones
    const C = [0, 1, 2].map(c => from((...p) => p[c])), B = Math.round(L / 10), gap = m => { const n = box(m, B), at = C.map(q => box(q.map((u, i) => u * m[i]), B)); return n.map((k, i) => k < .02 ? CAP : Math.min(CAP, Math.hypot(...C.map((q, j) => q[i] - at[j][i] / k)))); }, CAP = 50;
    let on = read(light, R), d = gap(Float32Array.from(on)); for (const n of [22, 22, 30, 30]) { if (n > 22) on = read(d.map(q => -q), R); d = gap(d.map((q, i) => on[i] && q < n ? 1 : 0)); } on = read(d.map(q => -q), R);
    const slope = new Float32Array(N); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; slope[i] = Math.hypot(d[i + 1] - d[i - 1], d[i + w] - d[i - w]); }
    const edge = far(slope, 2, -1), by = far(mix, 3, 1), /* thinner bits are only the rim of a hole already there */ more = tidy(on, edge, 8), add = far(far(more.map((q, i) => by[i] && !q ? 1 : 0), 2, 1), 2, -1), byArch = far(arch, 6, -1), done = new Uint8Array(N);
    for (let k = 0; k < N; k++) if (add[k] && !done[k]) { const l = [k]; let clash = false; done[k] = 1; for (let n = 0; n < l.length; n++) { const i = l[n], x = i % w; if (byArch[i] || i >= N - w * 8) clash = true; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && add[j] && !done[j]) { done[j] = 1; l.push(j); } } if (!clash) for (const i of l) mix[i] = 0; }
    tidy(mix, edge, 8); }
  all.push({ k: 'mix', ...judge(mix), score: 2 }); }
  all.sort((a, b) => b.score - a.score);
  for (const q of all) if (list.every(o => { let n = 0; for (let i = 0; i < N; i++) n += o.on[i] !== q.on[i]; return n > N * .03; })) list.push(q);
  const best = list[nth % list.length];
  const out = new Uint8ClampedArray(N * 4); for (let i = 0; i < N; i++) { out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = best.on[i] ? 0 : 255; out[i * 4 + 3] = 255; } return { data: out, width: w, height: h };
}
// the same areas and taps as a clean jali picture, lined up with the straightened photo
export function readJali(img, swap, kind, nth) {
  const { data, width: w, height: h } = flatten(img, swap, kind, nth), P = 8, W = w + 2 * P, H = h + 2 * P, d = new Uint8ClampedArray(W * H * 4).fill(255); // a white rim, so the frame is read as part of the jali
  for (let y = 0; y < h; y++) d.set(data.subarray(y * w * 4, (y + 1) * w * 4), ((y + P) * W + P) * 4);
  const r = readPicture({ data: d, width: W, height: H }, true); if (!r) return null; r.X0 -= P; r.Y0 -= P; r.lines = false; guess(r); return r;
}
// one good half copied over the other, for a design that is the same on both sides
export function copyHalf({ data, width: w, height: h }, toRight) {
  const o = new Uint8ClampedArray(data); for (let y = 0; y < h; y++) for (let x = 0; x < w >> 1; x++) { const a = (y * w + x) * 4, b = (y * w + w - 1 - x) * 4; for (let c = 0; c < 4; c++) toRight ? o[b + c] = data[a + c] : o[a + c] = data[b + c]; }
  return { data: o, width: w, height: h };
}
// closed lines in real mm for a CNC: R12, which every CAD and CAM program opens
export function toDxf({ poly, holes }, width) {
  const n = v => (v * width).toFixed(3), loop = (l, layer) => `0\nPOLYLINE\n8\n${layer}\n66\n1\n10\n0\n20\n0\n30\n0\n70\n1\n` + l.map(([x, y]) => `0\nVERTEX\n8\n${layer}\n10\n${n(x)}\n20\n${n(y)}\n30\n0\n`).join('') + `0\nSEQEND\n8\n${layer}\n`;
  const lay = (k, c) => `0\nLAYER\n2\n${k}\n70\n0\n62\n${c}\n6\nCONTINUOUS\n`, top = Math.max(...poly.map(p => p[1]));
  return `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$EXTMIN\n10\n0\n20\n0\n30\n0\n9\n$EXTMAX\n10\n${n(1)}\n20\n${n(top)}\n30\n0\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLTYPE\n70\n1\n0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid line\n72\n65\n73\n0\n40\n0\n0\nENDTAB\n0\nTABLE\n2\nLAYER\n70\n2\n${lay('OUTLINE', 7)}${lay('CUTS', 1)}0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${loop(poly, 'OUTLINE')}${holes.map(h => loop(h, 'CUTS')).join('')}0\nENDSEC\n0\nEOF\n`;
}
