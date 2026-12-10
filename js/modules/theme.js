/* CORDO :: modules/theme.js
   Theme studio: choose how CORDO looks, from the paint-brush button in the top bar or Settings.
     Clean        – bright, calm, Apple-like (standard)
     Liquid Glass – light frosted glass floating over slowly moving colour
     AMOLED       – true black with liquid colour, easy on phone batteries
     Auto         – Clean in daytime, AMOLED when the phone is in dark mode
   Plus an accent colour, text size and motion. Saved on this device.
   Also makes every wide table readable on a phone: each row becomes a card with labels. */
const Theme = (function () {
  const root = document.documentElement;
  const ACC = [['Blue', '#0071e3'], ['Violet', '#7c3aed'], ['Teal', '#0d9488'], ['Green', '#16a34a'], ['Orange', '#ea580c'], ['Rose', '#e11d48'], ['Gold', '#b7791f'], ['Graphite', '#3f3f46']];
  const THEMES = [
    { id: 'clean', t: 'Clean', d: 'Bright and calm', pv: 'linear-gradient(180deg,#fff 0 30%,#f5f5f7 30%)' },
    { id: 'glass', t: 'Liquid Glass', d: 'Frosted glass over moving colour', pv: 'radial-gradient(60% 70% at 20% 20%,#c7d2fe,transparent),radial-gradient(60% 70% at 80% 30%,#fbcfe8,transparent),radial-gradient(60% 70% at 50% 90%,#a5f3fc,transparent),#f8fafc' },
    { id: 'amoled', t: 'AMOLED', d: 'True black, liquid colour', pv: 'radial-gradient(50% 60% at 20% 20%,rgba(124,58,237,.7),transparent),radial-gradient(50% 60% at 85% 80%,rgba(6,182,212,.55),transparent),#000' },
    { id: 'auto', t: 'Auto', d: 'Follows your phone: light by day, AMOLED at night', pv: 'linear-gradient(135deg,#f5f5f7 0 50%,#000 50%)' }
  ];
  const get = (k, d) => { try { return localStorage.getItem('cordo_' + k) || d; } catch (x) { return d; } };
  const put = (k, v) => { try { localStorage.setItem('cordo_' + k, v); } catch (x) { } };
  const dark = matchMedia('(prefers-color-scheme: dark)');

  function apply() {
    let t = get('theme', ''); if (!t) { t = get('skin', 'clean') === 'clean' ? 'clean' : (get('look', '') === 'cordo' || localStorage.getItem('gem_look') === 'cordo') ? 'amoled' : 'clean'; }
    const eff = t === 'auto' ? (dark.matches ? 'amoled' : 'clean') : t;
    if (eff === 'amoled') { root.setAttribute('data-look', 'cordo'); root.removeAttribute('data-skin'); root.removeAttribute('data-glass'); }
    else { root.setAttribute('data-look', 'nova'); root.setAttribute('data-skin', 'clean'); if (eff === 'glass') root.setAttribute('data-glass', '1'); else root.removeAttribute('data-glass'); }
    try { localStorage.setItem('gem_look', eff === 'amoled' ? 'cordo' : 'nova'); localStorage.setItem('cordo_skin', eff === 'amoled' ? '' : 'clean'); localStorage.setItem('cordo_look_v2', '1'); } catch (x) { }
    const ac = get('accent', '#0071e3'); root.style.setProperty('--ac', ac); root.style.setProperty('--a', ac);
    root.setAttribute('data-fs', get('fs', 'm')); root.setAttribute('data-motion', get('motion', 'on'));
    const m = document.querySelector('meta[name=theme-color]'); document.querySelectorAll('meta[name=theme-color]').forEach(x => x.setAttribute('content', eff === 'amoled' ? '#000000' : '#f5f5f7'));
    return eff;
  }
  dark.addEventListener && dark.addEventListener('change', () => { if (get('theme', '') === 'auto') apply(); });

  function open() {
    const cur = get('theme', '') || (root.getAttribute('data-look') === 'cordo' ? 'amoled' : 'clean'), ac = get('accent', '#0071e3'), fs = get('fs', 'm'), mo = get('motion', 'on');
    const d = $('#dlg'); d.className = 'th-dlg'; d.style.width = 'min(620px,96vw)';
    d.innerHTML = `<h3>Appearance</h3><p class="m">Saved on this device. Your data is not affected.</p>
      <div class="th-grid">${THEMES.map(x => `<button class="th-card ${cur === x.id ? 'on' : ''}" data-t="${x.id}"><i style="background:${x.pv}"><span></span><span></span><span></span></i><b>${x.t}</b><small>${x.d}</small></button>`).join('')}</div>
      <h4>Accent colour</h4><div class="th-acc">${ACC.map(a => `<button class="${a[1] === ac ? 'on' : ''}" data-a="${a[1]}" title="${a[0]}" style="background:${a[1]}"></button>`).join('')}</div>
      <div class="th-row"><div><h4>Text size</h4><div class="seg">${[['s', 'Small'], ['m', 'Normal'], ['l', 'Large']].map(x => `<button class="${fs === x[0] ? 'on' : ''}" data-fs="${x[0]}">${x[1]}</button>`).join('')}</div></div>
      <div><h4>Motion</h4><div class="seg">${[['on', 'Smooth'], ['off', 'Reduced']].map(x => `<button class="${mo === x[0] ? 'on' : ''}" data-mo="${x[0]}">${x[1]}</button>`).join('')}</div></div></div>
      <div class="dlgbar"><button class="b1" onclick="dlg.close()">Done</button></div>`;
    d.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.t) { put('theme', b.dataset.t); apply(); d.querySelectorAll('.th-card').forEach(x => x.classList.toggle('on', x === b)); }
      if (b.dataset.a) { put('accent', b.dataset.a); apply(); d.querySelectorAll('.th-acc button').forEach(x => x.classList.toggle('on', x === b)); }
      if (b.dataset.fs) { put('fs', b.dataset.fs); apply(); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }
      if (b.dataset.mo) { put('motion', b.dataset.mo); apply(); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }
      if (typeof Shell == 'object') Shell.paint();
    };
    d.showModal();
  }

  /* ---------- phones: wide tables become labelled cards ---------- */
  function cardify(rootEl) {
    (rootEl || document).querySelectorAll('#pg table:not([data-mc])').forEach(t => {
      t.setAttribute('data-mc', '1');
      const head = [...t.rows].find(r => r.querySelector('th')); if (!head) return;
      const H = [...head.cells].map(c => c.textContent.trim());
      if (H.length < 4 || t.closest('.rc-cols,.h-bars,.an-card,.st-t,.sp-tab')) return;
      t.classList.add('mc'); head.classList.add('mc-h');
      [...t.rows].forEach(r => { if (r === head) return; [...r.cells].forEach((c, i) => { if (!c.hasAttribute('data-l') && H[i] && c.colSpan === 1) c.setAttribute('data-l', H[i]); }); });
    });
  }
  const pg = document.getElementById('pg');
  if (pg) new MutationObserver(() => cardify(pg)).observe(pg, { childList: true, subtree: true });

  /* the paint-brush button in the top bar */
  function addButton() {
    const top = document.getElementById('top'); if (!top || document.getElementById('thbtn')) return;
    const b = document.createElement('button'); b.id = 'thbtn'; b.className = 'th-btn'; b.title = 'Appearance'; b.setAttribute('aria-label', 'Appearance');
    b.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 100 18c1 0 1.6-.8 1.6-1.6 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.7-1.6 1.6-1.6H16a5 5 0 005-5c0-4-4-7.4-9-7.4z"/><circle cx="7.5" cy="11.5" r="1.2"/><circle cx="10.5" cy="7.5" r="1.2"/><circle cx="15" cy="8" r="1.2"/></svg>';
    b.onclick = open;
    const g = document.getElementById('shgear'); if (g) top.insertBefore(b, g); else top.appendChild(b);
  }
  apply(); setTimeout(addButton, 0); setTimeout(addButton, 1500);
  /* Settings shows the same choices */
  window.setLookTo = k => { put('theme', k === 'cordo' ? 'amoled' : k === 'clean' ? 'clean' : k); apply(); if (typeof Shell == 'object') Shell.paint(); };
  return { open, apply, cardify };
})();
window.Theme = Theme;
