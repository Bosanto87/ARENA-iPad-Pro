/* ARENA — 18-font.js — Carattere dei testi: quello della palette, quello delle dispense
   o i font personali caricati dal dispositivo.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine).
   I font personali restano in IndexedDB su questo dispositivo: non entrano nei backup,
   nei profili esportati né nel sito, perché la loro licenza non permette di distribuirli. */
'use strict';

const USER_FONTS_KEY = 'sim_font_utente'; // [{ role, weight, italic, name, buf }]
const USER_FONT_MAX = 2 * 1024 * 1024;
let _userFaces = [];

function setTextFont(name) {
  document.documentElement.setAttribute('data-font', ['palette', 'sistema'].includes(name) ? name : 'dispense');
  try { localStorage.setItem('fontPref', name); } catch (e) { /* preferenza solo per questa sessione */ }
  document.querySelectorAll('[data-font-opt]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.fontOpt === name)));
  requestAnimationFrame(moveDockIndicator); // i font cambiano larghezza alle voci
}

/* Legge dal file quanto serve per assegnarlo: nome, peso, larghezza e corsivo
   (tabelle OpenType «name» e «OS/2»). Un file che non è un font genera un errore. */
function readFontInfo(buf) {
  const v = new DataView(buf), sig = v.getUint32(0);
  if (sig !== 0x00010000 && sig !== 0x4F54544F) throw new Error('formato non riconosciuto');
  const tables = {};
  for (let i = 0, n = v.getUint16(4); i < n; i++) {
    const p = 12 + i * 16;
    tables[String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3))] = v.getUint32(p + 8);
  }
  const os2 = tables['OS/2'], nameT = tables.name;
  if (!os2 || !nameT) throw new Error('font incompleto');
  let name = '';
  const strings = nameT + v.getUint16(nameT + 4);
  for (let i = 0, n = v.getUint16(nameT + 2); i < n && !name; i++) {
    const p = nameT + 6 + i * 12;
    if (v.getUint16(p) !== 3 || v.getUint16(p + 6) !== 4) continue; // piattaforma Windows, nome completo
    const len = v.getUint16(p + 8), off = strings + v.getUint16(p + 10);
    for (let k = 0; k < len; k += 2) name += String.fromCharCode(v.getUint16(off + k));
  }
  return {
    name: name || 'Font',
    weight: Math.min(1000, Math.max(1, v.getUint16(os2 + 4))),
    condensed: v.getUint16(os2 + 6) < 5 || /cond|narr/i.test(name),
    italic: !!(v.getUint16(os2 + 62) & 1),
    role: /serif/i.test(name) && !/sans/i.test(name) ? 'Serif' : 'Sans',
  };
}
// «FedraSerifAPro-Book» → «Fedra Serif A Pro», «Clan Pro News» → «Clan Pro»
const _familyName = n => n.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
  .replace(/[\s-]+(Black|Bold|Book|Italic|Medium|News|Normal|Regular|Thin|Ultra|Light)\b.*$/i, '');
async function _applyUserFonts(list) {
  _userFaces.forEach(f => document.fonts.delete(f));
  _userFaces = [];
  for (const f of list) {
    try {
      const face = new FontFace(`Arena Utente ${f.role}`, f.buf, { weight: String(f.weight), style: f.italic ? 'italic' : 'normal' });
      document.fonts.add(await face.load());
      _userFaces.push(face);
    } catch (e) { console.warn('[font]', f.name, e); }
  }
  const info = el('userFontInfo');
  if (info) info.textContent = _userFaces.length
    ? `In uso: ${[...new Set(list.map(f => _familyName(f.name)))].join(', ')}`
    : 'Restano solo su questo dispositivo.';
  el('btnUserFontClear').hidden = !_userFaces.length;
  requestAnimationFrame(moveDockIndicator);
}
async function loadUserFonts(files) {
  const old = (await IDB.get(USER_FONTS_KEY)) || [];
  const byName = new Map(old.map(f => [f.name, f]));
  let added = 0, skipped = 0;
  for (const file of files) {
    try {
      if (file.size > USER_FONT_MAX) throw new Error('file troppo grande');
      const buf = await file.arrayBuffer(), info = readFontInfo(buf);
      // Le versioni strette hanno lo stesso peso di quelle normali e le sostituirebbero
      if (info.condensed) { skipped++; continue; }
      byName.set(info.name, { ...info, buf }); added++;
    } catch { skipped++; }
  }
  if (!added) { toast('Nessun font utilizzabile: scegli file .ttf o .otf', 'warning', 4000); return; }
  const list = [...byName.values()];
  await IDB.set(USER_FONTS_KEY, list);
  await _applyUserFonts(list);
  setTextFont('dispense');
  toast(`Font caricati: ${added}${skipped ? `, saltati: ${skipped}` : ''}`, 'success', 3600);
}
async function initFonts() {
  let pref = 'dispense';
  try { pref = localStorage.getItem('fontPref') || pref; } catch (e) { /* resta il predefinito */ }
  setTextFont(pref);
  document.querySelectorAll('[data-font-opt]').forEach(b => b.addEventListener('click', () => setTextFont(b.dataset.fontOpt)));
  el('btnUserFont')?.addEventListener('click', () => el('userFontInput').click());
  el('userFontInput')?.addEventListener('change', e => { loadUserFonts([...e.target.files]); e.target.value = ''; });
  el('btnUserFontClear')?.addEventListener('click', async () => {
    await IDB.set(USER_FONTS_KEY, []);
    await _applyUserFonts([]);
    toast('Font personali rimossi', 'info');
  });
  await _applyUserFonts((await IDB.get(USER_FONTS_KEY)) || []);
}
