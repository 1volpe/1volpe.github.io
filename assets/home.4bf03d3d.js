// Home. Moving over the drawing lights its dots white. Dragging makes it grow: the stroke becomes a new limb made
// of the same dots, small and blue at the edge, red further in, yellow at the core. A plain click flies into the dot.
(function () {
  const $ = s => document.querySelector(s), link = $('.field'), cv = link.querySelector('canvas'), ctx = cv.getContext('2d');
  const base = document.createElement('canvas'), bx = base.getContext('2d');
  const data = JSON.parse($('#dotdata').textContent), TAU = Math.PI * 2, KEY = 'disegno-1';
  const INK = [[47, 91, 255], [255, 42, 31], [255, 230, 0]], css = c => `rgb(${c})`;    // edge, middle, core
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = !matchMedia('(hover:hover) and (pointer:fine)').matches;
  const HOLD = 700, FADE = 1300, POP = 260, CELL = 20;

  /* every place a dot can be: the drawing itself, then a matching grid over the empty black around it */
  const px = [], py = [], n0 = data.s.length, near = new Map(), key = (x, y) => (Math.floor(x / CELL) + 500) * 4096 + Math.floor(y / CELL) + 500;
  const add = (x, y) => { const k = key(x, y), i = px.length; px.push(x); py.push(y); (near.get(k) || near.set(k, []).get(k)).push(i); };
  const around = (x, y, r, f) => { for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((y - r) / CELL); b <= Math.floor((y + r) / CELL); b++) { const l = near.get((a + 500) * 4096 + b + 500); if (l) for (const i of l) { const d = Math.hypot(px[i] - x, py[i] - y); if (d <= r) f(i, d); } } };
  for (let i = 0; i < n0; i++) add(data.p[2 * i], data.p[2 * i + 1]);
  const free = [];
  for (let j = -60; j < 200; j++) for (let i = -40; i < 260; i++) {
    const x = i * 9.7 - j * 2.4, y = j * 9.3 + i * .9; if (x < -120 || x > 1660 || y < -520 || y > 1720) continue;
    let ok = true; around(x, y, 7.6, () => { ok = false; }); if (ok) free.push(x, y);
  }
  for (let i = 0; i < free.length; i += 2) add(free[i], free[i + 1]);
  const N = px.length, X = new Float32Array(N), Y = new Float32Array(N), hide = new Uint8Array(N), jit = new Float32Array(N);
  for (let i = 0; i < N; i++) { const v = Math.sin(i * 12.9898) * 43758.5453; jit[i] = .86 + .28 * (v - Math.floor(v)); }
  const room = new Float32Array(N);                                // where dots sit close together they stay small enough not to touch
  for (let i = 0; i < N; i++) { let m = 12; around(px[i], py[i], 12, (k, d) => { if (k !== i && d < m) m = d; }); room[i] = m * .47; }
  let ink = new Uint8Array(N);                                     // what the visitor added, 0 to 255 per place
  const band = i => Math.max(i < n0 ? +data.b[i] : 0, ink[i] > 158 ? 2 : ink[i] > 84 ? 1 : 0);
  const rad = i => { const own = i < n0 ? data.s[i] : 0, v = ink[i] / 255; return Math.max(own, v ? Math.min(room[i], (.7 + 4.1 * v) * jit[i]) : 0); };

  let W, H, S, ox, oy, fat, dpr, raf = 0, born = 0, zoom = null;
  const hot = new Map();                                           // place -> [when lit, radius it grows from]
  const R = i => hide[i] ? 0 : Math.max(rad(i) && .45, rad(i) * S * fat);

  function layout() {
    W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = base.width = Math.round(W * dpr); cv.height = base.height = Math.round(H * dpr);
    S = W >= H ? Math.max(W / data.w, H / data.h) : Math.max(W / data.w, H * .66 / data.h); ox = (W - data.w * S) / 2; oy = (H - data.h * S) / 2; fat = W < 760 ? 1.2 : 1.08;
    const keep = [...document.querySelectorAll('.logo svg,nav span,.foot .adapt,.make>*:not([hidden])')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return (e.tagName === 'svg' ? e : g).getBoundingClientRect(); });
    for (let i = 0; i < N; i++) {
      X[i] = ox + px[i] * S; Y[i] = oy + py[i] * S;
      hide[i] = keep.some(k => X[i] > k.left - 7 && X[i] < k.right + 7 && Y[i] > k.top - 4 && Y[i] < k.bottom + 4) ? 1 : 0;   // dots step aside for the words
    }
    rest(1); wake();
  }
  function paint(c, grow) {
    const far = Math.hypot(W, H) / 2, l = [[], [], []];
    for (let i = 0; i < N; i++) if (i < n0 || ink[i]) l[band(i)].push(i);
    l.forEach((g, b) => {
      c.fillStyle = css(INK[b]); c.beginPath();
      for (const i of g) { let r = R(i); if (grow < 1) r *= Math.max(0, Math.min(1, (grow * 1.5 - Math.hypot(X[i] - W / 2, Y[i] - H / 2) / far) / .5)); if (r > 0) { c.moveTo(X[i] + r, Y[i]); c.arc(X[i], Y[i], r, 0, TAU); } }
      c.fill();
    });
  }
  function rest(grow) { bx.setTransform(dpr, 0, 0, dpr, 0, 0); bx.clearRect(0, 0, W, H); paint(bx, grow); }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; if (zoom) return dive(now);
    let more = false;
    if (born) { const t = Math.min(1, (now - born) / 1000); rest(1 - Math.pow(1 - t, 3)); if (t < 1) more = true; else born = 0; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hot.forEach(([t, from], i) => {
      const age = now - t, k = Math.max(0, (age - HOLD) / FADE), to = R(i), p = Math.max(0, Math.min(1, age / POP)), r = from + (to - from) * (1 - Math.pow(1 - p, 3)), c = INK[band(i)];
      if (k >= 1) { hot.delete(i); if (to) { bx.fillStyle = css(c); bx.beginPath(); bx.arc(X[i], Y[i], to, 0, TAU); bx.fill(); } }
      if (r > 0) { ctx.fillStyle = k >= 1 ? css(c) : `rgb(${c.map(v => 255 + (v - 255) * k | 0)})`; ctx.beginPath(); ctx.arc(X[i], Y[i], r + (from === to ? .4 : 0), 0, TAU); ctx.fill(); }
    });
    if (more || hot.size) wake();
  }

  /* hover: light up what is there */
  function light(x, y) { const now = performance.now(); around((x - ox) / S, (y - oy) / S, 31, i => { if (i < n0 || ink[i]) hot.set(i, [now, R(i)]); }); wake(); }
  let lx = null, ly = null;
  function trail(x, y) {
    if (lx === null) { lx = x; ly = y; }
    const n = Math.min(40, Math.ceil(Math.hypot(x - lx, y - ly) / (18 * S)) || 1);
    for (let i = 1; i <= n; i++) light(lx + (x - lx) * i / n, ly + (y - ly) * i / n);
    lx = x; ly = y;
  }

  /* drag: grow a limb. Slow strokes are thick, quick ones thin, and each begins at a point */
  let pen = null; const past = [];
  function dab(x, y, w) {
    const now = performance.now(), r = w * (touch ? 52 : 46);
    around((x - ox) / S, (y - oy) / S, r, (i, d) => {
      const v = Math.round(255 * (1 - d / r) * Math.min(1, .55 + w * .5)); if (v < 10 || v <= ink[i]) return;
      const from = R(i); ink[i] = v; const h = hot.get(i); hot.set(i, [h && now - h[0] < POP ? h[0] : now, h && now - h[0] < POP ? h[1] : from]);
    });
  }
  function draw(e) {
    const dt = Math.max(1, e.timeStamp - pen.t), dx = e.clientX - pen.x, dy = e.clientY - pen.y, len = Math.hypot(dx, dy); if (!len) return;
    const quick = Math.min(1, len / dt / 2.6), goal = (1.15 - .75 * quick) * (e.pointerType === 'pen' ? .5 + e.pressure : 1), n = Math.ceil(len / (7 * S));
    for (let i = 1; i <= n; i++) { pen.w += (goal - pen.w) * .07; dab(pen.x + dx * i / n, pen.y + dy * i / n, pen.w); }
    pen.x = e.clientX; pen.y = e.clientY; pen.t = e.timeStamp; wake();
  }
  link.addEventListener('dragstart', e => e.preventDefault());
  link.addEventListener('pointerdown', e => {
    met = true; if (e.button || zoom || !e.isPrimary) return;
    pen = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, w: .22, on: false }; try { link.setPointerCapture(e.pointerId); } catch (_) {}
  });
  link.addEventListener('pointermove', e => {
    if (!e.isPrimary || zoom) return; met = true;
    if (!pen) return trail(e.clientX, e.clientY);
    if (!pen.on) { if (Math.hypot(e.clientX - pen.x0, e.clientY - pen.y0) < 7) return; pen.on = true; past.push(ink.slice()); if (past.length > 30) past.shift(); }
    (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(draw);
  });
  let drew = -1e4;
  const lift = () => { if (pen && pen.on) { drew = performance.now(); keep(); bar(); } pen = null; lx = null; };
  link.addEventListener('pointerup', lift); link.addEventListener('pointercancel', lift); link.addEventListener('pointerleave', () => { if (!pen) lx = null; });

  /* the visitor's drawing stays in their browser */
  function keep() { try { const o = []; for (let i = 0; i < N; i++) if (ink[i]) o.push(i, ink[i]); o.length ? localStorage.setItem(KEY, JSON.stringify(o)) : localStorage.removeItem(KEY); } catch (e) {} }
  try { const o = JSON.parse(localStorage.getItem(KEY)) || []; for (let j = 0; j < o.length; j += 2) if (o[j] < N) ink[o[j]] = o[j + 1]; } catch (e) {}
  const has = () => ink.some(v => v), hint = $('.make p'), undo = $('.undo'), tools = [undo, $('.wipe'), $('.save'), $('.go')];
  hint.textContent = touch ? 'Disegna col dito, tocca per entrare' : 'Trascina per disegnare, clicca per entrare';
  function bar() { const h = has(); if (hint.hidden === h && tools[1].hidden === !h && undo.hidden === !past.length) return; hint.hidden = h; tools.forEach(b => { b.hidden = !h; }); undo.hidden = !past.length; layout(); }
  const set = v => { ink = v; hot.clear(); keep(); hint.hidden = !has(); bar(); rest(1); wake(); };
  undo.addEventListener('click', () => { if (past.length) set(past.pop()); });
  $('.wipe').addEventListener('click', () => { past.push(ink); set(new Uint8Array(N)); });
  $('.save').addEventListener('click', () => {
    const c = document.createElement('canvas'), g = c.getContext('2d'), k = Math.max(2, 2400 / Math.max(W, H)), h = hide.slice(); c.width = W * k; c.height = H * k;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); hide.fill(0); paint(g, 1); hide.set(h);
    c.toBlob(async b => {
      const f = new File([b], '1volpe-il-tuo-disegno.png', { type: 'image/png' });
      if (touch && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
  });

  /* click: fly into the dot. It is a hole, and the works page is already behind it */
  function peek() {
    if ($('.behind') || still) return;
    const f = document.createElement('iframe'); f.className = 'behind'; f.src = link.getAttribute('href'); f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); document.body.prepend(f);
  }
  function enter(x, y, href) {
    if (zoom) return; peek(); let b = 0, bd = Infinity;
    const shown = i => (i < n0 || ink[i]) && R(i) > 0;
    for (let i = 0; i < N; i++) if (shown(i)) { const d = Math.hypot(X[i] - x, Y[i] - y); if (d < bd) { bd = d; b = i; } }
    const c = b; for (let i = 0; i < N; i++) if (shown(i) && R(i) > R(b) && Math.hypot(X[i] - X[c], Y[i] - Y[c]) < 15 * S) b = i;   // of the few under the pointer, the biggest
    document.body.classList.add('in'); born = 0;
    zoom = { i: b, t: performance.now(), max: Math.hypot(W, H) / 2 / R(b) * 1.15, href }; wake();
  }
  function dive(now) {
    const t = Math.min(1, (now - zoom.t) / 1250), e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, z = Math.exp(e * Math.log(zoom.max)), m = 1 - Math.pow(1 - Math.min(1, t * 1.35), 3), c = zoom.i;
    const cx = X[c] + (W / 2 - X[c]) * m, cy = Y[c] + (H / 2 - Y[c]) * m, r0 = R(c) * z, l = [[], [], [], []];
    for (let i = 0; i < N; i++) {
      if (i === c || i >= n0 && !ink[i]) continue;
      const x = cx + (X[i] - X[c]) * z, y = cy + (Y[i] - Y[c]) * z, r = R(i) * z;
      if (r && x > -r && y > -r && x < W + r && y < H + r) l[hot.has(i) ? 3 : band(i)].push(x, y, r);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const disc = (a, f) => { ctx.fillStyle = f; ctx.beginPath(); for (let j = 0; j < a.length; j += 3) { ctx.moveTo(a[j] + a[j + 2], a[j + 1]); ctx.arc(a[j], a[j + 1], a[j + 2], 0, TAU); } ctx.fill(); };
    l.forEach((a, b) => disc(a, b === 3 ? '#fff' : css(INK[b])));
    ctx.globalCompositeOperation = 'destination-out'; disc([cx, cy, r0], '#000'); ctx.globalCompositeOperation = 'source-over';
    const tint = 1 - t / .6; if (tint > 0) { ctx.globalAlpha = tint; disc([cx, cy, r0], '#fff'); ctx.globalAlpha = 1; }
    if (t < 1) return wake(); location.href = zoom.href;
  }
  document.querySelectorAll('.field,.bar nav a:first-child,.go').forEach(a => a.addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (a === link && performance.now() - drew < 400) return e.preventDefault();            // that was a stroke, not a click
    if (still) { if (a !== link) location.href = link.href; return; }
    e.preventDefault(); const at = a === link && e.detail; enter(at ? e.clientX : W / 2, at ? e.clientY : H / 2, link.getAttribute('href'));
  }));

  /* until someone moves, a slow invisible hand lights the dots */
  let met = false; const t0 = performance.now() + 1100;
  if (!still) (function hand(now) {
    if (met || zoom) { lx = null; return; }
    if (now > t0) { const t = (now - t0) / 1000; trail(W * (.5 + .36 * Math.sin(t * .9)), H * (.5 + .24 * Math.sin(t * 1.45 + .6))); }
    requestAnimationFrame(hand);
  })(performance.now());

  addEventListener('pageshow', e => { if (!e.persisted) return; zoom = null; hot.clear(); document.body.classList.remove('in'); rest(1); wake(); });
  addEventListener('resize', layout);
  layout(); bar(); if (document.fonts) document.fonts.ready.then(layout);
  if (!still) { born = performance.now(); rest(0); wake(); }
  addEventListener('load', () => setTimeout(peek, 1200));
})();
