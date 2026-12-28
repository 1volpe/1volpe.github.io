// Home: the drawing twinkles by itself. A round window over it shows the portfolio waiting behind and says "Entra";
// it follows the pointer, and a click flies through it.
(function () {
  const link = document.querySelector('.field'), cv = link.querySelector('canvas'), ctx = cv.getContext('2d');
  const data = JSON.parse(document.getElementById('dotdata').textContent), N = data.s.length, TAU = Math.PI * 2;
  const INK = ['#2f5bff', '#ff2a1f', '#ffe600'];                 // bands: edge, middle, inside
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const X = new Float32Array(N), Y = new Float32Array(N), R = new Float32Array(N), PH = new Float32Array(N), SP = new Float32Array(N);
  const bands = [[], [], []];
  for (let i = 0; i < N; i++) { bands[data.b[i]].push(i); PH[i] = Math.random() * TAU; SP[i] = 1.4 + Math.random() * 1.8; }
  let W, H, dpr, born = 0, raf = 0, dive = null, on = true;
  const lens = { x: 0, y: 0, tx: 0, ty: 0, r: 0, tr: 0, size: 0, free: true };

  function layout() {
    W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    // edge to edge; on a phone it fills the width and most of the height
    const s = W >= H ? Math.max(W / data.w, H / data.h) : Math.max(W / data.w, H * .66 / data.h), ox = (W - data.w * s) / 2, oy = (H - data.h * s) / 2, fat = W < 760 ? 1.2 : 1.08;
    // dots step aside for the words
    const keep = [...document.querySelectorAll('.logo svg,nav span,.foot .adapt')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return (e.tagName === 'svg' ? e : g).getBoundingClientRect(); });
    for (let i = 0; i < N; i++) {
      X[i] = ox + data.p[2 * i] * s; Y[i] = oy + data.p[2 * i + 1] * s; R[i] = Math.max(.45, data.s[i] * s * fat);
      if (keep.some(k => X[i] > k.left - 7 && X[i] < k.right + 7 && Y[i] > k.top - 4 && Y[i] < k.bottom + 4)) R[i] = 0;
    }
    lens.size = Math.max(46, Math.min(74, W * .05)); lens.tr = lens.size;
    if (lens.free) { lens.x = lens.tx = W / 2; lens.y = lens.ty = H / 2; }
    wake();
  }
  const ease = v => v * v * (3 - 2 * v), clamp = v => Math.max(0, Math.min(1, v));

  // How lit dot i is, 0 black to 1 full. Soft patches wander over the drawing; inside them each dot blinks at its own pace.
  function lit(i, t) {
    if (still) return 1;
    const x = X[i] / W * 9, y = Y[i] / W * 9;
    const patch = Math.sin(x * 1.1 + t * .55) + Math.sin(y * 1.5 - t * .43 + x * .4) + Math.sin((x - y) * .8 + t * .31);
    return 1 - ease(clamp((patch + .5) / 1.6)) * ease(.5 + .5 * Math.sin(t * SP[i] + PH[i]));
  }
  function wake() { if (!raf && on) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; const t = now / 1000;
    let z = 1, cx = lens.x, cy = lens.y, px = cx, py = cy, r, shade = .45, word = 1, k = 0;
    if (dive) {                                                    // everything grows around the window, which slides to the middle
      k = Math.min(1, (now - dive.t) / 1150); const e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, m = 1 - Math.pow(1 - k, 3);
      z = Math.exp(e * Math.log(dive.max)); px = cx + (W / 2 - cx) * m; py = cy + (H / 2 - cy) * m;
      r = dive.r * z; shade *= 1 - clamp(k * 1.8); word = 1 - clamp(k * 5);
    } else {
      const f = still ? 1 : .2; lens.x += (lens.tx - lens.x) * f; lens.y += (lens.ty - lens.y) * f; lens.r += (lens.tr - lens.r) * (still ? 1 : .16);
      px = cx = lens.x; py = cy = lens.y; r = lens.r * (still || !lens.free ? 1 : 1 + .06 * Math.sin(t * 2.4));
    }
    const grow = still ? 1 : clamp((now - born) / 1000), wave = 1 - Math.pow(1 - grow, 3), far = Math.hypot(W, H) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    bands.forEach((l, b) => {
      ctx.fillStyle = INK[b]; ctx.beginPath();
      for (const i of l) {
        const x = px + (X[i] - cx) * z, y = py + (Y[i] - cy) * z; let q = R[i] * z;
        if (!q || x < -q || y < -q || x > W + q || y > H + q) continue;
        q *= lit(i, t); if (grow < 1) q *= clamp((wave * 1.5 - Math.hypot(X[i] - W / 2, Y[i] - H / 2) / far) / .5);
        if (q < .2) continue;
        ctx.moveTo(x + q, y); ctx.arc(x, y, q, 0, TAU);
      }
      ctx.fill();
    });
    if (r > .5) {
      ctx.beginPath(); ctx.arc(px, py, r, 0, TAU);
      ctx.globalCompositeOperation = 'destination-out'; ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      if (shade > 0) { ctx.fillStyle = `rgb(0 0 0/${shade})`; ctx.fill(); }
      if (word > 0) {
        ctx.globalAlpha = word * clamp(r / lens.size * 2 - 1); ctx.strokeStyle = ctx.fillStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.font = '700 17px "Inter Tight",Arial,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Entra', px, py + 1); ctx.globalAlpha = 1;
      }
    }
    if (dive && k === 1) { location.href = dive.href; on = false; return; }
    if (!still || Math.abs(lens.r - lens.tr) > .5) wake();
  }

  // The works page waits behind the drawing, so the window opens onto the real thing.
  function peek() {
    if (document.querySelector('.behind')) return;
    const f = document.createElement('iframe'); f.className = 'behind'; f.src = link.getAttribute('href'); f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); document.body.prepend(f);
  }
  const words = e => e.target.closest && e.target.closest('.bar a,.foot a');
  if (fine) {
    document.documentElement.classList.add('lens');
    addEventListener('pointermove', e => {
      if (dive) return; lens.free = false; lens.tx = e.clientX; lens.ty = e.clientY; lens.tr = words(e) ? 0 : lens.size; wake();   // out of the way over the menu
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { if (dive) return; lens.free = true; lens.tx = W / 2; lens.ty = H / 2; lens.tr = lens.size; wake(); });
  }
  document.querySelectorAll('.field,.bar nav a:first-child').forEach(a => a.addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || still) return;
    e.preventDefault(); if (dive) return;
    document.body.classList.add('in'); const r = Math.max(24, lens.r);
    dive = { t: performance.now(), r, max: Math.hypot(W, H) / 2 / r * 1.06, href: a.getAttribute('href') }; wake();
  }));
  document.addEventListener('visibilitychange', () => { on = !document.hidden; wake(); });
  addEventListener('pageshow', e => { if (!e.persisted) return; dive = null; on = true; document.body.classList.remove('in'); wake(); });
  addEventListener('resize', layout);
  if (document.fonts) document.fonts.ready.then(layout);
  born = performance.now(); layout();
  if (document.readyState === 'complete') peek(); else addEventListener('load', peek);
})();
