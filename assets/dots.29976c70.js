// The 1V logo in dots: equal white dots that take a random palette colour when touched, then fade back.
window.DotField = (function () {
  const PAL = [[255, 42, 31], [255, 230, 0], [47, 91, 255], [91, 255, 26]], HOLD = 900, FADE = 1400, TAU = Math.PI * 2;

  function make(canvas, data, opt) {
    const N = data.p.length / 2, X = new Float32Array(N), Y = new Float32Array(N), T = new Float64Array(N), C = new Int8Array(N).fill(-1);
    const ctx = canvas.getContext('2d'), base = document.createElement('canvas'), hot = new Set();
    let W, H, R, cell, dpr, raf = 0, lx = null, ly = null;

    function size() {
      W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
      dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = base.width = Math.round(W * dpr); canvas.height = base.height = Math.round(H * dpr);
      const s = W / data.w; cell = data.pitch * s; R = cell * opt.radius;
      const b = base.getContext('2d'); b.scale(dpr, dpr); b.fillStyle = '#fff'; b.beginPath();
      for (let i = 0; i < N; i++) { X[i] = data.p[2 * i] * s; Y[i] = data.p[2 * i + 1] * s; b.moveTo(X[i] + R, Y[i]); b.arc(X[i], Y[i], R, 0, TAU); }
      b.fill(); wake();
    }
    function wake() { if (!raf) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(base, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      hot.forEach(i => {
        const k = Math.max(0, (now - T[i] - HOLD) / FADE);
        if (k >= 1) { hot.delete(i); C[i] = -1; return; }
        ctx.fillStyle = `rgb(${PAL[C[i]].map(v => v + (255 - v) * k | 0)})`;
        ctx.beginPath(); ctx.arc(X[i], Y[i], R + .4, 0, TAU); ctx.fill();
      });
      if (hot.size) wake();
    }
    function touch(x, y) {
      const now = performance.now(), d = (cell * opt.reach) ** 2;
      for (let i = 0; i < N; i++) {
        if ((X[i] - x) ** 2 + (Y[i] - y) ** 2 > d) continue;
        if (C[i] < 0 || now - T[i] > HOLD) C[i] = Math.random() * PAL.length | 0;
        T[i] = now; hot.add(i);
      }
      wake();
    }
    // every dot along the way, so a fast pointer leaves no gaps
    function stroke(x, y) {
      if (lx === null) { lx = x; ly = y; }
      const n = Math.min(40, Math.ceil(Math.hypot(x - lx, y - ly) / (cell * 2)) || 1);
      for (let i = 1; i <= n; i++) touch(lx + (x - lx) * i / n, ly + (y - ly) * i / n);
      lx = x; ly = y;
    }
    addEventListener('resize', size); size();
    return { stroke, lift() { lx = null; } };
  }
  return { make };
})();
