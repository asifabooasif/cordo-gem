/* CORDO :: core/brand.js
   The product is CORDO. The business using it (the client) keeps its own name and logo everywhere its records appear;
   CORDO's name and mark appear on the sign-in screen, the app icon, install prompts, the menu footer and printouts. */
(function (g) {
  const POLY = '358.9,170 293.4,117.4 178.6,117.4 97.4,198.6 97.4,313.4 178.6,394.6 293.4,394.6 358.9,342';
  const GEM = '<g transform="translate(392 256)"><polygon points="-46,-14 -24,-44 24,-44 46,-14 0,52" fill="#a5f3fc"/><polygon points="-46,-14 46,-14 0,52" fill="#22d3ee"/><polygon points="-24,-44 24,-44 12,-14 -12,-14" fill="#ecfeff"/><path d="M-24 -44 L-12 -14 L0 52 L12 -14 L24 -44 M-46 -14 H46" stroke="#0e7490" stroke-opacity=".55" stroke-width="3" fill="none" stroke-linejoin="round"/></g>';
  let n = 0;
  /* the CORDO mark: rounded tile with the open octagon "C" and a cut gem */
  function mark(sz, plain) {
    const id = 'cg' + (++n);
    return `<svg class="bm cordo-mark" width="${sz || 28}" height="${sz || 28}" viewBox="0 0 512 512" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset=".55" stop-color="#4338ca"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>${plain ? '' : `<rect width="512" height="512" rx="112" fill="url(#${id})"/>`}<polyline points="${POLY}" fill="none" stroke="${plain ? 'currentColor' : '#fff'}" stroke-width="58" stroke-linecap="round" stroke-linejoin="round"/>${GEM}</svg>`;
  }
  const word = cls => `<span class="cordo-word ${cls || ''}">CORDO</span>`;
  const client = () => (g.D && D.co && D.co.name) || '';
  g.CORDO = { name: 'CORDO', tag: 'Gem business suite', mark, word, client, title: page => [page, client() || 'CORDO'].filter(Boolean).join(' · ') + (client() ? ' — CORDO' : '') };
  /* printouts: a small line under every printed report and document (added by the letterhead footer, lf) */
  g.CORDO.foot = () => `<div class="cordo-foot">Prepared with ${mark(12)} <b>CORDO</b></div>`;
})(window);
