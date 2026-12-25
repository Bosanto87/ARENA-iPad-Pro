/* ARENA — service worker (PWA iPadOS/iOS + desktop).
   Network-first per aggiornare i file; fallback cache per uso offline.
   Il database ufficiale è precached insieme all'app shell, così il primo avvio
   installato può caricare il pool anche senza una successiva connessione. */
'use strict';

const CACHE = 'arena-v5-ipad';
const SHELL = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './icone/arena.svg', './icone/arena-180.png', './icone/arena-192.png', './icone/arena-512.png',
  './database_domande/indice.json', './database_domande/BIOLOGIA_APPLICATA_GENETICA.json',
  './database_domande/AGGIUNTE_BIOLOGIA_PIPITONE_v16.json', './database_domande/AGGIUNTE_BIOLOGIA_PIPITONE_v17.json',
  './js/01-base.js', './js/02-interfaccia.js', './js/03-dati.js', './js/04-dashboard.js',
  './js/05-avvio-quiz.js', './js/06-domanda.js', './js/07-motore-quiz.js', './js/08-risultati.js',
  './js/09-pannelli.js', './js/10-flashcard-avvio.js', './js/11-colonne-calendario.js',
  './js/12-sincronizzazione.js', './js/13-mazzi.js', './js/14-extra.js', './js/15-ipados.js',
  './fonts/bricolage-grotesque.woff2', './fonts/geist.woff2', './fonts/instrument-serif.woff2',
  './fonts/inter.woff2', './fonts/manrope.woff2', './fonts/sora.woff2',
  './fonts/mono/geist-mono-400.woff2', './fonts/mono/geist-mono-500.woff2', './fonts/mono/geist-mono-600.woff2', './fonts/mono/ibm-plex-mono-400.woff2', './fonts/mono/ibm-plex-mono-500.woff2', './fonts/mono/ibm-plex-mono-600.woff2', './fonts/mono/jetbrains-mono-400.woff2', './fonts/mono/jetbrains-mono-500.woff2', './fonts/mono/jetbrains-mono-600.woff2', './fonts/mono/jetbrains-mono-700.woff2'
];

self.addEventListener('install', e => {
  // allSettled: un file mancante non deve impedire l'installazione
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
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
    fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
