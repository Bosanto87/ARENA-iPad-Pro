/* ARENA — 12-sincronizzazione.js — Caricamento automatico dei JSON da database_domande/
   e registrazione del service worker (uso offline e installazione come app).
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* Il browser non può elencare una cartella da solo. Quando l'app è servita via
   http (python -m http.server, server locale, hosting) proviamo, in ordine:
   1) l'elenco HTML che i server statici generano per le cartelle;
   2) database_domande/indice.json → ["file1.json", "file2.json"] (per server senza elenco).
   È l'unico modo per aggiungere domande: niente file scelti a mano, che creerebbero doppioni.
   Aperta come file:// la fetch fallisce: serve il sito o «Avvia ARENA.bat». */
const AUTOLOAD_DIR = 'database_domande/';
const AUTOLOAD_KEY = 'sim_autoload';

// Impronta veloce (FNV-1a 32 bit): basta per capire se un file è cambiato
function _fingerprint(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16) + ':' + text.length;
}

async function _listQuestionFiles() {
  // Prima l'elenco della cartella (python http.server lo genera): evita un 404
  // in console quando indice.json non esiste. Poi, come riserva, indice.json.
  try {
    const r = await fetch(AUTOLOAD_DIR, { cache: 'no-store' });
    if (r.ok) {
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const names = [...new Set([...doc.querySelectorAll('a[href]')]
        .map(a => decodeURIComponent(a.getAttribute('href').split(/[?#]/)[0]).split('/').pop())
        .filter(n => /\.json$/i.test(n) && n.toLowerCase() !== 'indice.json'))];
      if (names.length) return names;
    }
  } catch { /* server senza elenco delle cartelle */ }
  try {
    const r = await fetch(AUTOLOAD_DIR + 'indice.json', { cache: 'no-store' });
    if (r.ok) {
      const list = await r.json();
      if (Array.isArray(list)) return list.filter(n => typeof n === 'string' && /\.json$/i.test(n));
    }
  } catch { /* nessun indice */ }
  return [];
}

/* Unisce solo i file nuovi o modificati dall'ultima apertura, così all'avvio
   non compaiono avvisi «0 domande aggiunte» per file già caricati. */
async function autoLoadQuestionFiles() {
  if (!/^https?:$/.test(location.protocol)) return;
  const names = await _listQuestionFiles();
  if (!names.length) return;
  const known = (await IDB.get(AUTOLOAD_KEY)) || {};
  const results = [];
  for (const name of names) {
    try {
      const r = await fetch(AUTOLOAD_DIR + encodeURIComponent(name), { cache: 'no-store' });
      if (!r.ok) continue;
      const text = await r.text();
      const fp = _fingerprint(text);
      // L'impronta uguale non basta: dopo «Cancella tutto» o l'importazione di un
      // profilo le domande del file possono mancare e vanno ricaricate.
      const prefix = name.replace(/\.json$/i, '') + '__';
      if (known[name] === fp && S.db.some(q => String(q.id_domanda).startsWith(prefix))) continue;
      const json = JSON.parse(text);
      const arr = Array.isArray(json) ? json : json.domande || json.questions || Object.values(json).find(v => Array.isArray(v)) || [];
      if (arr.length) results.push({ name, stem: name.replace(/\.json$/i, ''), data: arr });
      known[name] = fp;
    } catch { toast(`${name}: JSON non valido nella cartella`, 'error', 5000); }
  }
  lsSet(AUTOLOAD_KEY, known);
  if (results.length) mergeDb(results);
}

async function reloadQuestions() {
  await autoLoadQuestionFiles();
  if (!S.db.length) toast('Le domande non arrivano: controlla la connessione', 'warning', 4000);
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('[sw] registrazione non riuscita:', e));
}

document.addEventListener('DOMContentLoaded', registerServiceWorker);
// autoLoadQuestionFiles() parte da init() (11-colonne-calendario.js), dopo loadState.
