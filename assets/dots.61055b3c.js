// One engine for every dot drawing.
// Plain data: equal white dots that take a random palette colour when touched.
// Data with sizes (s) and bands (b): every dot has its own size, colours run in bands from the edge inwards, and touch turns dots white.
window.DotField = (function () {
  const PAL = ['#ff2a1f', '#ffe600', '#2f5bff', '#5bff1a'];
  const RGB = PAL.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WHITE = [255, 255, 255];
  const HOLD = 900, FADE = 1400, TAU = Math.PI * 2;
  const pick = () => Math.random() * PAL.length | 0;
  const BAND = [2, 0, 1];                             // edge, middle, inside: blue, red, yellow

  function make(canvas, data, opt) {
    const N = data.p.length / 2, P = data.pitch, A = data.p;
    const own = !!data.b, RR = new Float32Array(N), home = i => own ? BAND[data.b[i]] : -1;
    const X = new Float32Array(N), Y = new Float32Array(N), T = new Float64Array(N), C = new Int8Array(N).fill(-1);
    const top = canvas, ctx = top.getContext('2d');
    const base = document.createElement('canvas'), bx = base.getContext('2d');   // resting white dots, drawn once
    let S, R, cell, W, H, dpr, hash, hot = new Set(), raf = 0, box, zoom = null, born = 0;

    function size() {
      W = top.clientWidth; H = top.clientHeight; if (!W || !H) return;
      dpr = Math.min(devicePixelRatio || 1, 2);
      top.width = base.width = Math.round(W * dpr); top.height = base.height = Math.round(H * dpr);
      const f = opt.fit(W, H, data); S = f.s; cell = P * S; R = cell * (opt.radius || .34);
      const fat = W < 760 ? 1.2 : 1.08; for (let i = 0; i < N; i++) RR[i] = own ? Math.max(.45, data.s[i] * S * fat) : R;
      hash = new Map(); const keep = opt.avoid ? opt.avoid() : [];   // dots step aside for the words
      for (let i = 0; i < N; i++) {
        X[i] = f.x + A[2 * i] * S; Y[i] = f.y + A[2 * i + 1] * S;
        if (keep.some(r => X[i] > r.left - R - 3 && X[i] < r.right + R + 3 && Y[i] > r.top - R - 1 && Y[i] < r.bottom + R + 1)) { X[i] = -1e4; continue; }
        const k = (X[i] / cell | 0) + ',' + (Y[i] / cell | 0);
        (hash.get(k) || hash.set(k, []).get(k)).push(i);
      }
      rest(1); wake();
    }
    // grow: 0..1 opening wave from the middle
    function rest(grow) {
      bx.setTransform(dpr, 0, 0, dpr, 0, 0); bx.clearRect(0, 0, W, H);
      const far = Math.hypot(W, H) / 2;
      for (let g = own ? 0 : -1; g < (own ? 3 : 0); g++) {
      bx.fillStyle = own ? PAL[BAND[g]] : '#fff'; bx.beginPath();
      for (let i = 0; i < N; i++) {
        if (own && +data.b[i] !== g) continue;
        let r = RR[i];
        if (grow < 1) { const d = Math.hypot(X[i] - W / 2, Y[i] - H / 2) / far; r = RR[i] * Math.max(0, Math.min(1, (grow * 1.5 - d) / .5)); if (r <= 0) continue; }
        bx.moveTo(X[i] + r, Y[i]); bx.arc(X[i], Y[i], r, 0, TAU);
      }
      bx.fill(); }
    }
    function wake() { if (!raf) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0;
      if (zoom) return dive(now);
      let more = false;
      if (born) { const t = Math.min(1, (now - born) / 1000); rest(1 - Math.pow(1 - t, 3)); if (t < 1) more = true; else born = 0; }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, top.width, top.height); ctx.drawImage(base, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      hot.forEach(i => {
        const age = now - T[i], k = age < HOLD ? 0 : (age - HOLD) / FADE;
        if (k >= 1) { hot.delete(i); C[i] = -1; return; }
        const from = own ? WHITE : RGB[C[i]], to = own ? RGB[home(i)] : WHITE, m = Math.max(0, k);
        ctx.fillStyle = `rgb(${from.map((v, j) => v + (to[j] - v) * m | 0)})`;
        ctx.beginPath(); ctx.arc(X[i], Y[i], RR[i] + .4, 0, TAU); ctx.fill();
      });
      if (more || hot.size) wake();
    }
    function touch(x, y, reach) {
      const rad = cell * (reach || 3), n = Math.ceil(reach || 3) + 1, gx = x / cell | 0, gy = y / cell | 0, now = performance.now();
      for (let v = gy - n; v <= gy + n; v++) for (let u = gx - n; u <= gx + n; u++) {
        const l = hash.get(u + ',' + v); if (!l) continue;
        for (const i of l) {
          if ((X[i] - x) ** 2 + (Y[i] - y) ** 2 > rad * rad) continue;
          if (C[i] < 0 || now - T[i] > HOLD) C[i] = pick();
          T[i] = now; hot.add(i);
        }
      }
      wake();
    }
    // Colours every dot along the way, so a fast pointer leaves no gaps.
    let lx = null, ly = null;
    function stroke(x, y) {
      if (lx === null) { lx = x; ly = y; }
      const n = Math.min(40, Math.ceil(Math.hypot(x - lx, y - ly) / (cell * 2)) || 1);
      for (let i = 1; i <= n; i++) touch(lx + (x - lx) * i / n, ly + (y - ly) * i / n, opt.reach);
      lx = x; ly = y;
    }
    function enter(x, y, done) {
      if (zoom) return;
      let b = 0, bd = Infinity;
      for (let i = 0; i < N; i++) { const d = (X[i] - x) ** 2 + (Y[i] - y) ** 2; if (d < bd) { bd = d; b = i; } }
      if (own) for (let i = 0, n = b; i < N; i++) if (RR[i] > RR[b] && Math.hypot(X[i] - X[n], Y[i] - Y[n]) < cell * 1.6) b = i;   // of the few under the pointer, the biggest
      if (C[b] < 0) C[b] = pick();
      if (still) return done();
      zoom = { i: b, t: performance.now(), max: Math.hypot(W, H) / 2 / RR[b] * 1.15, done }; born = 0; wake();
    }
    // Fly into the picked dot. The dot is a hole: the next page is already behind it and shows through as it grows.
    function dive(now) {
      const t = Math.min(1, (now - zoom.t) / 1250), e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      const z = Math.exp(e * Math.log(zoom.max)), m = 1 - Math.pow(1 - Math.min(1, t * 1.35), 3), i0 = zoom.i, r0 = RR[i0] * z;
      const px = X[i0] + (W / 2 - X[i0]) * m, py = Y[i0] + (H / 2 - Y[i0]) * m;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      const groups = PAL.map(() => []), white = [];
      for (let i = 0; i < N; i++) {
        if (i === i0) continue;
        const x = px + (X[i] - X[i0]) * z, y = py + (Y[i] - Y[i0]) * z;
        const r = RR[i] * z; if (x < -r || y < -r || x > W + r || y > H + r) continue;
        const c = own ? (hot.has(i) ? -1 : home(i)) : C[i];
        (c < 0 ? white : groups[c]).push(x, y, r);
      }
      const put = (l, c) => { if (!l.length) return; ctx.fillStyle = c; ctx.beginPath(); for (let j = 0; j < l.length; j += 3) { ctx.moveTo(l[j] + l[j + 2], l[j + 1]); ctx.arc(l[j], l[j + 1], l[j + 2], 0, TAU); } ctx.fill(); };
      put(white, '#fff'); groups.forEach((g, k) => put(g, PAL[k]));
      ctx.globalCompositeOperation = 'destination-out'; put([px, py, r0], '#000'); ctx.globalCompositeOperation = 'source-over';
      const tint = 1 - Math.min(1, t / .6); if (tint > 0) { ctx.globalAlpha = tint; put([px, py, r0], own ? '#fff' : PAL[C[i0]]); ctx.globalAlpha = 1; }
      if (t < 1) return wake();
      zoom.done();
    }
    function reset() { zoom = null; hot.clear(); C.fill(-1); lx = null; rest(1); wake(); }
    function open() { if (!still) { born = performance.now(); rest(0); wake(); } }
    addEventListener('resize', size); size();
    return { stroke, enter, reset, open, lift() { lx = null; }, get w() { return W; }, get h() { return H; }, still };
  }
  return { make, PAL, pick, still };
})();
