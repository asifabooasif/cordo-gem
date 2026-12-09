/* Gem ERP :: modules/mobile.js
   The phone-app layer. Everything here is what people expect from a modern mobile app:
   - install to the home screen (Android prompt, iPhone instructions) and the Android app (TWA) from the same code
   - bottom tab bar with a centre Scan button, swipe from the left edge for the menu, pull down to refresh
   - forms open as bottom sheets that can be swiped down to close; the phone's Back button closes them first
   - fingerprint / face unlock on top of the PIN screen lock
   - notifications for cheques, memos and promised payments due (also in the background on Android), app icon badge
   - camera scanning of stone labels (Code 39 / QR) everywhere, with the screen kept on while scanning
   - native share sheet for invoices and stones (with the photo), vibration on taps, offline banner
   Settings: System → Mobile App. */
const Mob = (function () {
  const KEY = 'gem_mob', cfg = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (x) { return {}; } };
  const setc = (k, v) => { const c = cfg(); c[k] = v; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (x) { } };
  const on = k => cfg()[k] !== false; /* every feature is on unless switched off */
  const phone = () => matchMedia('(max-width:800px)').matches;
  const touch = () => matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || document.referrer.startsWith('android-app://');
  const twa = () => document.referrer.startsWith('android-app://') || sessionStorage.getItem('gem_twa') === '1';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const dlgEl = () => document.getElementById('dlg');
  const near = (ev, sel) => { const t = ev.target; return t && t.closest ? t.closest(sel) : null; };
  if (document.referrer.startsWith('android-app://')) try { sessionStorage.setItem('gem_twa', '1'); } catch (x) { }

  /* ---------- vibration ---------- */
  const buzz = p => { if (on('haptic') && touch() && navigator.vibrate) try { navigator.vibrate(p || 8); } catch (x) { } };
  document.addEventListener('pointerdown', ev => { if (ev.pointerType === 'touch' && near(ev, 'button,.bn button,.ni,.mi,[role=radio],[role=tab]')) buzz(6); }, { passive: true });

  /* ---------- install ---------- */
  let bip = window.__bip || null;
  addEventListener('gem-bip', () => { bip = window.__bip; banner(); topBtn(); });
  addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); bip = ev; window.__bip = ev; banner(); topBtn(); });
  /* the Install app button in the top bar: shown whenever this is not the installed app */
  function topBtn() { const t = document.getElementById('tinst'); if (t) t.hidden = standalone() || !!cfg().installed && !bip; }
  addEventListener('appinstalled', () => { bip = null; window.__bip = null; setc('installed', 1); topBtn(); toast('CORDO is installed. Open it from your home screen.'); const b = document.getElementById('mobinst'); if (b) b.remove(); });
  async function install() {
    if (standalone()) return toast('You are already using the installed app.');
    if (bip) { bip.prompt(); const r = await bip.userChoice; bip = null; if (r && r.outcome === 'accepted') buzz([10, 40, 10]); return; }
    const d = dlgEl(); d.className = '';
    const desk = !phone() && !ios;
    d.innerHTML = `<h3>Install CORDO</h3>${cfg().installed ? '<p class="ok">CORDO is already installed on this device. Open it from the home screen or the apps list.</p>' : ''}${ios ? `<ol style="padding-left:20px;line-height:1.9"><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button at the bottom (the square with an arrow).</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol><p class="m">It opens full screen like any app, works offline and keeps you signed in.</p>` : desk ? `<ol style="padding-left:20px;line-height:1.9"><li>Open this page in <b>Chrome</b> or <b>Microsoft Edge</b>.</li><li>Click the <b>install icon</b> at the right end of the address bar (a small screen with a down arrow).</li><li>If you do not see it: <b>⋮</b> menu → <b>Cast, save and share</b> → <b>Install page as app</b> (Edge: <b>⋯</b> → <b>Apps</b> → <b>Install this site as an app</b>).</li></ol><p class="m">CORDO then opens in its own window from the Start menu, desktop or Dock, with no address bar.</p>` : `<ol style="padding-left:20px;line-height:1.9"><li>Open this page in <b>Chrome</b>.</li><li>Tap the <b>⋮</b> menu at the top right.</li><li>Choose <b>Install app</b> (or <b>Add to Home screen</b> → <b>Install</b>).</li></ol><p class="m">Or download the Android app from System → Mobile App.</p>`}<div class="dlgbar"><button class="b1" onclick="dlg.close()">OK</button></div>`;
    d.showModal();
  }
  function banner() {
    if (standalone() || !phone() || (cfg().noBanner && Date.now() - cfg().noBanner < 7 * 864e5) || document.getElementById('mobinst')) return;
    const b = document.createElement('div'); b.id = 'mobinst'; b.className = 'mob-inst noprint';
    b.innerHTML = `<img src="icons/icon-192.png" alt=""><div><b>Install the CORDO app</b><small>Full screen, faster, works offline</small></div><button class="b1 sm" id="mobinstb">Install</button><button class="mob-x" aria-label="Not now">✕</button>`;
    document.body.appendChild(b);
    b.querySelector('#mobinstb').onclick = () => { b.remove(); install(); };
    b.querySelector('.mob-x').onclick = () => { b.remove(); setc('noBanner', Date.now()); };
  }

  /* ---------- Back button: close the sheet / menu before leaving the page ---------- */
  let backing = false;
  const pushLayer = t => { if (!history.state || history.state.mob !== t) history.pushState({ mob: t }, '', location.href); };
  const popLayer = t => { if (!backing && history.state && history.state.mob === t) { backing = true; history.back(); setTimeout(() => backing = false, 400); } };
  addEventListener('popstate', () => {
    const d = dlgEl();
    if (d && d.open) { backing = true; d.close(); setTimeout(() => backing = false, 400); return; }
    if (document.body.classList.contains('mnav')) { document.body.classList.remove('mnav'); }
  });
  function watchLayers() {
    const d = dlgEl(); if (!d) return;
    new MutationObserver(() => { if (d.open) { pushLayer('dlg'); sheet(d); } else { d.style.transform = ''; popLayer('dlg'); } }).observe(d, { attributes: true, attributeFilter: ['open'] });
    new MutationObserver(() => { if (document.body.classList.contains('mnav')) pushLayer('nav'); else popLayer('nav'); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* ---------- bottom sheets: forms slide up on phones and can be dragged down to close ---------- */
  function sheet(d) {
    if (!phone() || !touch()) return;
    if (!d.querySelector(':scope > .sheet-h')) d.insertAdjacentHTML('afterbegin', '<div class="sheet-h noprint" aria-hidden="true"></div>');
  }
  (function dragSheet() {
    let y0 = 0, dy = 0, drag = false, d = null;
    document.addEventListener('touchstart', ev => {
      d = dlgEl(); if (!d || !d.open || !phone() || ev.touches.length !== 1) return;
      const t = ev.target, r = d.getBoundingClientRect(), y = ev.touches[0].clientY;
      if (!t || !t.closest || !d.contains(t) || t.closest('input,select,textarea,video,.pick,table')) return;
      if (!(t.closest('.sheet-h') || (d.scrollTop <= 0 && y - r.top < 70))) return;
      y0 = y; dy = 0; drag = true; d.style.transition = 'none';
    }, { passive: true });
    document.addEventListener('touchmove', ev => { if (!drag) return; dy = Math.max(0, ev.touches[0].clientY - y0); d.style.transform = `translateY(${dy}px)`; }, { passive: true });
    document.addEventListener('touchend', () => {
      if (!drag) return; drag = false; d.style.transition = '';
      if (dy > 110) { buzz(10); d.style.transform = 'translateY(100%)'; setTimeout(() => { d.close(); d.style.transform = ''; }, 160); } else d.style.transform = '';
    });
  })();

  /* ---------- swipe from the left edge for the menu, swipe left to close it ---------- */
  (function edge() {
    let x0 = 0, y0 = 0, mode = '';
    document.addEventListener('touchstart', ev => {
      if (!phone() || !on('swipe') || ev.touches.length !== 1) { mode = ''; return; } const t = ev.touches[0], d = dlgEl();
      if (d && d.open) { mode = ''; return; }
      mode = document.body.classList.contains('mnav') ? 'close' : t.clientX < 22 ? 'open' : ''; x0 = t.clientX; y0 = t.clientY;
    }, { passive: true });
    document.addEventListener('touchend', ev => {
      if (!mode) return; const t = ev.changedTouches[0], dx = t.clientX - x0, dy = Math.abs(t.clientY - y0);
      if (mode === 'open' && dx > 70 && dy < 60) { document.body.classList.add('mnav'); buzz(8); }
      if (mode === 'close' && dx < -80 && dy < 60) { document.body.classList.remove('mnav'); buzz(8); }
      mode = '';
    });
  })();

  /* ---------- pull down to refresh ---------- */
  (function ptr() {
    let y0 = 0, dy = 0, active = false; const el = document.createElement('div'); el.id = 'ptr'; el.className = 'noprint'; el.innerHTML = '<span>↓</span>';
    document.addEventListener('DOMContentLoaded', () => document.body.appendChild(el));
    if (document.body) document.body.appendChild(el);
    document.addEventListener('touchstart', ev => {
      const d = dlgEl(); active = false;
      if (!phone() || !on('ptr') || ev.touches.length !== 1 || (d && d.open) || document.body.classList.contains('mnav') || document.getElementById('lockscr')?.classList.contains('on')) return;
      if ((document.scrollingElement || document.documentElement).scrollTop > 0) return;
      if (near(ev, 'input,select,textarea,.pick,[style*="overflow"]')) return;
      y0 = ev.touches[0].clientY; dy = 0; active = true;
    }, { passive: true });
    document.addEventListener('touchmove', ev => {
      if (!active) return; dy = ev.touches[0].clientY - y0; if (dy <= 0) { el.style.transform = ''; el.classList.remove('show'); return; }
      const p = Math.min(dy, 120); el.classList.add('show'); el.style.transform = `translate(-50%,${p * .7}px) rotate(${p * 3}deg)`; el.classList.toggle('go', dy > 80);
    }, { passive: true });
    document.addEventListener('touchend', async () => {
      if (!active) return; active = false; const go_ = dy > 80; el.classList.remove('go');
      if (!go_) { el.style.transform = ''; el.classList.remove('show'); return; }
      buzz(12); el.classList.add('spin'); await refresh(); el.classList.remove('spin', 'show'); el.style.transform = '';
    });
  })();
  async function refresh() {
    try { if (typeof Cloud !== 'undefined' && Cloud.enabled && Cloud.status === 'error' && Cloud.retry) await Cloud.retry(); } catch (x) { }
    try { const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) r.update(); } catch (x) { }
    await new Promise(r => setTimeout(r, 350)); go(); badge(); toast('Up to date');
  }

  /* ---------- offline banner ---------- */
  function net() {
    let b = document.getElementById('mobnet');
    if (navigator.onLine) { if (b) { b.classList.add('ok'); b.textContent = 'Back online – syncing'; setTimeout(() => b && b.remove(), 2200); } return; }
    if (!b) { b = document.createElement('div'); b.id = 'mobnet'; b.className = 'mob-net noprint'; document.body.appendChild(b); }
    b.classList.remove('ok'); b.textContent = 'Offline – your work is saved on this device and syncs when you are back online';
  }
  addEventListener('online', net); addEventListener('offline', net);

  /* ---------- keep the screen on (scanning, stock take) ---------- */
  let wl = null;
  async function awake(onOff) {
    try { if (onOff && on('awake') && 'wakeLock' in navigator) { if (!wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } } else if (!onOff && wl) { await wl.release(); wl = null; } } catch (x) { }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (scanning || (typeof camOn !== 'undefined' && camOn))) awake(true); });

  /* ---------- camera scanning: any stone label, from anywhere ---------- */
  let zx = null, zxP = null, stream = null, scanning = false;
  const loadZx = () => zxP || (zxP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.20.0/umd/index.min.js'; s.onload = () => res(window.ZXing); s.onerror = () => { zxP = null; rej(new Error('The scanner could not load. Check the internet connection once; after that it works offline.')); }; document.head.appendChild(s); }));
  function stopScan() { scanning = false; try { if (zx) zx.reset(); } catch (x) { } zx = null; if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } awake(false); }
  async function scan(onCode) {
    const d = dlgEl(); d.className = ''; let torch = false;
    d.innerHTML = `<h3>Scan a stone label</h3><div class="scanbox"><video id="scv" playsinline muted></video><div class="scanframe"></div></div><p class="m" id="scm" style="text-align:center">Point the camera at the barcode or QR code on the label.</p><div class="bar" style="justify-content:center"><input id="scq" onkeydown="if(event.key==='Enter')Mob._typed()" placeholder="…or type the stone code" style="max-width:220px" autocomplete="off" autocapitalize="characters"><button onclick="Mob._typed()">Find</button><button id="sct" style="display:none">🔦 Light</button></div><div class="dlgbar"><button class="b1" onclick="dlg.close()">Done</button></div>`;
    d.onclose = () => { stopScan(); d.onclose = null; };
    d.showModal(); scanning = true; awake(true);
    const hit = code => { code = String(code || '').trim().toUpperCase(); if (!code) return; buzz([15, 40, 15]); const m = document.getElementById('scm'); if (m) m.innerHTML = 'Read <b>' + e(code) + '</b>'; (onCode || found)(code); };
    Mob._typed = () => hit((document.getElementById('scq') || {}).value);
    const v = document.getElementById('scv'), msg = t => { const m = document.getElementById('scm'); if (m) m.textContent = t; };
    try {
      if ('BarcodeDetector' in window) {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); v.srcObject = stream; await v.play();
        const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities ? tr.getCapabilities() : {};
        if (cap.torch) { const b = document.getElementById('sct'); b.style.display = ''; b.onclick = () => { torch = !torch; tr.applyConstraints({ advanced: [{ torch }] }).catch(() => { }); }; }
        const det = new BarcodeDetector({ formats: ['code_39', 'code_128', 'qr_code', 'ean_13'] }); let last = '', lt = 0;
        const loop = async () => { if (!scanning) return; try { const r = await det.detect(v); if (r.length) { const c = r[0].rawValue, n = Date.now(); if (c !== last || n - lt > 2500) { last = c; lt = n; hit(c); } } } catch (x) { } setTimeout(loop, 200); }; loop();
      } else {
        msg('Starting the camera…'); const Z = await loadZx(); if (!scanning) return;
        zx = new Z.BrowserMultiFormatReader(); let last = '', lt = 0;
        await zx.decodeFromConstraints({ video: { facingMode: 'environment' } }, v, r => { if (r) { const c = r.getText(), n = Date.now(); if (c !== last || n - lt > 2500) { last = c; lt = n; hit(c); } } });
        msg('Point the camera at the barcode or QR code on the label.');
      }
    } catch (x) { stopScan(); msg(/denied|NotAllowed/i.test(x.name + x.message) ? 'Camera permission was refused. Allow the camera for this app in the phone settings, or type the code.' : (/scanner could not load/.test(x.message || '') ? x.message + ' Meanwhile, type the code.' : 'Could not open the camera (' + (x.message || x) + '). Type the code instead.')); }
  }
  function found(code) {
    const s = D.stones.find(z => String(z.code || '').toUpperCase() === code) || D.stones.find(z => String(z.cert || '').toUpperCase() === code);
    if (s) { stopScan(); const d = dlgEl(); d.onclose = null; d.close(); setTimeout(() => stoneView(s.id), 60); return; }
    const m = document.getElementById('scm'); if (m) m.innerHTML = 'No stone with code <b>' + e(code) + '</b>. Keep scanning or type the code.'; buzz([40, 30, 40]);
  }

  /* ---------- share sheet ---------- */
  async function share(o) {
    try {
      if (navigator.share) { const x = { title: o.title, text: o.text }; if (o.files && o.files.length && navigator.canShare && navigator.canShare({ files: o.files })) x.files = o.files; if (o.url) x.url = o.url; await navigator.share(x); return true; }
    } catch (x) { if (x && x.name === 'AbortError') return false; }
    shareTxt(o.text); return false;
  }
  async function photoFile(v, name) {
    try { if (!v) return null; if (typeof v === 'string' && v.startsWith('data:')) { const b = await (await fetch(v)).blob(); return new File([b], name + '.' + ((b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')), { type: b.type }); } } catch (x) { }
    return null;
  }
  async function shareStone(id) {
    const s = S(id); if (!s || !s.id) return;
    const t = [`${s.type || 'Gem'} ${s.carats ? ct(s.carats) + ' ct' : ''}`.trim(), [s.shape, s.color, s.origin, s.treatment].filter(Boolean).join(' · '), s.cert ? 'Certificate: ' + (s.lab || '') + ' ' + s.cert : '', s.price ? 'Price: ' + rs(s.price) : '', 'Ref ' + s.code, (D.co && D.co.name) || ''].filter(Boolean).join('\n');
    const ph = s.photo || (s.photos && s.photos[0]); /* a photo kept on this device is a data: URL; Drive photos are shared as text only */
    const f = await photoFile(ph, s.code); share({ title: s.code, text: t, files: f ? [f] : [] });
  }
  function shareInvoice(id) {
    const s = D.sales.find(x => x.id == id); if (!s) return; const t = saleTotal(s);
    const L = s.items.map(i => { const z = S(i.stone); return `• ${z.code} ${z.type || ''} ${z.carats ? ct(z.carats) + 'ct' : ''} – ${rs(i.price)}`; });
    share({ title: 'Invoice ' + s.no, text: [((D.co && D.co.name) || '') + ' – Invoice ' + s.no, s.date + ' · ' + P(s.party), '', ...L, '', s.disc ? 'Discount: ' + rs(s.disc) : '', 'Total: ' + rs(t), 'Paid: ' + rs(s.paid), t - s.paid > 0.5 ? 'Balance due: ' + rs(t - s.paid) : 'Fully paid. Thank you!'].filter(x => x !== '').join('\n') });
  }
  /* add Share buttons to the invoice and stone screens */
  function addShareButtons() {
    const d = dlgEl(); if (!d || !d.open || !navigator.share) return; const bar = d.querySelector('.dlgbar'); if (!bar || bar.querySelector('.mob-sh')) return;
    const wa = bar.querySelector('[onclick^="waInvoice("]'); if (wa) { const id = wa.getAttribute('onclick').match(/'([^']+)'/)[1]; wa.insertAdjacentHTML('beforebegin', `<button class="mob-sh" onclick="Mob.shareInvoice('${id}')">Share</button>`); return; }
    const lb = d.querySelector('[onclick^="printLabels(["]'); if (lb) { const m = lb.getAttribute('onclick').match(/\['([^']+)'\]/); if (m) bar.insertAdjacentHTML('afterbegin', `<button class="mob-sh" onclick="Mob.shareStone('${m[1]}')">Share</button>`); }
  }

  /* ---------- notifications and app badge ---------- */
  const DIG = 'gem-digest';
  function dueList() {
    const t = today(), tm = new Date(Date.now() + 864e5), tom = tm.getFullYear() + '-' + String(tm.getMonth() + 1).padStart(2, '0') + '-' + String(tm.getDate()).padStart(2, '0'), out = [];
    (D.chq || []).filter(c => c.status === 'Pending' && !c.voidAll && !c.endorse && c.date <= tom).forEach(c => out.push({ id: 'chq:' + c.id + ':' + c.date, date: c.date <= t ? t : c.date, t: (c.type === 'Received' ? 'Cheque to deposit: ' : 'Our cheque due: ') + rs(c.amt), b: `${c.no} · ${c.party ? P(c.party) : c.payee || ''} · ${c.date < t ? 'overdue since ' + c.date : c.date === t ? 'today' : 'tomorrow'}`, u: '#cheques' }));
    (D.memo || []).filter(m => !m.closed && m.due && m.due <= tom).forEach(m => out.push({ id: 'memo:' + m.id + ':' + m.due, date: m.due <= t ? t : m.due, t: 'Memo due back: ' + m.no, b: P(m.party) + ' · ' + (m.due < t ? 'overdue since ' : 'due ') + m.due, u: '#memo' }));
    (D.prom || []).filter(p => p.date && p.date <= tom).forEach(p => out.push({ id: 'prom:' + (p.id || p.ref) + ':' + p.date, date: p.date <= t ? t : p.date, t: p.kind === 'sales' || p.kind === 'osales' ? 'Payment promised: ' + rs(p.amt) : 'Planned payment: ' + rs(p.amt), b: 'Due ' + p.date, u: '#collections' }));
    (D.tasks || []).filter(k => !k.done && k.due && k.due <= t).slice(0, 10).forEach(k => out.push({ id: 'task:' + k.id + ':' + k.due, date: t, t: 'Task due: ' + (k.t || k.title || k.text || 'task'), b: k.due < t ? 'Overdue since ' + k.due : 'Due today', u: '#tasks' }));
    return out;
  }
  async function digest() {
    try { const L = dueList(), c = await caches.open(DIG); await c.put('/__digest', new Response(JSON.stringify({ at: Date.now(), today: today(), items: L, icon: 'icons/icon-192.png' }), { headers: { 'content-type': 'application/json' } })); return L; } catch (x) { return dueList(); }
  }
  async function notifyNow(force) {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !on('notify')) return 0;
    const L = await digest(), t = today(); let shown = {}, cache = null; try { cache = await caches.open(DIG); const r = await cache.match('/__shown'); if (r) shown = await r.json(); } catch (x) { }
    Object.keys(shown).forEach(k => { if (shown[k] < t) delete shown[k]; });
    const todo = L.filter(x => x.date <= t && (force || !shown[x.id])); if (!todo.length) return 0;
    const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return 0;
    const show = (title, o) => reg.showNotification(title, Object.assign({ icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', renotify: false }, o));
    if (todo.length > 4) await show(todo.length + ' things need you today', { body: todo.slice(0, 4).map(x => x.t).join('\n') + '\n…', tag: 'gem-sum', data: { url: '#alerts' } });
    else for (const x of todo) await show(x.t, { body: x.b, tag: x.id, data: { url: x.u } });
    todo.forEach(x => shown[x.id] = t); try { if (cache) await cache.put('/__shown', new Response(JSON.stringify(shown))); } catch (x) { }
    return todo.length;
  }
  async function notifyOn() {
    if (!('Notification' in window)) return alert(ios && !standalone() ? 'On iPhone, install the app first (Share → Add to Home Screen), then open it from the home screen and turn notifications on there.' : 'This browser cannot show notifications.');
    const p = await Notification.requestPermission(); if (p !== 'granted') return alert('Notifications were not allowed. Allow them for this app in the phone or browser settings.');
    setc('notify', true); try { const r = await navigator.serviceWorker.ready; if (r.periodicSync) { const st = await navigator.permissions.query({ name: 'periodic-background-sync' }); if (st.state === 'granted') await r.periodicSync.register('gem-due', { minInterval: 6 * 3600e3 }); } } catch (x) { }
    await digest(); toast('Notifications are on'); go();
  }
  async function testNote() { const r = await navigator.serviceWorker.getRegistration(); if (!r || Notification.permission !== 'granted') return alert('Turn notifications on first.'); r.showNotification('CORDO notifications work', { body: 'You will be told about cheques, memos and promised payments that fall due.', icon: 'icons/icon-192.png', tag: 'gem-test', data: { url: '#mobile' } }); }
  function badge() {
    try { if (!('setAppBadge' in navigator)) return; const n = typeof alerts === 'function' ? alerts().filter(a => a[0] === 'bad').length : 0; n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch (x) { }
  }

  /* ---------- fingerprint / face unlock (on top of the PIN) ---------- */
  const FP = 'gem_fp', b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), rnd = n => crypto.getRandomValues(new Uint8Array(n));
  async function bioOk() { try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (x) { return false; } }
  async function bioEnrol() {
    if (!window.lockIsSet || !lockIsSet()) return alert('Set a screen-lock PIN first (System Health → Screen lock). Fingerprint unlock works on top of the PIN, so the PIN is the backup.');
    if (!(await bioOk())) return alert('This phone or browser has no fingerprint / face unlock available to apps.');
    try {
      const c = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'CORDO' }, user: { id: rnd(16), name: (window.Me && Me.email) || 'gem-erp', displayName: 'CORDO screen lock' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } });
      localStorage.setItem(FP, b64(c.rawId)); buzz([10, 40, 10]); toast('Fingerprint / face unlock is on'); go();
    } catch (x) { if (x.name !== 'NotAllowedError') alert('Could not set it up: ' + (x.message || x)); }
  }
  function bioOff() { localStorage.removeItem(FP); toast('Fingerprint / face unlock is off'); go(); }
  async function bioUnlock() {
    const id = localStorage.getItem(FP); if (!id) return false;
    try { const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(id) }], userVerification: 'required', timeout: 60000 } }); if (a) { buzz(10); window.lockOpen && lockOpen(); return true; } } catch (x) { }
    return false;
  }
  function watchLock() {
    const hook = () => {
      const o = document.getElementById('lockscr'); if (!o || !o.classList.contains('on') || !localStorage.getItem(FP) || o.querySelector('#lkbio')) return;
      const b = o.querySelector('#lkb'); if (!b) return;
      b.insertAdjacentHTML('beforebegin', '<button id="lkbio" class="big" style="margin-bottom:8px">☝ Use fingerprint / face</button>');
      o.querySelector('#lkbio').onclick = bioUnlock; if (!document.hidden) setTimeout(bioUnlock, 300);
    };
    new MutationObserver(hook).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  /* ---------- shortcut actions from the home-screen icon (long press) ---------- */
  function action() {
    const a = new URLSearchParams(location.search).get('a'); if (!a) return;
    history.replaceState(null, '', location.pathname + location.hash);
    setTimeout(() => { try { ({ scan: () => scan(), sale: () => saleForm(), expense: () => expForm(), cheque: () => chqForm(), search: () => gsearch() }[a] || (() => { }))(); } catch (x) { } }, 700);
  }

  /* ---------- settings page ---------- */
  pages.mobile = function () {
    const perm = 'Notification' in window ? Notification.permission : 'none', fp = !!localStorage.getItem(FP), sw = (k, l, d) => `<label class="mob-sw"><span><b>${l}</b><small class="m">${d}</small></span><input type="checkbox" ${on(k) ? 'checked' : ''} onchange="Mob.set('${k}',this.checked)"><i></i></label>`;
    const apk = 'https://github.com/' + (location.hostname.split('.')[0] || '') + '/' + (location.pathname.split('/')[1] || '') + '/releases/latest/download/gem-erp.apk';
    return `<h1>Mobile App</h1>
    <div class="card mob-hero"><img src="icons/icon-192.png" alt=""><div><h3 style="margin:0">${standalone() ? (twa() ? 'You are using the Android app' : 'You are using the installed app') : 'Install CORDO on this device'}</h3><p class="m" style="margin:4px 0 10px">${standalone() ? 'Full screen, works offline, keeps you signed in. Updates arrive by themselves.' : 'Full screen like any app, faster to open, works offline and updates by itself.'}</p>${standalone() ? '' : '<button class="b1" onclick="Mob.install()">Install app</button>'}</div></div>
    <div class="card"><h3>Notifications</h3><p class="m">Cheques to deposit or due to be paid, memos due back, promised payments and tasks due – shown on the phone, also when the app is closed (Android, installed app).</p>
      <div class="bar">${perm === 'granted' && on('notify') ? '<b style="color:var(--g)">✔ On</b><button onclick="Mob.testNote()">Send a test</button><button onclick="Mob.notifyNow(true)">Show what is due now</button><button onclick="Mob.set(\'notify\',false)">Turn off</button>' : perm === 'denied' ? '<span class="bad">Blocked in the phone or browser settings. Allow notifications for this app there.</span>' : '<button class="b1" onclick="Mob.notifyOn()">Turn on notifications</button>'}</div></div>
    <div class="card"><h3>Fingerprint / face unlock</h3><p class="m">Unlock the screen lock with your fingerprint or face instead of typing the PIN. The PIN stays as the backup.</p><div class="bar" id="mobbio">${fp ? '<b style="color:var(--g)">✔ On for this device</b><button onclick="Mob.bioOff()">Turn off</button>' : '<button class="b1" onclick="Mob.bioEnrol()">Set up fingerprint / face unlock</button>'}</div></div>
    <div class="card"><h3>Scanning</h3><p class="m">Scan the barcode or QR code on a stone label to open that stone. Works on Android and iPhone. Also from the Scan button in the bottom bar.</p><div class="bar"><button class="b1" onclick="Mob.scan()">📷 Scan a stone now</button></div></div>
    <div class="card"><h3>Behaviour</h3>
      ${sw('haptic', 'Vibrate on taps', 'A short buzz when you tap buttons, scan a label or save.')}
      ${sw('ptr', 'Pull down to refresh', 'Pull the page down from the top to refresh and check for updates.')}
      ${sw('swipe', 'Swipe from the left edge for the menu', 'Swipe left inside the menu to close it.')}
      ${sw('awake', 'Keep the screen on while scanning', 'The phone does not go to sleep while the camera is scanning.')}</div>
    <div class="card"><h3>Android app</h3><p class="m">The Android app opens this same app full screen, with its own icon, notifications and fingerprint unlock. Improvements reach it by themselves; there is nothing to reinstall.</p>
      <div class="bar"><a class="b1" style="text-decoration:none;padding:10px 16px;border-radius:12px" href="${e(apk)}">⬇ Download the Android app</a></div>
      <p class="m">Open this page on the Android phone and tap the button; allow “install unknown apps” once. On iPhone: open the app in Safari, tap Share, then Add to Home Screen. On a computer: open it in Chrome or Edge and press Install in the address bar.</p></div>`;
  };

  /* ---------- start ---------- */
  function start() {
    setc('visits', (cfg().visits || 0) + 1);
    document.documentElement.classList.toggle('is-app', standalone()); document.documentElement.classList.toggle('is-touch', touch()); document.documentElement.classList.toggle('is-ios', ios);
    watchLayers(); watchLock(); action(); net();
    new MutationObserver(addShareButtons).observe(dlgEl() || document.body, { childList: true, subtree: false, attributes: true, attributeFilter: ['open'] });
    setTimeout(() => { banner(); topBtn(); badge(); notifyNow(); }, 2500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { badge(); notifyNow(); } });
    setInterval(() => { if (!document.hidden) notifyNow(); }, 30 * 60000);
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', ev => { if (ev.data && ev.data.go) { location.hash = ev.data.go.replace(/^#/, ''); } });
    /* the Stock Take camera keeps the screen on too */
    if (typeof camOpen === 'function') { const o = camOpen; camOpen = async function () { awake(true); const d = dlgEl(); await o.apply(this, arguments); const c = d.onclose; d.onclose = () => { awake(false); c && c(); }; }; }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  return { install, scan, stopScan, share, shareStone, shareInvoice, notifyOn, notifyNow, testNote, badge, digest, bioEnrol, bioOff, bioUnlock, buzz, refresh, set: (k, v) => { setc(k, v); if (k === 'notify' && !v) toast('Notifications are off'); go(); }, standalone, _typed: () => { } };
})();
window.Mob = Mob;
NAV.push(['mobile', 'Mobile App']);
/* show it in the System menu, after File Storage */
try { const g = GROUPS.find(x => x.id === 'system'); if (g && !g.p.includes('mobile')) g.p.splice(Math.max(0, g.p.indexOf('storage') + 1), 0, 'mobile'); PD.mobile = 'Install the app, notifications, fingerprint unlock, scanning, Android APK'; } catch (x) { }
