/* ARENA — iPadOS/Safari enhancements.
   Non modifica i dati né la logica del quiz: migliora solo viewport, focus e
   aggiornamento del layout quando cambiano orientamento o tastiera virtuale. */
'use strict';
(function () {
  const scrollerOf = node => {
    for (let n = node.parentElement; n && n !== document.body; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n;
    }
    return null;
  };
  /* Di una nota si mostra tutto il riquadro, fino a «Salva nota»; degli altri campi basta il campo */
  function revealField(field) {
    const note = field.closest('.nc-shell'), node = note || field, box = scrollerOf(node);
    if (!box) return;
    const gap = 10, r = node.getBoundingClientRect(), area = box.getBoundingClientRect();
    // Le barre in basso stanno sopra la pagina: la parte utile finisce dove cominciano
    const bars = [...document.querySelectorAll('nav')].filter(n => getComputedStyle(n).visibility !== 'hidden').map(n => n.getBoundingClientRect()).filter(b => b.height && b.top > innerHeight / 2);
    const view = { top: area.top, bottom: Math.min(area.bottom, ...bars.map(b => b.top)) };
    view.height = view.bottom - view.top;
    if (r.top >= view.top + gap && r.bottom <= view.bottom - gap) return;
    const toBottom = r.bottom - view.bottom + gap, toTop = r.top - view.top - gap;
    const delta = note ? toBottom : r.top + r.height / 2 - (view.top + view.height / 2);
    box.scrollTop += r.height > view.height - 2 * gap ? toBottom : Math.min(delta, toTop);
  }
  // La nota cresce mentre si scrive: testo e «Salva nota» restano sopra le barre o la tastiera
  document.addEventListener('input', e => { if (e.target.matches?.('.nc-editor')) revealField(e.target); });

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

  /* ── TASTIERA VIRTUALE ──
     Safari e Chrome non restringono la pagina: la tastiera ci si appoggia sopra e copre
     barra dei comandi e pulsanti. Qui la pagina prende le misure della parte visibile
     (--vvh altezza, --vvt spostamento) e la classe kb-open mette via le barre (style.css, §22). */
  const root = document.documentElement, vv = window.visualViewport;
  const FIELD = 'input:not([type="hidden"],[type="checkbox"],[type="radio"],[type="range"],[type="file"]), textarea, [contenteditable="true"]';
  const KEYBOARD_MIN = 120; // px: sotto è la barretta di una tastiera fisica, non la tastiera
  const activeField = () => document.activeElement?.matches?.(FIELD) ? document.activeElement : null;
  let revealed = null; // campo già portato in vista: dopo, lo scorrimento resta all'utente

  function syncKeyboard() {
    const field = activeField();
    const open = !!field && vv.scale < 1.05 && root.clientHeight - vv.height > KEYBOARD_MIN;
    root.classList.toggle('kb-open', open);
    root.classList.toggle('kb-note', open && field.matches('.nc-editor'));
    if (!open) { revealed = null; root.style.removeProperty('--vvh'); root.style.removeProperty('--vvt'); return; }
    root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    root.style.setProperty('--vvt', `${Math.max(0, Math.round(vv.offsetTop))}px`);
    if (revealed !== field) { revealed = field; revealField(field); }
  }
  if (vv) {
    vv.addEventListener('resize', () => { revealed = null; syncKeyboard(); }, { passive: true });
    vv.addEventListener('scroll', syncKeyboard, { passive: true });
    // Passando da un campo all'altro la tastiera resta aperta e non arriva nessun «resize»
    document.addEventListener('focusin', () => setTimeout(syncKeyboard, 0));
    document.addEventListener('focusout', () => setTimeout(syncKeyboard, 0));
  }

  document.addEventListener('touchstart', () => {}, { passive: true }); // senza un ascolto Safari non applica :active ai tocchi

  notifyResize();
})();
