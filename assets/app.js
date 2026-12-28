(function () {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PAL = ['green', 'pink', 'cyan', 'violet', 'yellow'].map(c => `var(--${c})`);
  let last = -1;
  const colour = () => { let i; do i = Math.random() * PAL.length | 0; while (i === last); last = i; return PAL[i]; };

  /* videos play only while on screen */
  const seen = 'IntersectionObserver' in window && new IntersectionObserver(l => l.forEach(e => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()), { rootMargin: '100px' });
  $$('.gal video').forEach(v => { if (!still && seen) seen.observe(v); });

  /* words over pictures: invert them, unless white or black reads better on what is underneath */
  const cx = Object.assign(document.createElement('canvas'), { width: 48, height: 10 }).getContext('2d', { willReadFrequently: true });
  const lin = v => Math.pow(v / 255, 2.2), lum = (r, g, b) => .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b);
  const ink = el => {
    const b = el.getBoundingClientRect(); if (!b.width) return;
    cx.fillStyle = '#000'; cx.fillRect(0, 0, 48, 10); const kx = 48 / b.width, ky = 10 / b.height;
    try {
      (el.closest('.tile') ? $$('img', el.closest('.tile')).filter(m => !m.classList.contains('scrub') || m.closest('.live')) : $$('.tile>img:first-child,.shot img,.shot video,.next img,.panel img')).forEach(m => {
        const r = m.getBoundingClientRect(), w = m.naturalWidth || m.videoWidth, h = m.naturalHeight || m.videoHeight;
        if (!w || r.bottom < b.top || r.top > b.bottom || r.right < b.left || r.left > b.right) return;
        const s = Math.max(r.width / w, r.height / h), sw = r.width / s, sh = r.height / s;
        cx.drawImage(m, (w - sw) / 2, (h - sh) / 2, sw, sh, (r.left - b.left) * kx, (r.top - b.top) * ky, r.width * kx, r.height * ky);
      });
      const d = cx.getImageData(0, 0, 48, 10).data; let inv = 0, wh = 0, bl = 0;
      for (let i = 0; i < d.length; i += 4) {           // count the spots where each ink falls under a 3:1 contrast
        const l = lum(d[i], d[i + 1], d[i + 2]) + .05, n = lum(255 - d[i], 255 - d[i + 1], 255 - d[i + 2]) + .05;
        if (Math.max(l, n) / Math.min(l, n) < 3) inv++; if (1.05 / l < 3) wh++; if (l / .05 < 3) bl++;
      }
      const best = Math.min(wh, bl); if (inv > best + 24) el.dataset.ink = wh <= bl ? 'white' : 'black'; else delete el.dataset.ink;
    } catch (e) { delete el.dataset.ink; }
  };
  const bars = $$('.bar .adapt'); let due = 0;
  const words = $$('.say,.text p,.facts dt,.facts dd,.rows b,.rows a>span,.tile .cap,.all,.contact,blockquote');
  const reink = () => { if (!due) due = setTimeout(() => {
    due = 0; const flat = innerWidth <= 760;
    const near = words.filter(e => flat || !e.classList.contains('cap')).map(e => e.getBoundingClientRect()).filter(r => r.height && r.top < 50 && r.bottom > 0);
    bars.forEach(b => { const r = b.getBoundingClientRect(); if (near.some(n => n.left < r.right + 10 && n.right > r.left - 10)) b.dataset.ink = 'page'; else ink(b); });
  }, 60); };
  ['scroll', 'resize', 'load', 'filtered'].forEach(n => addEventListener(n, reink, { passive: true, capture: true })); reink();

  /* filters: words of the sentence */
  const say = $('.say[data-filter]');
  if (say) {
    const btn = $$('button', say), all = $('.all'), num = $('.num', say), live = $('#live');
    const items = $$('[data-cats]'), tiles = $('.tiles');
    const lay = () => {
      if (!tiles) return;
      const on = items.filter(t => !t.hidden), n = on.length;
      const plan = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3], 11: [2, 3, 2, 3, 1] }[n] || [];
      let i = 0, flip = false;
      plan.forEach(k => { const s = k === 1 ? [12] : k === 3 ? [4, 4, 4] : (flip = !flip) ? [7, 5] : [5, 7]; s.forEach(v => { on[i].style.setProperty('--s', v); on[i++].style.setProperty('--h', k === 3 ? '27vw' : '36vw'); }); });
    };
    const apply = (f, quiet) => {
      const run = () => {
        items.forEach(t => { t.hidden = !!f && !t.dataset.cats.split(' ').includes(f); });
        const n = items.filter(t => !t.hidden).length;
        btn.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f));
        say.classList.toggle('on', !!f); num.textContent = n === 1 ? '1\u00a0lavoro' : n + '\u00a0lavori'; all.hidden = !f; lay();
        if (!quiet) live.textContent = num.textContent;
        document.dispatchEvent(new CustomEvent('filtered'));
      };
      if (f) say.style.setProperty('--touch', colour());
      if (quiet || still || !document.startViewTransition || !tiles) run();
      else {
        items.forEach(t => { t.style.viewTransitionName = 't-' + t.dataset.slug; });
        document.startViewTransition(run).finished.finally(() => items.forEach(t => { t.style.viewTransitionName = ''; }));
      }
      if (!quiet) try { history.replaceState(null, '', f ? '#' + f : location.pathname + location.search); } catch (e) {}
    };
    btn.forEach(b => b.addEventListener('click', () => apply(b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.f)));
    all.addEventListener('click', () => { apply(''); btn[0].focus({ preventScroll: true }); });
    const h = location.hash.slice(1);
    if (btn.some(b => b.dataset.f === h)) apply(h, true);
  }

  /* tiles: moving across a cover leafs through the project */
  if (matchMedia('(hover:hover) and (pointer:fine)').matches) $$('.tile').forEach(t => {
    const list = t.dataset.shots.split(' '), over = $('.scrub', t), dots = $$('.dots i', t); let cur = 0, cache = null; const tone = () => ink($('.cap', t));
    const show = i => {
      if (i === cur) return; cur = i; dots.forEach((d, k) => d.classList.toggle('on', k === i));
      if (!i) { t.classList.remove('live'); tone(); return; }
      const im = cache[i], put = () => { if (cur === i) { over.src = im.src; t.classList.add('live'); tone(); } };
      im.complete ? put() : im.onload = put;
    };
    t.addEventListener('focus', tone);
    t.addEventListener('pointerenter', () => { tone(); t.style.setProperty('--touch', colour()); cache = cache || list.map((s, i) => { const m = new Image(); if (i) m.src = s; return m; }); });
    t.addEventListener('pointermove', e => { const r = t.getBoundingClientRect(); show(Math.max(0, Math.min(list.length - 1, (e.clientX - r.left) / r.width * list.length | 0))); });
    t.addEventListener('pointerleave', () => show(0));
  });

  /* the picked picture grows into the project, and back */
  const mark = el => { $$('[style*="view-transition-name"]').forEach(e => { e.style.viewTransitionName = ''; }); if (el) el.style.viewTransitionName = 'hero'; };
  $$('.tile,.next').forEach(a => a.addEventListener('click', () => { mark(a.classList.contains('live') ? $('.scrub', a) : $('img', a)); try { sessionStorage.setItem('from', a.dataset.slug); } catch (e) {} }));
  if ($('.tiles')) addEventListener('pagereveal', e => {
    if (!e.viewTransition) return; let s; try { s = sessionStorage.getItem('from'); } catch (_) {}
    const t = s && $(`.tile[data-slug="${s}"] img`); mark(t); e.viewTransition.finished.finally(() => mark(null));
  });

  /* index: the whole project at a glance */
  const panel = $('.panel');
  if (panel) {
    const data = JSON.parse($('#ix').textContent), rows = $$('.rows li'); let cur = -1;
    const G = 3;
    const fit = (it, W, H) => {                        // justified rows, largest size that fits the panel
      const pack = target => { const out = []; let row = [], sum = 0; it.forEach(x => { row.push(x); sum += x.r; if ((W - G * (row.length - 1)) / sum <= target) { out.push([row, (W - G * (row.length - 1)) / sum]); row = []; sum = 0; } }); if (row.length) out.push([row, Math.min(target, (W - G * (row.length - 1)) / sum)]); return out; };
      let best = null, area = 0;
      for (let t = 60; t < H; t += 6) { const p = pack(t), h = p.reduce((a, r) => a + r[1] + G, -G); if (h > H) continue; const a = p.reduce((s, r) => s + r[1] * r[1] * r[0].reduce((q, x) => q + x.r, 0), 0); if (a > area) { area = a; best = p; } }
      return best || pack(80);
    };
    const show = (i, force) => {
      if (i === cur && !force) return; cur = i; const d = data[i];
      rows.forEach((r, k) => { r.classList.toggle('is', k === i); });
      rows[i].style.setProperty('--touch', colour()); panel.textContent = ''; let y = 0;
      fit(d.items, panel.clientWidth, panel.clientHeight).forEach(([row, h]) => {
        let x = 0; row.forEach(s => {
          const a = document.createElement('a'), m = new Image(); a.href = d.href + '#' + s.n; a.tabIndex = -1; m.alt = '';
          a.style.cssText = `left:${x}px;top:${y}px;width:${s.r * h}px;height:${h}px`; m.src = s.r * h > 480 && s.l ? s.l : s.s; a.append(m); panel.append(a); x += s.r * h + G;
        }); y += h + G;
      });
    };
    rows.forEach((r, i) => { r.addEventListener('pointerenter', () => show(i)); $('a', r).addEventListener('focus', () => show(i)); });
    const first = () => { const i = rows.findIndex(r => !r.hidden); show(cur >= 0 && !rows[cur].hidden ? cur : i, true); };
    const room = () => panel.style.setProperty('--ph', Math.max(360, innerHeight - (panel.parentNode.getBoundingClientRect().top + scrollY)) + 'px');
    room(); if (panel.clientWidth) first();
    document.addEventListener('filtered', () => room() || panel.clientWidth && first());
    let w; addEventListener('resize', () => { clearTimeout(w); w = setTimeout(() => room() || panel.clientWidth && first(), 120); });
    $('.rows').addEventListener('keydown', e => {
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault();
      const l = $$('.rows li:not([hidden])>a'), i = l.indexOf(document.activeElement); l[Math.max(0, Math.min(l.length - 1, i + d))].focus();
    });
  }

  /* viewer */
  const view = $('.view');
  if (view) {
    const reel = $('.reel', view), li = $$('li', reel), shots = $$('.shot'), num = $('.vnum', view), cap = $('.vcap', view), [prev, next] = $$('.vbot button', view);
    let at = 0;
    const set = i => {
      at = i; num.textContent = `${i + 1} di ${li.length}`; cap.textContent = li[i].dataset.cap; prev.disabled = !i; next.disabled = i === li.length - 1;
      [i, i + 1, i - 1].forEach(k => { const m = li[k] && $('[data-src]', li[k]); if (m) { m.src = m.dataset.src; m.removeAttribute('data-src'); } });
      li.forEach((l, k) => { const v = $('video', l); if (v) k === i && !still ? v.play().catch(() => {}) : v.pause(); });
    };
    const to = (i, soft) => { i = Math.max(0, Math.min(li.length - 1, i)); set(i); reel.scrollTo({ left: i * reel.clientWidth, behavior: soft && !still ? 'smooth' : 'instant' }); };
    const open = i => { if (!view.open) view.showModal(); document.documentElement.style.overflow = 'hidden'; to(i); };
    shots.forEach(s => s.addEventListener('click', e => { e.preventDefault(); open(li.findIndex(l => l.dataset.n === s.dataset.n)); }));
    let settle; reel.addEventListener('scroll', () => { clearTimeout(settle); settle = setTimeout(() => { const i = Math.round(reel.scrollLeft / reel.clientWidth); if (i !== at) set(i); }, 90); }, { passive: true });
    prev.addEventListener('click', () => to(at - 1, true)); next.addEventListener('click', () => to(at + 1, true));
    $('.vclose', view).addEventListener('click', () => view.close());
    reel.addEventListener('click', e => { if (e.target.tagName === 'LI') view.close(); });
    view.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); to(at + d); } });
    view.addEventListener('close', () => { document.documentElement.style.overflow = ''; $$('video', view).forEach(v => v.pause()); const s = shots.find(x => x.dataset.n === li[at].dataset.n); if (s) { s.focus({ preventScroll: true }); s.scrollIntoView({ block: 'nearest' }); } });
    addEventListener('resize', () => view.open && to(at));
    const h = location.hash.slice(1), k = li.findIndex(l => l.dataset.n === h); if (k >= 0) open(k);
  }

  /* info: copy the address, logo in dots */
  const cp = $('.copy');
  if (cp) cp.addEventListener('click', async () => {
    let ok = false; try { await navigator.clipboard.writeText('info@1volpe.it'); ok = true; } catch (e) {
      const t = document.createElement('textarea'); t.value = 'info@1volpe.it'; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch (_) {} t.remove(); cp.focus(); }
    cp.textContent = ok ? 'Copiato' : 'Copia non riuscita'; setTimeout(() => { cp.textContent = 'Copia'; }, 1800);
  });
  const mk = $('.mark canvas');
  if (mk && window.DotField) {
    const f = DotField.make(mk, JSON.parse($('#dotdata').textContent), { reach: 2.4, radius: .4, fit: (W, H, d) => ({ s: W / d.w, x: 0, y: 0 }) });
    const mv = e => { const r = mk.getBoundingClientRect(); f.stroke(e.clientX - r.left, e.clientY - r.top); };
    mk.addEventListener('pointermove', mv); mk.addEventListener('pointerdown', e => { f.lift(); mv(e); }); mk.addEventListener('pointerleave', f.lift);
  }
})();
