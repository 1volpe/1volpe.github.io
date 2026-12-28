// Home. The drawing is a field of dot sizes (dots.json) read on one even grid, so every dot is the same distance from the
// next. Moving over it lights the dots white. Dragging adds a limb on that same grid: blue at the edge, red further in,
// yellow at the core. A plain click goes in: the polaroid drops away and the works page fades in. The polaroid opens to take the visitor's picture and signature.
(function () {
  const $ = s => document.querySelector(s), link = $('.field'), cv = link.querySelector('canvas'), ctx = cv.getContext('2d');
  const base = document.createElement('canvas'), bx = base.getContext('2d'), body = document.body;
  const data = JSON.parse($('#dotdata').textContent), TAU = Math.PI * 2, CELL = 5, DW = data.w * CELL, DH = data.h * CELL, PITCH = 12.6;
  const INK = [[47, 91, 255], [255, 42, 31], [255, 230, 0]], css = c => `rgb(${c})`;    // edge, middle, core
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = !matchMedia('(hover:hover) and (pointer:fine)').matches;
  const HOLD = 700, FADE = 1300, POP = 260;

  const field = new Float32Array(data.w * data.h);                 // dot radius, as a share of the grid step
  { const s = atob(data.f); for (let i = 0; i < field.length; i++) { const c = s.charCodeAt(i >> 1); field[i] = (i & 1 ? c & 15 : c >> 4) / 15 * .52; } }
  const read = (x, y, step) => {                                   // average over one grid step around the point
    let sum = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const i = Math.floor((x + a * step / 5) / CELL), j = Math.floor((y + b * step / 5) / CELL); if (i >= 0 && j >= 0 && i < data.w && j < data.h) sum += field[j * data.w + i]; }
    return sum / 9;
  };

  const strokes = [];                                              // the visitor's, as [x, y, half width] in drawing units, so they fit any screen. Reloading starts over
  let W, H, S, G, ox, oy, dpr, cols, rows, N = 0, X, Y, own, ink, hide, tone, raf = 0, born = 0, leaving = false;
  const hot = new Map();                                           // dot -> [when lit, radius it grows from]
  const size = i => Math.max(own[i], ink[i]);
  const R = i => { const v = size(i); return hide[i] || !v ? 0 : Math.max(.5, Math.min(.46, v * 1.14) * G); };

  function layout() {
    W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = base.width = Math.round(W * dpr); cv.height = base.height = Math.round(H * dpr);
    const top = W <= 760 ? 58 : 20, low = top, side = W <= 760 ? -12 : 24;
    S = Math.min((W - side * 2) / DW, (H - top - low) / DH);
    G = Math.max(4 * dpr, Math.round(PITCH * S * dpr)) / dpr;      // whole pixels, or the rows would beat
    const snap = v => Math.round(v * dpr) / dpr; ox = snap((W - DW * S) / 2); oy = snap(top + (H - top - low - DH * S) / 2);
    const x0 = (ox + G / 2) % G - G, y0 = (oy + G / 2) % G - G; cols = Math.ceil(W / G) + 2; rows = Math.ceil(H / G) + 2; N = cols * rows;
    X = new Float32Array(N); Y = new Float32Array(N); own = new Float32Array(N); ink = new Float32Array(N); hide = new Uint8Array(N); tone = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      X[i] = x0 + (i % cols) * G; Y[i] = y0 + Math.floor(i / cols) * G;
      const v = read((X[i] - ox) / S, (Y[i] - oy) / S, G / S); own[i] = v > .085 ? v : 0;
    }
    hot.clear(); aside(); trace(); rest(1); place(); wake();
  }
  function aside() {                                               // dots step aside for the words
    const words = [...document.querySelectorAll('.logo svg,nav span,.foot .adapt')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return (e.tagName === 'svg' ? e : g).getBoundingClientRect(); }).filter(k => k.width);
    for (let i = 0; i < N; i++) hide[i] = words.some(k => X[i] > k.left - 8 && X[i] < k.right + 8 && Y[i] > k.top - 5 && Y[i] < k.bottom + 5) ? 1 : 0;
  }
  /* strokes onto the grid */
  function dab(p) {
    const r = p[2] * S, x = ox + p[0] * S, y = oy + p[1] * S, a0 = Math.max(0, Math.ceil((x - r - X[0]) / G)), a1 = Math.min(cols - 1, Math.floor((x + r - X[0]) / G)), b0 = Math.max(0, Math.ceil((y - r - Y[0]) / G)), b1 = Math.min(rows - 1, Math.floor((y + r - Y[0]) / G));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const i = b * cols + a, d = 1 - Math.hypot(X[i] - x, Y[i] - y) / r; if (d > 0) ink[i] = Math.max(ink[i], .13 + .31 * Math.pow(d, .75)); }
  }
  const NEAR = []; for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) if (a || b) NEAR.push([a, b, Math.hypot(a, b)]); NEAR.sort((p, q) => p[2] - q[2]);
  function shade() {                                               // colour by how far the nearest empty place is
    for (let i = 0; i < N; i++) {
      if (!size(i)) continue; const c = i % cols, r = (i / cols) | 0; let d = 9;
      for (const [a, b, l] of NEAR) { const u = c + a, v = r + b; if (u >= 0 && v >= 0 && u < cols && v < rows && !size(v * cols + u)) { d = l; break; } }
      tone[i] = d < 1.2 ? 0 : d < 2.9 ? 1 : 2;
    }
  }
  function trace() { ink.fill(0); strokes.forEach(s => s.forEach(dab)); shade(); }
  function change(f) {                                             // run f, and let every dot it altered pop
    const was = new Float32Array(N), old = tone.slice(), now = performance.now(); for (let i = 0; i < N; i++) was[i] = R(i);
    f(); for (let i = 0; i < N; i++) { const r = R(i); if (r && (Math.abs(r - was[i]) > .01 || tone[i] !== old[i])) { const h = hot.get(i); hot.set(i, h && now - h[0] < POP ? h : [now, was[i]]); } }
  }

  function paint(c, grow, all) {
    const far = Math.hypot(W, H) / 2, l = [[], [], []];
    for (let i = 0; i < N; i++) if (size(i) && (all || !hot.has(i))) l[tone[i]].push(i);
    l.forEach((g, b) => {
      c.fillStyle = css(INK[b]); c.beginPath();
      for (const i of g) { let r = R(i); if (grow < 1) r *= Math.max(0, Math.min(1, (grow * 1.5 - Math.hypot(X[i] - W / 2, Y[i] - H / 2) / far) / .5)); if (r > 0) { c.moveTo(X[i] + r, Y[i]); c.arc(X[i], Y[i], r, 0, TAU); } }
      c.fill();
    });
  }
  function rest(grow) { bx.setTransform(dpr, 0, 0, dpr, 0, 0); bx.clearRect(0, 0, W, H); paint(bx, grow); }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    let more = false;
    if (born) { const t = Math.min(1, (now - born) / 1000); rest(1 - Math.pow(1 - t, 3)); if (t < 1) more = true; else born = 0; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hot.forEach(([t, from], i) => {
      const age = now - t, k = Math.max(0, (age - HOLD) / FADE), to = R(i), p = Math.max(0, Math.min(1, age / POP)), r = from + (to - from) * (1 - Math.pow(1 - p, 3)), c = INK[tone[i]];
      if (k >= 1) { hot.delete(i); if (to) { bx.fillStyle = css(c); bx.beginPath(); bx.arc(X[i], Y[i], to, 0, TAU); bx.fill(); } }
      if (r > 0) { ctx.fillStyle = k >= 1 ? css(c) : `rgb(${c.map(v => 255 + (v - 255) * k | 0)})`; ctx.beginPath(); ctx.arc(X[i], Y[i], r + (from === to ? .3 : 0), 0, TAU); ctx.fill(); }
    });
    if (more || hot.size) wake();
  }

  /* hover: light up what is there */
  function light(x, y) {
    const now = performance.now(), r = Math.max(15, 34 * S), a0 = Math.max(0, Math.ceil((x - r - X[0]) / G)), a1 = Math.min(cols - 1, Math.floor((x + r - X[0]) / G)), b0 = Math.max(0, Math.ceil((y - r - Y[0]) / G)), b1 = Math.min(rows - 1, Math.floor((y + r - Y[0]) / G));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const i = b * cols + a; if (size(i) && Math.hypot(X[i] - x, Y[i] - y) <= r) hot.set(i, [now, R(i)]); }
    wake();
  }
  let lx = null, ly = null;
  function trail(x, y) {
    if (lx === null) { lx = x; ly = y; }
    const n = Math.min(40, Math.ceil(Math.hypot(x - lx, y - ly) / 10) || 1);
    for (let i = 1; i <= n; i++) light(lx + (x - lx) * i / n, ly + (y - ly) * i / n);
    lx = x; ly = y;
  }

  /* drag: grow a limb. Slow strokes are thick, quick ones thin, and both ends come to a point */
  let pen = null, line = null, drew = -1e4, met = false;
  function draw(e) {
    const dt = Math.max(1, e.timeStamp - pen.t), dx = e.clientX - pen.x, dy = e.clientY - pen.y, len = Math.hypot(dx, dy); if (!len) return;
    const quick = Math.min(1, len / dt / 2.6), goal = (1.1 - .7 * quick) * (e.pointerType === 'pen' ? .5 + e.pressure : 1), n = Math.ceil(len / (6 * S)), wide = Math.max(44, 13 / S);
    for (let i = 1; i <= n; i++) { pen.w += (goal - pen.w) * .06; const p = [(pen.x + dx * i / n - ox) / S, (pen.y + dy * i / n - oy) / S, pen.w * wide].map(v => Math.round(v * 10) / 10); line.push(p); dab(p); }
    pen.x = e.clientX; pen.y = e.clientY; pen.t = e.timeStamp;
  }
  link.addEventListener('dragstart', e => e.preventDefault());
  link.addEventListener('pointerdown', e => {
    met = true; if (e.button || leaving || sign || shown || !e.isPrimary) return;
    pen = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, w: .16, on: false }; try { link.setPointerCapture(e.pointerId); } catch (_) {}
  });
  link.addEventListener('pointermove', e => {
    if (!e.isPrimary || leaving || sign || shown) return; met = true;
    if (!pen) return trail(e.clientX, e.clientY);
    if (!pen.on) { if (Math.hypot(e.clientX - pen.x0, e.clientY - pen.y0) < 7) return; pen.on = true; line = []; strokes.push(line); }
    const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; change(() => { (all.length ? all : [e]).forEach(draw); shade(); }); wake();
  });
  const lift = () => {
    if (pen && pen.on) {
      drew = performance.now(); let far = 0, tail = 0; for (const p of line) tail += p[2]; tail = Math.min(130, tail / line.length * 5);
      for (let i = line.length - 1; i > 0 && far < tail; i--) { line[i][2] = Math.round(line[i][2] * (.12 + .88 * Math.sqrt(far / tail)) * 10) / 10; far += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); }
      change(trace); rest(1); wake();
    }
    pen = null; lx = null;
  };
  link.addEventListener('pointerup', lift); link.addEventListener('pointercancel', lift); link.addEventListener('pointerleave', () => { if (!pen) lx = null; });

  /* the polaroid: drag it around, click it to bring it closer, then change its picture and sign it. Nothing leaves the browser unless the visitor adds it to the collection */
  const pola = $('.pola'), pic = $('.pic img'), sig = $('.sig'), pick = $('.pola input'), signing = $('.signing'), PW = 112, PH = 139;
  let sign = false;
  function loose(el, w, h, tilt, spot, free) {                     // something lying on the drawing that can be moved around
    let grab = null, dropped = -1e4; const o = { at: [0, 0] };
    o.put = (x, y, t) => { el.style.setProperty('--x', x - w / 2 + 'px'); el.style.setProperty('--y', y - h / 2 + 'px'); el.style.transform = t; };
    o.rest = () => {                                               // spot is a share of the window; near the edges it stays whole
      const s = W <= 760 ? .95 : Math.max(1.25, Math.min(1.9, H * .205 / w)), a = w * s / 2 + 14, b = h * s / 2 + 14; o.at = [Math.max(a, Math.min(W - a, W * spot[0])), Math.max(b, Math.min(H - b, H * spot[1]))]; o.put(o.at[0], o.at[1], `rotate(${tilt}deg) scale(${s})`);
    };
    o.glide = () => { el.classList.add('ease'); setTimeout(() => el.classList.remove('ease'), 550); };
    o.moved = () => performance.now() - dropped < 300;
    el.addEventListener('pointerdown', e => { met = true; if (e.button || leaving || !free()) return; grab = { x: e.clientX, y: e.clientY, cx: o.at[0], cy: o.at[1], on: false }; });
    el.addEventListener('pointermove', e => {
      if (!grab) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y;
      if (!grab.on) { if (Math.hypot(dx, dy) < 6) return; grab.on = true; el.classList.add('drag'); el.setPointerCapture(e.pointerId); }
      spot = [(grab.cx + dx) / W, (grab.cy + dy) / H]; o.rest();
    });
    const drop = () => { if (grab && grab.on) { dropped = performance.now(); spot = [o.at[0] / W, o.at[1] / H]; el.classList.remove('drag'); } grab = null; };
    el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop); el.addEventListener('pointerleave', () => { if (grab && !grab.on) grab = null; });
    return o;
  }
  const card = loose(pola, PW, PH, 5, innerWidth <= 760 ? [.8, .78] : [.89, .4], () => !sign), glide = card.glide, moved = card.moved;
  function place() {
    if (sign) { const k = Math.min(W * .9 / PW, H * .72 / PH, 4.4); card.put(W / 2, H / 2 - 16, `scale(${k})`); signing.style.top = H / 2 - 16 + PH * k / 2 + 4 + 'px'; } else card.rest();
    spin();
  }
  $('.pic').addEventListener('click', () => { if (sign) pick.click(); else if (!moved()) open(); });
  async function photo(file) {
    if (!file || !/^image\//.test(file.type)) return;
    const im = new Image(), url = URL.createObjectURL(file); im.src = url;
    try { await im.decode(); } catch (e) { say.textContent = 'Questa immagine non si apre. Prova con un JPG o un PNG.'; return; } finally { URL.revokeObjectURL(url); }
    const c = document.createElement('canvas'), n = 760, k = Math.max(n / im.naturalWidth, n / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; c.width = c.height = n;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.drawImage(im, (n - w) / 2, (n - h) / 2, w, h); pic.src = c.toDataURL('image/jpeg', .9); mine();
  }
  pick.addEventListener('change', () => { photo(pick.files[0]); pick.value = ''; });

  /* opened: the card comes closer and its white strip takes the pen */
  const label = () => { $('.pic').setAttribute('aria-label', sign ? 'Cambia foto' : 'Apri la polaroid'); };
  function open() { sign = true; body.classList.add('sign'); signing.hidden = false; label(); glide(); place(); }
  function close() { if (!sign) return; sign = false; body.classList.remove('sign'); signing.hidden = true; nib.classList.remove('on'); label(); glide(); place(); }

  /* the pen follows the hand with a little weight. Moving fast it lifts to a hair, slowing down it presses and widens, and it leaves the paper with a flick */
  const paper = sig.querySelector('canvas'), pc = paper.getContext('2d'), nib = $('.nib'), K = paper.width / PW, THIN = .4, FULL = 3.3;
  let q = null, ring = 18, sheet = null; pc.lineCap = 'round'; pc.strokeStyle = pc.fillStyle = '#000';
  const spotOn = e => [(e.clientX - sheet.left) / sheet.width * PW, (e.clientY - sheet.top) / sheet.height * 34];
  function hold(x, y, w) {                                         // the ring around the tip, as wide as the line
    ring += (w * sheet.width / PW + 7 - ring) * .35; nib.style.width = nib.style.height = ring + 'px'; nib.style.transform = `translate(${x - ring / 2}px,${y - ring / 2}px)`;
  }
  const seg = (a, b, w) => { pc.lineWidth = w * K; pc.beginPath(); pc.moveTo(a[0] * K, a[1] * K); pc.lineTo(b[0] * K, b[1] * K); pc.stroke(); };
  function step(to, t) {                                           // one step of the pen towards the hand
    const dt = Math.min(40, t - q.t); if (dt <= 0) return; q.t = t;
    const k = 1 - Math.exp(-dt / 17), p = [q.p[0] + (to[0] - q.p[0]) * k, q.p[1] + (to[1] - q.p[1]) * k], d = Math.hypot(p[0] - q.p[0], p[1] - q.p[1]);
    q.v += (d / dt - q.v) * (1 - Math.exp(-dt / 28)); q.vx += ((p[0] - q.p[0]) / dt - q.vx) * .3;
    const goal = q.end ? 0 : THIN + (FULL - THIN) * Math.exp(-q.v / .085), w = q.w + (goal - q.w) * (1 - Math.exp(-dt / (goal > q.w ? 60 : 32)));
    const m = [(q.p[0] + p[0]) / 2, (q.p[1] + p[1]) / 2], n = Math.max(1, Math.ceil(d / .5)); let a = q.m;
    for (let i = 1; i <= n; i++) { const u = i / n, b = [0, 1].map(j => (1 - u) ** 2 * q.m[j] + 2 * u * (1 - u) * q.p[j] + u * u * m[j]); seg(a, b, q.w + (w - q.w) * u); a = b; }
    q.m = m; q.p = p; q.w = w;
  }
  function write(now) {
    if (!q) return; if (now - q.t > 9) step(q.to, now);
    hold(sheet.left + q.p[0] / PW * sheet.width, sheet.top + q.p[1] / 34 * sheet.height, q.w);
    if (q.end && now - q.end > 90) q = null; else requestAnimationFrame(write);
  }
  const over = e => e.pointerType !== 'touch' || !!q;
  sig.addEventListener('click', () => { if (!sign && !moved()) open(); });
  sig.addEventListener('pointerdown', e => {
    if (!sign || e.button || !e.isPrimary) return; sheet = paper.getBoundingClientRect(); sig.setPointerCapture(e.pointerId);
    const p = spotOn(e), idle = !q; q = { p, m: p, to: p, t: e.timeStamp, w: .7, v: .03, vx: 0, end: 0 }; seg(p, p, .9); signed = true; mine(); nib.classList.add('on'); if (idle) requestAnimationFrame(write);
  });
  sig.addEventListener('pointermove', e => {
    if (!sign || !e.isPrimary) return;
    if (!q || q.end) { sheet = paper.getBoundingClientRect(); nib.classList.toggle('on', over(e)); hold(e.clientX, e.clientY, FULL * .7); return; }
    const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (l.length ? l : [e]).forEach(o => { q.to = spotOn(o); step(q.to, o.timeStamp); });
  });
  const raise = e => { if (q && !q.end) { q.end = performance.now(); q.to = [q.to[0] + q.vx * 40, q.to[1]]; if (e.pointerType === 'touch') nib.classList.remove('on'); } };
  sig.addEventListener('pointerup', raise); sig.addEventListener('pointercancel', raise); sig.addEventListener('pointerleave', () => { if (!q || q.end) nib.classList.remove('on'); });
  $('.clean').addEventListener('click', () => { q = null; signed = false; pc.clearRect(0, 0, paper.width, paper.height); mine(); });

  /* the collection: photo, signature and paper become one picture. Marco approves it before anyone sees it */
  const hang = $('.hang'), say = signing.firstElementChild, first = pic.src, store = { project: pola.dataset.project, host: pola.dataset.host || 'https://firestore.googleapis.com' };
  let sure = false, signed = false;
  function mine() { say.textContent = ''; if (!hang) return; sure = false; hang.textContent = 'Aggiungi alla raccolta'; hang.hidden = !signed && pic.src === first; }
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  async function flat() {
    const [bg, gloss] = await Promise.all([image('img/carta.webp'), image('img/lucido.webp')]), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 560; c.height = 695; g.scale(5, 5);
    g.drawImage(bg, 0, 0, PW, PH); g.drawImage(pic, 7, 7, 98, 98); g.drawImage(gloss, 7, 7, 98, 98); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = .5; g.strokeRect(7.25, 7.25, 97.5, 97.5); g.drawImage(paper, 0, 105, PW, 34);
    let out, k = .84; do { out = c.toDataURL('image/jpeg', k); k -= .1; } while (out.length > 190000 && k > .2); return out;
  }
  if (hang) hang.addEventListener('click', async () => {
    if (!sure) { sure = true; say.textContent = 'Sarà visibile a tutti, dopo l’ok di Marco.'; hang.textContent = 'Conferma'; return; }
    hang.hidden = true; say.textContent = 'La sto inviando.';
    try {
      const id = [...crypto.getRandomValues(new Uint8Array(20))].map(v => 'abcdefghijklmnopqrstuvwxyz234567'[v & 31]).join(''), db = `projects/${store.project}/databases/(default)/documents`;
      const r = await fetch(`${store.host}/v1/${db}:commit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [{ update: { name: `${db}/polaroid/${id}`, fields: { img: { stringValue: await flat() }, ok: { booleanValue: false } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] }) });
      if (!r.ok) throw 0; say.textContent = 'Inviata. Entra nella raccolta appena Marco la approva.';
    } catch (e) { mine(); say.textContent = 'Non è partita. Riprova.'; }
  });
  $('.done').addEventListener('click', () => { close(); sig.focus({ preventScroll: true }); });
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  /* the CD. Nothing is loaded from Spotify until it is opened. The play button is Spotify's own, because playback started
     from outside it gives previews even to people who are signed in */
  const cd = $('.cd'), deck = $('.deck'), list = cd.dataset.list;
  let shown = false, played = false, shell = false, asked = false;
  const lay = (x, y, d, a) => [['--x', x + 'px'], ['--y', y + 'px'], ['--d', d + 'px'], ['--a', a + 'deg']].forEach(([k, v]) => cd.style.setProperty(k, v));
  function spin() {
    if (shown) {
      const tall = W <= 760, q = Math.min(352, W * .84, H - 230), h = list ? q : q * .8, all = h + 100, up = list && tall ? q * .3 : 0, top = Math.max(up + 12, (H - all + up) / 2), left = (W - q) / 2 + (list && !tall ? q * .175 : 0);
      deck.style.setProperty('--q', q + 'px'); deck.style.transform = `translate(${left}px,${top}px)`; $('.sleeve').style.height = h + 'px';
      const f = $('.sleeve iframe'); if (f) f.style.height = f.style.width = q + 'px';
      return list ? tall ? lay(W / 2, top + q * .17, q * .94, 200) : lay(left + q * .12, top + q / 2, q * .94, 120) : lay(W / 2, top + h / 2 - 8, h * .94, 120);
    }
    const small = W <= 760, d = shell ? small ? 76 : 120 : small ? 132 : Math.min(250, H * .27); lay(shell ? d * -.24 : small ? d * .06 : 0, shell ? H - (small ? 110 : 150) : small ? H * .78 : H / 2, d, 0);
  }
  function load() {
    if (asked || !list) return; asked = true; const slot = $('.sleeve div'), q = parseFloat(deck.style.getPropertyValue('--q'));
    const plain = () => { const a = document.createElement('a'); a.href = list; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Apri la playlist su Spotify'; $('.sleeve').replaceChildren(a); };
    window.onSpotifyIframeApiReady = api => api.createController(slot, { url: list, width: q, height: q }, c => {
      spin(); c.addListener('playback_update', e => { const on = !e.data.isPaused; cd.classList.toggle('play', on); if (on) { played = true; body.classList.add('tune'); } });
    });
    const s = document.createElement('script'); s.src = 'https://open.spotify.com/embed/iframe-api/v1'; s.async = true; s.onerror = plain; body.append(s);
  }
  function show(on) { if (shown === on) return; shown = on; body.classList.toggle('disc', on); deck.inert = !on; spin(); if (on) load(); }
  cd.addEventListener('click', () => { if (!sign) show(!shown); });
  addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
  $('.tip').addEventListener('submit', e => {                      // a suggestion travels by mail; if no mail program answers, Instagram is offered
    e.preventDefault(); const mail = $('.foot a[href^=mailto]').href, lost = $('.lost'), song = e.target.q.value.trim(); if (!song) return; lost.textContent = '';
    let gone = false; const off = () => { gone = true; }; addEventListener('blur', off, { once: true });
    location.href = `${mail}?subject=${encodeURIComponent('Un pezzo per te')}&body=${encodeURIComponent(song)}`;
    setTimeout(() => { removeEventListener('blur', off); if (gone) return e.target.reset(); const a = document.createElement('a'); a.href = $('.foot a[href*=instagram]').href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Instagram'; lost.append('La mail non si è aperta? Mandamelo su ', a, '.'); }, 1500);
  });

  /* click: the works page is already loaded behind the home. The fade itself is in style.css */
  let ready = null, page = null; const here = location.pathname, title = document.title;
  function peek(href) {
    if (ready && !href || still && !played) return; const f = page || document.createElement('iframe'), was = f.src, to = new URL(href || link.getAttribute('href'), location).href; if (was === to) return;
    ready = new Promise(ok => { f.addEventListener('load', () => ok(true), { once: true }); }); f.className = 'behind'; f.src = to; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
    if (!page) { page = f; f.addEventListener('load', inside); body.prepend(f); }
  }
  async function enter(href) {
    if (leaving) return; leaving = true; peek(played ? href : ''); const go = () => { location.href = href; };
    if (!await Promise.race([ready, new Promise(no => setTimeout(no, played ? 4000 : 900))])) return go();       // slow connection: no show, just go
    let doc = null; try { doc = played && page.contentDocument; } catch (e) {}
    body.classList.add('in'); if (doc) { shell = true; spin(); }
    setTimeout(doc ? () => { history.pushState({ in: 1 }, '', href); settle(true); inside(); } : go, still ? 0 : 880);
  }
  function settle(on) {                                            // swap between the home and the works opened inside it
    shell = on; leaving = false; body.classList.remove('in'); body.classList.toggle('shell', on); $('main').inert = on; page.tabIndex = on ? 0 : -1; on ? page.removeAttribute('aria-hidden') : page.setAttribute('aria-hidden', 'true');
    if (!on) { document.title = title; hot.clear(); rest(1); wake(); } spin();
  }
  function inside() {                                              // each page opened there: keep address and title right, and handle its links home and out
    if (!shell || leaving) return; const w = page.contentWindow, d = w.document; if (d.hooked) return; d.hooked = true; page.title = document.title = d.title;
    if (w.location.pathname !== location.pathname) history.replaceState({ in: 1 }, '', w.location.pathname + w.location.hash);
    d.addEventListener('click', e => {
      if (shown) { e.preventDefault(); e.stopPropagation(); return show(false); }
      const a = e.target.closest && e.target.closest('a[href]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (/^http/.test(a.protocol) && a.origin !== location.origin) { a.target = '_blank'; a.rel = 'noopener'; }
      else if (a.origin === location.origin && a.pathname.replace(/index\.html$/, '') === here.replace(/index\.html$/, '')) { e.preventDefault(); e.stopPropagation(); history.pushState(null, '', here); settle(false); }
    }, true);
    d.addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
  }
  addEventListener('popstate', () => {
    const home = location.pathname === here; if (!page || home === !shell) return; settle(!home); if (!home) inside();
  });
  document.querySelectorAll('.field,.bar nav a,.pinsto').forEach(a => a.addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (a === link && performance.now() - drew < 400) return e.preventDefault();            // that was a stroke, not a click
    if (a === link && (sign || shown)) { e.preventDefault(); close(); return show(false); }  // a click outside puts things back
    const first = a === link || a.getAttribute('href') === link.getAttribute('href'); if (!played && (still || !first)) return;
    e.preventDefault(); close(); show(false); enter(a.getAttribute('href'));
  }));

  /* until someone moves, a slow invisible hand lights the dots */
  const t0 = performance.now() + 1100;
  if (!still) (function hand(now) {
    if (met || leaving) { lx = null; return; }
    if (now > t0) { const t = (now - t0) / 1000; trail(W / 2 + DW * S * .4 * Math.sin(t * .9), oy + DH * S * (.5 + .36 * Math.sin(t * 1.45 + .6))); }
    requestAnimationFrame(hand);
  })(performance.now());

  addEventListener('pageshow', e => { if (!e.persisted) return; leaving = false; hot.clear(); body.classList.remove('in'); place(); rest(1); wake(); });
  addEventListener('resize', layout);
  try { ['disegno-1', 'disegno-2', 'polaroid', 'foto', 'firma'].forEach(k => localStorage.removeItem(k)); } catch (e) {}    // left by earlier versions
  layout(); if (document.fonts) document.fonts.ready.then(layout);
  if (!still) { born = performance.now(); rest(0); wake(); }
  addEventListener('load', () => setTimeout(peek, 500));
})();
