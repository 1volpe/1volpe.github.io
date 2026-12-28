(function () {
  const link = document.querySelector('.field'), cv = link.querySelector('canvas');
  const data = JSON.parse(document.getElementById('dotdata').textContent);
  const f = DotField.make(cv, data, {
    reach: 3.2,
    avoid: () => [...document.querySelectorAll('.logo svg,nav span,.low a,.low span')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return e.tagName === 'svg' ? e.getBoundingClientRect() : g.getBoundingClientRect(); }),
    // edge to edge; on a phone it fills the width and most of the height
    fit(W, H, d) { const s = W >= H ? Math.max(W / d.w, H / d.h) : Math.max(W / d.w, H * .66 / d.h); return { s, x: (W - d.w * s) / 2, y: (H - d.h * s) / 2 }; }
  });
  f.open();
  if (document.fonts) document.fonts.ready.then(() => dispatchEvent(new Event('resize')));
  let met = false, went = false, down = null;
  addEventListener('pointermove', e => { met = true; f.stroke(e.clientX, e.clientY); }, { passive: true });
  addEventListener('pointerdown', e => { met = true; down = [e.clientX, e.clientY]; f.lift(); f.stroke(e.clientX, e.clientY); }, { passive: true });
  document.addEventListener('pointerleave', f.lift);

  // Until someone touches it, a slow invisible hand shows what the dots do.
  if (!f.still) {
    const t0 = performance.now() + 1100;
    (function hand(now) {
      if (met || went) { f.lift(); return; }
      if (now > t0) { const t = (now - t0) / 1000; f.stroke(f.w * (.5 + .36 * Math.sin(t * .9)), f.h * (.5 + .24 * Math.sin(t * 1.45 + .6))); }
      requestAnimationFrame(hand);
    })(performance.now());
  }

  function go(x, y, href) {
    if (went) return; went = true; document.body.classList.add('in');
    f.enter(x, y, c => { document.documentElement.style.background = c; location.href = href + '#da-' + c.slice(1); });
  }
  const plain = e => e.button || e.metaKey || e.ctrlKey || e.shiftKey;
  document.querySelectorAll('.field,.enter').forEach(a => a.addEventListener('click', e => {
    if (plain(e)) return; e.preventDefault();
    // a finger that was drawing did not mean to enter
    if (down && e.detail && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 12) return;
    const key = !e.detail || a !== link;
    go(key ? f.w / 2 : e.clientX, key ? f.h / 2 : e.clientY, a.getAttribute('href'));
  }));
  addEventListener('pageshow', e => { if (!e.persisted) return; went = false; document.body.classList.remove('in'); document.documentElement.style.background = ''; f.reset(); });
})();
