/* CORDO :: modules/lists.js
   Gem categories and stone details, all customizable: gem types, shapes, treatments, laboratories and clarity grades
   can be added, renamed (every stone using the old name follows), re-ordered and removed (stones are moved to another
   choice first). Extra stone details can be added (text, number, date or a list of choices) and shown in the Buy form,
   the stone form and the stone card. Saved in D.lists and shared by everyone in the company. */
const GemLists = (function () {
  const DEF = { types: TYPES.slice(), shapes: SHAPES.slice(), treat: TREAT.slice(), labs: ((SF.find(f => f.k === 'lab') || {}).o || []).filter(Boolean), clarity: ((SF.find(f => f.k === 'clarity') || {}).o || []).filter(Boolean) };
  const LISTS = [
    { id: 'types', t: 'Gem types', d: 'Categories of stone, e.g. Blue Sapphire, Ruby', field: 'type', arr: () => TYPES, blank: false },
    { id: 'shapes', t: 'Shapes and cuts', d: 'Oval, Cushion, Rough…', field: 'shape', arr: () => SHAPES, blank: false },
    { id: 'treat', t: 'Treatments', d: 'Natural unheated, Heated…', field: 'treatment', arr: () => TREAT, blank: false },
    { id: 'labs', t: 'Laboratories', d: 'Certificate issuers', field: 'lab', arr: () => (SF.find(f => f.k === 'lab') || { o: [] }).o, blank: true },
    { id: 'clarity', t: 'Clarity grades', d: 'Eye clean, Slightly included…', field: 'clarity', arr: () => (SF.find(f => f.k === 'clarity') || { o: [] }).o, blank: true }
  ];
  const st = { tab: 'types' };
  const L = () => { D.lists = D.lists || {}; return D.lists; };
  const fields = () => (L().fields || []);
  const fill = (arr, vals, blank) => { arr.splice(0, arr.length, ...(blank ? [''] : []), ...vals); };

  /* put the saved lists into the app's live lists (every form and filter reads these arrays) */
  function apply() {
    if (typeof D === 'undefined' || !D) return;
    const s = D.lists || {};
    LISTS.forEach(x => { const v = Array.isArray(s[x.id]) && s[x.id].length ? s[x.id] : DEF[x.id]; fill(x.arr(), v, x.blank); });
    /* extra details go before the selling price in the stone form */
    for (let i = SF.length - 1; i >= 0; i--) if (SF[i].custom) SF.splice(i, 1);
    const at = SF.findIndex(f => f.k === 'price'), add = (s.fields || []).map(f => ({ k: f.k, l: f.l, custom: true, buy: !!f.buy, ...(f.t === 'number' ? { t: 'number' } : f.t === 'date' ? { t: 'date' } : f.t === 'choice' ? { o: ['', ...(f.o || [])] } : {}) }));
    SF.splice(at < 0 ? SF.length : at, 0, ...add);
  }
  if (typeof ensureData === 'function') { const ed0 = ensureData; ensureData = function () { const r = ed0.apply(this, arguments); try { apply(); } catch (x) { console.warn('lists', x); } return r; }; }

  const admin = () => { const r = typeof myRole == 'function' ? myRole() : 'owner'; return r === 'owner' || r === 'manager'; };
  const cur = id => { const x = LISTS.find(y => y.id === id); return x.arr().filter(Boolean); };
  const used = (x, v) => (D.stones || []).filter(z => z[x.field] === v).length + (x.id === 'types' ? (D.wants || []).filter(w => w.type === v).length : 0);
  function persist(id, vals) { L()[id] = vals; apply(); save(); }

  function listCard(x) {
    const v = cur(x.id);
    return `<div class="card gl-card"><div class="gl-head"><div><h3>${x.t}</h3><p class="m">${x.d}. ${v.length} in the list.</p></div><button class="b1" onclick="GemLists.add('${x.id}')">+ Add</button></div>
      <div class="gl-items">${v.map((t, i) => { const n = used(x, t); return `<div class="gl-it"><span class="gl-n">${i + 1}</span><b>${e(t)}</b><small class="m">${n ? n + ' stone' + (n > 1 ? 's' : '') : 'not used'}</small><span class="gl-act"><button class="sm" title="Move up" onclick="GemLists.move('${x.id}',${i},-1)" ${i ? '' : 'disabled'}>↑</button><button class="sm" title="Move down" onclick="GemLists.move('${x.id}',${i},1)" ${i < v.length - 1 ? '' : 'disabled'}>↓</button><button class="sm" onclick="GemLists.ren('${x.id}',${i})">Rename</button><button class="sm danger" onclick="GemLists.del('${x.id}',${i})">Remove</button></span></div>`; }).join('')}</div>
      <button class="sm" style="margin-top:8px" onclick="GemLists.reset('${x.id}')">Restore the original list</button></div>`;
  }
  function fieldsCard() {
    const F = fields(), KIND = { text: 'Text', number: 'Number', date: 'Date', choice: 'List of choices' };
    return `<div class="card gl-card"><div class="gl-head"><div><h3>Extra stone details</h3><p class="m">Add your own details to every stone (e.g. Mine, Fluorescence, Lot owner, Polisher). They appear in the stone form, on the stone card and, if you choose, in the Buy form.</p></div><button class="b1" onclick="GemLists.fieldForm()">+ Add a detail</button></div>
      <div class="gl-items">${F.map((f, i) => `<div class="gl-it"><span class="gl-n">${i + 1}</span><b>${e(f.l)}</b><small class="m">${KIND[f.t] || 'Text'}${f.t === 'choice' ? ': ' + e((f.o || []).join(', ')) : ''}${f.buy ? ' · in Buy form' : ''} · ${(D.stones || []).filter(z => z[f.k] != null && z[f.k] !== '').length} filled</small><span class="gl-act"><button class="sm" onclick="GemLists.fieldForm(${i})">Edit</button><button class="sm danger" onclick="GemLists.fieldDel(${i})">Remove</button></span></div>`).join('') || '<p class="m">No extra details yet.</p>'}</div></div>`;
  }
  pages.gemsetup = function () {
    const tabs = [...LISTS.map(x => [x.id, x.t]), ['fields', 'Extra details']];
    return `<h1>Gem Categories &amp; Details</h1><p class="m">Change any list the app uses for stones. Renaming updates every stone that used the old name.${admin() ? '' : ' Only the Owner or a Manager can change these lists.'}</p>
      <div class="seg gl-tabs">${tabs.map(t => `<button class="${st.tab === t[0] ? 'on' : ''}" onclick="GemLists.tab('${t[0]}')">${t[1]}</button>`).join('')}</div>
      ${st.tab === 'fields' ? fieldsCard() : listCard(LISTS.find(x => x.id === st.tab))}`;
  };
  const ok = () => admin() || (alert('Only the Owner or a Manager can change these lists.'), false);
  const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
  return {
    apply, LISTS,
    tab(t) { st.tab = t; go(); },
    add(id) { if (!ok()) return; const x = LISTS.find(y => y.id === id), t = clean(prompt('New ' + x.t.toLowerCase().replace(/s$/, '') + ':')); if (!t) return; const v = cur(id); if (v.some(y => y.toLowerCase() === t.toLowerCase())) return alert('“' + t + '” is already in the list.'); v.push(t); persist(id, v); log('Added “' + t + '” to ' + x.t); toast('Added ' + t); go(); },
    ren(id, i) {
      if (!ok()) return; const x = LISTS.find(y => y.id === id), v = cur(id), old = v[i], t = clean(prompt('Rename “' + old + '” to:', old)); if (!t || t === old) return;
      if (v.some((y, j) => j !== i && y.toLowerCase() === t.toLowerCase())) return alert('“' + t + '” is already in the list.');
      const n = used(x, old); v[i] = t;
      (D.stones || []).forEach(z => { if (z[x.field] === old) z[x.field] = t; }); if (x.id === 'types') (D.wants || []).forEach(w => { if (w.type === old) w.type = t; });
      persist(id, v); log(x.t + ': renamed “' + old + '” to “' + t + '”' + (n ? ' (' + n + ' records updated)' : '')); toast('Renamed' + (n ? '; ' + n + ' stone(s) updated' : '')); go();
    },
    del(id, i) {
      if (!ok()) return; const x = LISTS.find(y => y.id === id), v = cur(id), old = v[i], n = used(x, old);
      if (v.length <= 1 && !x.blank) return alert('Keep at least one choice in ' + x.t + '.');
      if (n) {
        const others = v.filter((y, j) => j !== i), to = clean(prompt(n + ' stone(s) use “' + old + '”. Move them to which ' + x.t.toLowerCase().replace(/s$/, '') + '?\n\n' + others.join(', '), others[0] || ''));
        if (!to) return; if (!others.includes(to)) return alert('Type one of: ' + others.join(', '));
        (D.stones || []).forEach(z => { if (z[x.field] === old) z[x.field] = to; }); if (x.id === 'types') (D.wants || []).forEach(w => { if (w.type === old) w.type = to; });
      } else if (!confirm('Remove “' + old + '” from ' + x.t + '?')) return;
      v.splice(i, 1); persist(id, v); log(x.t + ': removed “' + old + '”'); go();
    },
    move(id, i, d) { if (!ok()) return; const v = cur(id), j = i + d; if (j < 0 || j >= v.length) return; [v[i], v[j]] = [v[j], v[i]]; persist(id, v); go(); },
    reset(id) { if (!ok()) return; const x = LISTS.find(y => y.id === id); if (!confirm('Put back the original ' + x.t.toLowerCase() + '? Stones keep the names they have.')) return; delete L()[id]; apply(); save(); go(); },
    fieldForm(i) {
      if (!ok()) return; const F = fields(), f = i != null ? F[i] : null;
      form(f ? 'Edit detail' : 'Add a stone detail', [{ k: 'l', l: 'Name of the detail (e.g. Fluorescence)' }, { k: 't', l: 'Kind', o: [{ v: 'text', t: 'Text' }, { v: 'number', t: 'Number' }, { v: 'date', t: 'Date' }, { v: 'choice', t: 'List of choices' }] }, { k: 'o', l: 'Choices, separated by commas (for a list)' }, { k: 'buy', l: 'Show in the Buy form', o: [{ v: 'yes', t: 'Yes' }, { v: 'no', t: 'No' }] }],
        f ? { l: f.l, t: f.t, o: (f.o || []).join(', '), buy: f.buy ? 'yes' : 'no' } : { t: 'text', buy: 'yes' }, r => {
          const l = clean(r.l); if (!l) return alert('Give the detail a name.'), false;
          const base = ['type', 'shape', 'carats', 'color', 'origin', 'treatment', 'cert', 'lab', 'rdate', 'clarity', 'dims', 'price', 'status', 'cost', 'code'];
          if (F.some((y, j) => j !== i && y.l.toLowerCase() === l.toLowerCase()) || SF.some(y => !y.custom && String(y.l).toLowerCase().startsWith(l.toLowerCase()))) return alert('A detail called “' + l + '” already exists.'), false;
          const o = r.t === 'choice' ? String(r.o || '').split(',').map(clean).filter(Boolean) : [];
          if (r.t === 'choice' && !o.length) return alert('Type the choices, separated by commas.'), false;
          const rec = { k: f ? f.k : 'x_' + uid().slice(-6), l, t: r.t, o, buy: r.buy === 'yes' };
          if (base.includes(rec.k)) rec.k = 'x_' + uid().slice(-6);
          L().fields = F.slice(); if (f) L().fields[i] = rec; else L().fields.push(rec);
          apply(); log((f ? 'Edited' : 'Added') + ' stone detail “' + l + '”');
        });
    },
    fieldDel(i) { if (!ok()) return; const F = fields(), f = F[i]; if (!f) return; const n = (D.stones || []).filter(z => z[f.k] != null && z[f.k] !== '').length; if (!confirm('Remove the detail “' + f.l + '”?' + (n ? '\n\n' + n + ' stone(s) have it filled in; the values are kept and come back if you add it again.' : ''))) return; L().fields = F.filter((y, j) => j !== i); apply(); save(); log('Removed stone detail “' + f.l + '”'); go(); },
    /* extra details as label/value pairs, for stone cards and printouts */
    extra: z => fields().filter(f => z && z[f.k] != null && z[f.k] !== '').map(f => [f.l, z[f.k]])
  };
})();
window.GemLists = GemLists;
try { GemLists.apply(); } catch (x) { }
