/* ARENA — iPadOS/Safari enhancements.
   Non modifica i dati né la logica del quiz: migliora solo viewport, focus e
   aggiornamento del layout quando cambiano orientamento o tastiera virtuale. */
'use strict';
(function () {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (!coarse) return;

  let resizeQueued = false;
  const notifyResize = () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      window.dispatchEvent(new Event('resize'));
      document.documentElement.classList.toggle('is-standalone',
        window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);
    });
  };

  window.addEventListener('orientationchange', () => setTimeout(notifyResize, 180), { passive: true });
  window.addEventListener('pageshow', notifyResize, { passive: true });
  window.visualViewport?.addEventListener('resize', notifyResize, { passive: true });

  // Quando compare la tastiera, porta nel campo visibile senza bloccare lo
  // scroll nativo della pagina o del pannello che contiene il controllo.
  document.addEventListener('focusin', event => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches('input:not([type="hidden"]), textarea, select, [contenteditable="true"]')) return;
    window.setTimeout(() => {
      if (!target.isConnected || document.activeElement !== target) return;
      const vv = window.visualViewport;
      const top = vv ? vv.offsetTop : 0;
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const rect = target.getBoundingClientRect();
      if (rect.bottom > bottom - 18 || rect.top < top + 8) {
        target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
      }
    }, 220);
  }, true);

  document.addEventListener('touchstart', () => {}, { passive: true }); // senza un ascolto Safari non applica :active ai tocchi

  notifyResize();
})();
