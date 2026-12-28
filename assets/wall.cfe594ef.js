// The collection of polaroids. index shows the approved ones; gestione, after signing in, shows the waiting ones to approve or delete.
(function () {
  const list = document.querySelector('.pins'), d = list.dataset, DOCS = `${d.host || 'https://firestore.googleapis.com'}/v1/projects/${d.project}/databases/(default)/documents`;
  const note = document.querySelector('.pinnote'), form = document.querySelector('.enter'); let token = '';
  const head = () => ({ 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) });
  const ask = async ok => {
    const r = await fetch(DOCS + ':runQuery', { method: 'POST', headers: head(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'polaroid' }], where: { fieldFilter: { field: { fieldPath: 'ok' }, op: 'EQUAL', value: { booleanValue: ok } } }, limit: 200 } }) });
    if (!r.ok) throw new Error(r.status);
    return (await r.json()).filter(x => x.document).map(({ document: o }) => ({ name: o.name, img: o.fields.img.stringValue, at: o.fields.at.timestampValue })).filter(p => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.img)).sort((a, b) => a.at < b.at ? 1 : -1);
  };
  const pin = (p, n) => {
    const li = document.createElement('li'), im = document.createElement('img'); im.src = p.img; im.alt = 'Polaroid firmata, ' + new Date(p.at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }); im.width = 560; im.height = 695;
    let h = 0; for (const c of p.name) h = h * 31 + c.charCodeAt(0) | 0; li.style.setProperty('--t', (h % 100) / 24 + 'deg'); li.append(im); return li;
  };
  const button = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.addEventListener('click', f); return b; };
  async function show() {
    try {
      const all = await ask(true); if (!form) { note.hidden = !!all.length; list.replaceChildren(...all.map(pin)); return; }
      const wait = await ask(false), url = p => `${DOCS.split('/v1/')[0]}/v1/${p.name}`;
      const act = async (p, li, o) => { const r = await fetch(url(p) + (o.q || ''), { method: o.m, headers: head(), body: o.b }); if (r.ok) show(); else li.append(' Non è riuscito.'); };
      note.hidden = false; note.textContent = wait.length ? wait.length === 1 ? 'Una da approvare.' : wait.length + ' da approvare.' : 'Niente da approvare.';
      list.replaceChildren(...[...wait.map(p => [p, false]), ...all.map(p => [p, true])].map(([p, on]) => {
        const li = pin(p), row = document.createElement('div'); li.classList.toggle('on', on); let sure = false;
        row.append(button(on ? 'Nascondi' : 'Approva', () => act(p, li, { m: 'PATCH', q: '?updateMask.fieldPaths=ok&currentDocument.exists=true', b: JSON.stringify({ fields: { ok: { booleanValue: !on } } }) })), button('Elimina', e => { if (sure) return act(p, li, { m: 'DELETE' }); sure = true; e.target.textContent = 'Elimina davvero'; }));
        li.append(row); return li;
      }));
    } catch (e) { note.hidden = false; note.textContent = 'Le polaroid non si caricano. Riprova tra poco.'; }
  }
  if (!form) return show();
  form.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, r = await fetch(`${d.auth || 'https://identitytoolkit.googleapis.com'}/v1/accounts:signInWithPassword?key=${encodeURIComponent(d.key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: f.email.value, password: f.password.value, returnSecureToken: true }) }).catch(() => null);
    f.password.value = ''; if (!r || !r.ok) { note.hidden = false; note.textContent = 'Email o password non giuste.'; return; }
    token = (await r.json()).idToken; f.hidden = true; show();
  });
})();
