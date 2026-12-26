// Keeps the original photo everywhere except where the AI really changed something.
window.StudioBlend = (() => {
  const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  // area to send: the found box plus breathing room, so new edges can match their surroundings
  function area(box, W, H) {
    let [l, t, r, b] = [box[0] * W / 1000, box[1] * H / 1000, box[2] * W / 1000, box[3] * H / 1000];
    const p = Math.max((r - l) * .18, (b - t) * .18, Math.min(W, H) * .06); l -= p; r += p; t -= p; b += p;
    // very long or thin areas come back distorted, so grow the short side
    const grow = (a, z, need, max) => { const add = (need - (z - a)) / 2; a -= add; z += add; if (a < 0) { z -= a; a = 0; } if (z > max) { a -= z - max; z = max; } return [Math.max(0, a), Math.min(max, z)]; };
    l = Math.max(0, l); t = Math.max(0, t); r = Math.min(W, r); b = Math.min(H, b);
    if ((r - l) / (b - t) > 1.6) [t, b] = grow(t, b, (r - l) / 1.6, H); if ((b - t) / (r - l) > 1.6) [l, r] = grow(l, r, (b - t) / 1.6, W);
    l = Math.round(l); t = Math.round(t); const w = Math.round(r) - l, h = Math.round(b) - t, k = w / h;
    return { x: l, y: t, w, h, size: k > 1.15 ? 'wide' : k < .87 ? 'tall' : 'square' };
  }
  function blur(a, w, h, r) { const o = new Float32Array(a.length), t = new Float32Array(a.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const q = x + k; if (q >= 0 && q < w) { s += a[y * w + q]; n++; } } t[y * w + x] = s / n; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const q = y + k; if (q >= 0 && q < h) { s += t[q * w + x]; n++; } } o[y * w + x] = s / n; } return o; }
  function blend(photo, made, a, box) {
    const W = photo.width, H = photo.height, S = 200, mw = a.w >= a.h ? S : Math.max(24, Math.round(S * a.w / a.h)), mh = a.w >= a.h ? Math.max(24, Math.round(S * a.h / a.w)) : S;
    const px = (src, ...r) => { const c = cv(mw, mh), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, ...r, 0, 0, mw, mh); return g.getImageData(0, 0, mw, mh).data; };
    const A = px(photo, a.x, a.y, a.w, a.h), B = px(made, 0, 0, made.width, made.height), N = mw * mh;
    // cancel an overall colour shift, measured outside the found box
    const bx = [(box[0] * W / 1000 - a.x) / a.w * mw, (box[1] * H / 1000 - a.y) / a.h * mh, (box[2] * W / 1000 - a.x) / a.w * mw, (box[3] * H / 1000 - a.y) / a.h * mh], off = [0, 0, 0]; let n = 0;
    const inside = (x, y) => x >= bx[0] && x <= bx[2] && y >= bx[1] && y <= bx[3];
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (!inside(x, y)) { const i = (y * mw + x) * 4; for (let k = 0; k < 3; k++) off[k] += A[i + k] - B[i + k]; n++; }
    for (let k = 0; k < 3; k++) off[k] = n > N * .05 ? Math.max(-25, Math.min(25, off[k] / n)) : 0;
    let d = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let k = 0; k < 3; k++) s += Math.abs(A[i * 4 + k] - B[i * 4 + k] - off[k]); d[i] = s / 3; }
    d = blur(d, mw, mh, 2); let m = new Float32Array(N), sum = 0; const reach = Math.max(4, S * .05);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const i = y * mw + x, out = Math.max(bx[0] - x, x - bx[2], bx[1] - y, y - bx[3], 0), near = Math.max(0, 1 - out / reach); m[i] = Math.min(1, Math.max(0, (d[i] - 7) / 7)) * near; sum += m[i]; }
    if (sum < N * .004) return null; // nothing visibly changed
    m = blur(m.map((_, i) => { let v = 0; const x = i % mw, y = (i / mw) | 0; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) if (x + p >= 0 && x + p < mw && y + q >= 0 && y + q < mh) v = Math.max(v, m[(y + q) * mw + x + p]); return v; }), mw, mh, 2);
    const mk = cv(mw, mh), g = mk.getContext('2d'), im = g.createImageData(mw, mh);
    for (let i = 0; i < N; i++) { const x = i % mw, y = (i / mw) | 0; // fade out at the crop's own edge unless that is the photo's edge
      const e = Math.min(a.x ? x : 99, a.y ? y : 99, a.x + a.w < W ? mw - 1 - x : 99, a.y + a.h < H ? mh - 1 - y : 99); im.data[i * 4 + 3] = 255 * m[i] * Math.min(1, e / 5); }
    g.putImageData(im, 0, 0);
    const lay = cv(a.w, a.h), q = lay.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(made, 0, 0, a.w, a.h);
    if (off.some(v => Math.abs(v) > 1)) { const D = q.getImageData(0, 0, a.w, a.h); for (let i = 0; i < D.data.length; i += 4) for (let k = 0; k < 3; k++) D.data[i + k] += off[k]; q.putImageData(D, 0, 0); }
    q.globalCompositeOperation = 'destination-in'; q.drawImage(mk, 0, 0, a.w, a.h);
    const c = cv(W, H), z = c.getContext('2d'); z.drawImage(photo, 0, 0); z.drawImage(lay, a.x, a.y); return c;
  }
  return { area, blend };
})();
