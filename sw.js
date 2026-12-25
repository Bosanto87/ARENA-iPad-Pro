/* ARENA — service worker (PWA iPadOS/iOS + desktop).
   Network-first per aggiornare i file; fallback cache per uso offline.
   Il database ufficiale è precached insieme all'app shell, così il primo avvio
   installato può caricare il pool anche senza una successiva connessione. */
'use strict';

const V = '7'; // stesso numero di ?v= in index.html
const CACHE = `arena-v${V}`;
const SHELL = [
  './', './index.html', `./style.css?v=${V}`, './manifest.webmanifest',
  './icone/arena.svg', './icone/arena-180.png', './icone/arena-192.png', './icone/arena-512.png',
  './database_domande/indice.json', './database_domande/BIOLOGIA_APPLICATA_GENETICA.json',
  './database_domande/AGGIUNTE_BIOLOGIA_PIPITONE_v16.json', './database_domande/AGGIUNTE_BIOLOGIA_PIPITONE_v17.json',
  `./js/01-base.js?v=${V}`, `./js/02-interfaccia.js?v=${V}`, `./js/03-dati.js?v=${V}`, `./js/04-dashboard.js?v=${V}`,
  `./js/05-avvio-quiz.js?v=${V}`, `./js/06-domanda.js?v=${V}`, `./js/07-motore-quiz.js?v=${V}`, `./js/08-risultati.js?v=${V}`,
  `./js/09-pannelli.js?v=${V}`, `./js/10-flashcard-avvio.js?v=${V}`, `./js/11-colonne-calendario.js?v=${V}`,
  `./js/12-sincronizzazione.js?v=${V}`, `./js/13-mazzi.js?v=${V}`, `./js/14-extra.js?v=${V}`, `./js/15-ipados.js?v=${V}`,
  `./js/16-capitoli.js?v=${V}`, `./js/17-sessione.js?v=${V}`, `./js/18-font.js?v=${V}`, `./js/19-registro.js?v=${V}`, './capitoli.json',
  './fonts/encode-sans.woff2', './fonts/commissioner-greco.woff2', './fonts/source-serif-4.woff2', './fonts/source-serif-4-greco.woff2',
  './fonts/bricolage-grotesque.woff2', './fonts/geist.woff2', './fonts/instrument-serif.woff2',
  './fonts/inter.woff2', './fonts/manrope.woff2', './fonts/sora.woff2',
  './fonts/mono/geist-mono-400.woff2', './fonts/mono/geist-mono-500.woff2', './fonts/mono/geist-mono-600.woff2', './fonts/mono/ibm-plex-mono-400.woff2', './fonts/mono/ibm-plex-mono-500.woff2', './fonts/mono/ibm-plex-mono-600.woff2', './fonts/mono/jetbrains-mono-400.woff2', './fonts/mono/jetbrains-mono-500.woff2', './fonts/mono/jetbrains-mono-600.woff2', './fonts/mono/jetbrains-mono-700.woff2'
];

self.addEventListener('install', e => {
  // allSettled: un file mancante non deve impedire l'installazione
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return;
  e.respondWith(
    // La pagina si ricontrolla sempre col server: è lei a indicare le versioni degli altri file
    (req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache' }) : fetch(req)).then(res => {
      if (res.ok || res.type === 'opaque') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
