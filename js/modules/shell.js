/* CORDO :: modules/shell.js
   The app's structure: five main areas, always in reach.
     Home · Stock · Trade · Money · Reports   (and Settings behind the gear)
   Computer: the areas sit in the top bar; the pages of the area you are in sit just below as sub-tabs.
   Phone: the areas are the bottom tab bar; sub-tabs scroll sideways under the title bar.
   Also the new Home screen: greeting, quick actions, key figures, what needs attention and recent activity. */
const Shell = (function () {
  const AREAS = [
    { id: 'home', t: 'Home', ic: 'M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z', p: ['home', 'dashboard', 'alerts', 'tasks', 'approvals', 'favs'] },
    { id: 'stock', t: 'Stock', ic: 'M6 3h12l3 6-9 12L3 9zM3 9h18M9 3l3 18 3-18', p: ['stock', 'lots', 'lot', 'custody', 'pricing', 'certs', 'catalogue', 'stocktake', 'jobs', 'memo', 'gemsetup'] },
    { id: 'trade', t: 'Trade', ic: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4', p: ['sales', 'purchases', 'quotes', 'wants', 'reminders', 'parties', 'profile', 'docs'] },
    { id: 'money', t: 'Money', ic: 'M3 7h18v12H3zM3 7l3-4h12l3 4M16 13h2', p: ['cash', 'cheques', 'expenses', 'collections', 'paycal', 'txns', 'bankrec', 'cashcount', 'recurring', '|', 'vouchers', 'ledgers', 'ledger', 'banks', 'investors', 'coa', 'start', 'find', 'closing', 'coach'] },
    { id: 'reports', t: 'Reports', ic: 'M4 20V10M10 20V4M16 20v-7M22 20H2', p: ['reports', 'rpl', 'rbs', 'rrecv', 'rpay'] },
    { id: 'settings', t: 'Settings', ic: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z', p: ['system', 'team', 'guardian', 'check', 'quality', 'backup', 'import', 'storage', 'mobile', 'cleardata', 'audit', 'log', 'guide'] }
  ];
  /* report pages opened directly still belong to Reports */
  const EXTRA = { daybook: 'reports', tbal: 'reports', finals: 'reports', acproof: 'reports', proof: 'reports', analytics: 'reports', salesteam: 'reports', insights: 'reports', trends: 'reports', finrep: 'reports', daily: 'reports', period: 'reports', customers: 'reports', suppliers: 'reports', insurance: 'reports', ageing: 'reports', yield: 'reports', recpay: 'reports', cashcount: 'money', partners: 'trade', approvals: 'home' };
  const HIDE_SUB = { lot: 1, ledger: 1, profile: 1 };   /* opened from another page, not shown as a sub-tab */
  const label = k => { const n = (typeof NAV !== 'undefined' ? NAV : []).find(x => x[0] === k); return { home: 'Home', dashboard: 'Overview', favs: 'Favourites', reports: 'All reports', rpl: 'Profit & Loss', rbs: 'Balance Sheet', rrecv: 'Receivables', rpay: 'Payables', txns: 'All Transactions', start: 'Start-up', gemsetup: 'Gem Categories', parties: 'Customers & Suppliers' }[k] || (n ? n[1] : k); };
  const ok = k => typeof pages[k] === 'function' && (typeof pageOK !== 'function' || pageOK(k));
  const areaOf = k => (AREAS.find(a => a.p.includes(k)) || AREAS.find(a => a.id === EXTRA[k]) || { id: '' }).id;
  let lastArea = 'home';
  const svg = (d, s) => `<svg width="${s || 20}" height="${s || 20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const firstOf = a => a.p.find(k => k !== '|' && !HIDE_SUB[k] && ok(k)) || 'home';
  const rememberKey = a => 'cordo_last_' + a;

  function build() {
    document.body.classList.add('shell2');
    const top = document.getElementById('top'); if (!top || document.getElementById('mtabs')) return;
    const brand = document.createElement('a'); brand.className = 'sh-brand'; brand.href = '#home';
    brand.innerHTML = (typeof CORDO == 'object' ? CORDO.mark(26) : '') + '<span class="sh-bn"></span>';
    top.insertBefore(brand, top.firstChild);
    const tabs = document.createElement('nav'); tabs.id = 'mtabs'; tabs.className = 'sh-tabs'; tabs.setAttribute('aria-label', 'Main');
    top.insertBefore(tabs, document.getElementById('crumb'));
    const gear = document.createElement('a'); gear.id = 'shgear'; gear.className = 'sh-gear'; gear.title = 'Settings'; gear.href = '#system'; gear.innerHTML = svg(AREAS[5].ic, 19);
    top.appendChild(gear);
    const sub = document.createElement('nav'); sub.id = 'subtabs'; sub.className = 'sh-sub'; sub.setAttribute('aria-label', 'Pages in this area');
    top.parentNode.insertBefore(sub, top.nextSibling);
    /* phone tab bar: the same five areas */
    const bn = document.querySelector('.bn');
    if (bn) bn.innerHTML = AREAS.slice(0, 5).map(a => `<button data-a="${a.id}" onclick="Shell.area('${a.id}')" aria-label="${a.t}"><b>${svg(a.ic, 23)}</b>${a.t}</button>`).join('');
  }
  function paint() {
    if (!document.body.classList.contains('shell2')) build();
    const k = location.hash.slice(1) || 'home', ar = areaOf(k) || lastArea; lastArea = ar;
    try { if (!HIDE_SUB[k] && ok(k)) localStorage.setItem(rememberKey(ar), k); } catch (x) { }
    const A = AREAS.find(a => a.id === ar);
    const tabs = document.getElementById('mtabs');
    if (tabs) tabs.innerHTML = AREAS.slice(0, 5).map(a => `<button class="${a.id === ar ? 'on' : ''}" onclick="Shell.area('${a.id}')">${a.t}</button>`).join('');
    const g = document.getElementById('shgear'); if (g) g.classList.toggle('on', ar === 'settings');
    const bn = document.querySelector('.bn'); if (bn) bn.querySelectorAll('[data-a]').forEach(b => b.classList.toggle('on', b.dataset.a === ar));
    const bnm = document.querySelector('.sh-bn'); if (bnm) bnm.textContent = (typeof D !== 'undefined' && D && D.co && D.co.name) || 'CORDO';
    const sub = document.getElementById('subtabs');
    if (sub && A) {
      const items = A.p.filter(x => x === '|' || (!HIDE_SUB[x] && ok(x)));
      sub.innerHTML = `<div class="sh-subin">${items.map(x => x === '|' ? '<span class="sh-div"></span>' : `<a href="#${x}" class="${x === k ? 'on' : ''}">${e(label(x))}</a>`).join('')}${ar === 'settings' ? looks() : ''}</div>`;
      const on = sub.querySelector('a.on'); if (on && on.scrollIntoView) { const r = on.getBoundingClientRect(), pr = sub.getBoundingClientRect(); if (r.left < pr.left || r.right > pr.right) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }
    }
  }
  function looks() {
    const cur = document.documentElement.getAttribute('data-skin') === 'clean' ? 'clean' : document.documentElement.getAttribute('data-look');
    return `<span class="sh-div"></span><span class="sh-looks">Look: <button class="${cur === 'clean' ? 'on' : ''}" onclick="setLookTo('clean')">Clean</button><button class="${cur === 'cordo' ? 'on' : ''}" onclick="setLookTo('cordo')">Dark</button></span>`;
  }

  /* ---------- the new Home screen ---------- */
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const big = n => 'Rs ' + Math.round(+n || 0).toLocaleString('en-LK');
  function home() {
    const h = new Date().getHours(), hi = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const who = ((window.Me && (Me.name || '').split(' ')[0]) || '').trim();
    const t = today(), mo = t.slice(0, 7), staff = typeof myRole == 'function' && myRole() === 'staff';
    const own = (D.stones || []).filter(z => ['In stock', 'Memo'].includes(z.status));
    const sell = own.reduce((a, z) => a + (+z.price || 0), 0), cost = own.reduce((a, z) => a + (+z.cost || 0), 0);
    const ms = (D.sales || []).filter(s => (s.date || '').startsWith(mo)), msT = ms.reduce((a, s) => a + saleTotal(s), 0), msP = ms.reduce((a, s) => a + saleTotal(s) - (typeof saleCost == 'function' ? saleCost(s) : 0), 0);
    let cash = 0; try { const b = bals(); cash = (typeof AC == 'function' ? AC() : []).reduce((a, x) => a + (b[x] || 0), 0); } catch (x) { }
    const rec = typeof PBal == 'object' ? PBal.recv() : 0, pay = typeof PBal == 'object' ? PBal.pay() : 0;
    /* sales for each of the last 6 months, for the small chart */
    const M = []; { let y = +t.slice(0, 4), m = +t.slice(5, 7); for (let i = 0; i < 6; i++) { const k = y + '-' + String(m).padStart(2, '0'); M.unshift({ k, l: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1], v: (D.sales || []).filter(s => (s.date || '').startsWith(k)).reduce((a, s) => a + saleTotal(s), 0) }); m--; if (!m) { m = 12; y--; } } }
    const mx = Math.max(1, ...M.map(x => x.v));
    const al = (typeof alerts == 'function' ? alerts() : []).slice(0, 5);
    const rec8 = typeof Txn == 'object' ? Txn.rows().slice(0, 7) : [];
    const KIND = { pur: 'Purchase', sale: 'Sale', job: 'Cutting', exp: 'Expense', cash: 'Money', chq: 'Cheque', jv: 'Journal' };
    const tile = (lab, val, sub2, href, tone) => `<a class="h-kpi ${tone || ''}" href="${href}"><small>${lab}</small><b>${val}</b><span>${sub2}</span></a>`;
    const QA = [['Sell', 'saleForm()', 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6'], ['Buy', 'buyForm()', 'M6 3h12l3 6-9 12L3 9z'], ['Receive', "Vch.cashVoucher('In')", 'M12 19V5M5 12l7 7 7-7'], ['Pay', "Vch.cashVoucher('Out')", 'M12 5v14M5 12l7-7 7 7'], ['Expense', 'expForm()', 'M4 4h16v16H4zM8 9h8M8 13h5'], ['Scan', 'Mob.scan()', 'M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M7 12h10']];
    return `<section class="h-hero"><p class="h-date">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1 class="h-hi">${hi}${who ? ', ' + e(who) : ''}.</h1><p class="h-sub">${(D.co && D.co.name) ? e(D.co.name) + ' at a glance.' : 'Your business at a glance.'}</p></section>
      <div class="h-qa">${QA.filter(q => !staff || ['Sell', 'Scan'].includes(q[0])).map(q => `<button onclick="${q[1]}"><i>${svg(q[2], 22)}</i><span>${q[0]}</span></button>`).join('')}</div>
      <div class="h-grid">
        ${tile('Stock value', big(sell), own.length + ' stones' + (staff ? '' : ' · cost ' + big(cost)), '#stock')}
        ${tile('Customers owe you', big(rec), 'tap to collect', '#rrecv', rec > 0 ? 'blue' : '')}
        ${staff ? '' : tile('You owe suppliers', big(pay), 'incl. opening balances', '#rpay', pay > 0 ? 'orange' : '')}
        ${staff ? '' : tile('Cash and bank', big(cash), 'all accounts', '#cash', cash < 0 ? 'red' : '')}
        ${tile('Sales this month', big(msT), ms.length + ' invoice' + (ms.length === 1 ? '' : 's'), '#sales')}
        ${staff ? '' : tile('Profit this month', big(msP), msT ? Math.round(msP / msT * 100) + '% margin' : 'no sales yet', '#rpl', msP < 0 ? 'red' : 'green')}
      </div>
      <div class="h-two">
        <div class="h-card"><div class="h-ch"><h3>Sales, last 6 months</h3><a href="#reports">All reports</a></div><div class="h-bars">${M.map(x => `<div title="${x.k}: ${big(x.v)}"><i style="height:${Math.max(2, x.v / mx * 100)}%"></i><small>${x.l}</small></div>`).join('')}</div></div>
        <div class="h-card"><div class="h-ch"><h3>Needs attention</h3><a href="#alerts">See all</a></div>${al.length ? `<ul class="h-list">${al.map(a => `<li onclick="location.hash='${a[2] || 'alerts'}'"><span class="h-dot ${a[0]}"></span><span>${a[1]}</span><em>›</em></li>`).join('')}</ul>` : '<p class="h-empty">All clear. Nothing needs you right now.</p>'}</div>
      </div>
      ${rec8.length && !staff ? `<div class="h-card"><div class="h-ch"><h3>Recent activity</h3><a href="#txns">All transactions</a></div><ul class="h-list h-act">${rec8.map(r => `<li onclick="location.hash='txns'"><span class="h-k">${KIND[r.k] || ''}</span><span><b>${e(r.no || '')}</b> ${e(r.party || '')}<small>${e(r.d || '')}</small></span><span class="h-amt">${big(r.amt)}<small>${r.date || ''}</small></span></li>`).join('')}</ul></div>` : ''}`;
  }
  pages.home = home;

  /* the look switcher (Clean is the standard) */
  window.setLookTo = function (k) {
    const r = document.documentElement;
    if (k === 'clean') { r.setAttribute('data-look', 'nova'); r.setAttribute('data-skin', 'clean'); }
    else { r.setAttribute('data-look', k); r.removeAttribute('data-skin'); }
    try { localStorage.setItem('gem_look', k === 'clean' ? 'nova' : k); localStorage.setItem('cordo_skin', k === 'clean' ? 'clean' : ''); } catch (x) { }
    paint();
  };

  addEventListener('hashchange', () => setTimeout(paint, 0));
  const pg = document.getElementById('pg'); if (pg) new MutationObserver(() => paint()).observe(pg, { childList: true });
  if (!location.hash || location.hash === '#favs' && !sessionStorage.getItem('cordo_home_seen')) { try { sessionStorage.setItem('cordo_home_seen', '1'); } catch (x) { } if (!location.hash) location.hash = 'home'; }
  setTimeout(paint, 0);

  return {
    AREAS, paint, areaOf,
    area(id) { const A = AREAS.find(a => a.id === id); if (!A) return; let k = ''; try { k = localStorage.getItem(rememberKey(id)) || ''; } catch (x) { } if (!k || !ok(k)) k = firstOf(A); location.hash = k; scrollTo(0, 0); }
  };
})();
window.Shell = Shell;
