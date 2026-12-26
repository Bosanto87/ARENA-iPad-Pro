/* ARENA — 10-flashcard-avvio.js — Flashcard, tastiera, inizializzazione.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── FLASHCARD ───────────────────────────────────────────────── */
function initFlashcardSetup() {
  buildSetupSubjectChecklist();
  checkFcReady();
  // btnStartFlash is bound once in initStaticDelegation() — nothing to do here
}
function getFcParams() {
  return {
    sels: [...document.querySelectorAll('.fc-subj-cb:checked')].map(i => i.value),
    type: document.querySelector('[name="fcStatus"]:checked')?.value || 'all'
  };
}
function updateFcStats() {
  const errN  = Object.keys(S.wrong).length;
  const flagN = S.flagged.size;
  const omitN = S.omitted.size;
  const newN  = S.db.filter(q => !S.seen.has(String(q.id_domanda))).length;
  const dueN  = getSpacedDueCount ? getSpacedDueCount() : 0;
  const set = (id, val) => { const el2 = document.getElementById(id); if(el2) el2.textContent = val; };
  set('fcStatErrN', errN);
  set('fcStatFlagN', flagN);
  set('fcStatOmitN', omitN);
  set('fcStatNewN', newN);
  set('fcStatDueN', dueN);
}
function checkFcReady() {
  const { sels, type } = getFcParams();
  const pool = buildPool(sels, type, 'fc');
  updateChapterBox('fc');
  const cnt = el('fcAvailCount');
  if (cnt) cnt.textContent = pool.length;
  el('btnStartFlash').disabled = pool.length === 0;
}
function startFlashcard() {
  const { sels, type } = getFcParams();
  const pool = buildPool(sels, type, 'fc');
  if (!pool.length) { toast('Nessuna domanda disponibile', 'warning'); return; }

  const now = Date.now();
  // Leggi ordine dal chip attivo
  const orderChip = document.querySelector('.fc-order-chip.active');
  const orderMode = orderChip?.dataset.order || 'random';

  let ordered;
  if (orderMode === 'subject') {
    // Ordina per materia mantenendo l'ordine SUBJECTS
    ordered = [...pool].sort((a, b) => {
      const ia = SUBJECTS.indexOf(a.materia);
      const ib = SUBJECTS.indexOf(b.materia);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
  } else if (orderMode === 'wrong') {
    // Ordina per numero di errori decrescente (più sbagliati prima)
    ordered = [...pool].sort((a, b) => {
      const wa = S.wrong[String(a.id_domanda)]?.count || 0;
      const wb = S.wrong[String(b.id_domanda)]?.count || 0;
      return wb - wa;
    });
  } else {
    // random: domande scadute SM-2 in cima, poi shuffle
    const due    = pool.filter(q => { const c = S.spaced[String(q.id_domanda)]; return c && c.nextReview <= now; });
    const notDue = pool.filter(q => { const c = S.spaced[String(q.id_domanda)]; return !c || c.nextReview > now; });
    ordered = [...shuffle(due), ...shuffle(notDue)];
  }

  S.fc = { list: ordered, idx: 0 };
  el('fcSetup').classList.add('hidden');
  el('fcArena').classList.remove('hidden');

  const dueCount = ordered.filter(q => { const c = S.spaced[String(q.id_domanda)]; return c && c.nextReview <= now; }).length;
  if (dueCount > 0 && orderMode === 'random')
    toast(`${_plural(dueCount, 'carta', 'carte')} da ripassare oggi in cima al mazzo`, 'info', 3000);
  else
    toast(`${_plural(ordered.length, 'carta', 'carte')} nel mazzo`, 'info', 2200);
  renderFlashcard();
}
function renderFlashcard() {
  const q = S.fc.list[S.fc.idx];
  el('fcQText').textContent    = q.testo_domanda || q.domanda || '—';
  el('fcAnsText').textContent  = resolveCorrectFormatted(q);
  el('fcExpText').textContent  = q.spiegazione_esatta || q.spiegazione || '';
  el('fcExtraText').textContent = q.spiegazione_integrativa || '';
  el('fcExtraText').hidden = !q.spiegazione_integrativa;
  el('fcRef').innerHTML = handoutRefHTML(q.id_domanda, q.materia);
  el('fcSubjTag').textContent  = subjName(q.materia || '');
  el('fcCounter').textContent = `${S.fc.idx + 1} / ${S.fc.list.length}`;
  el('fcFlipWrap').classList.remove('flipped');
  // Nascondi feedback finché non si gira la card
  const fbRow = el('fcFeedbackRow');
  if (fbRow) fbRow.classList.add('hidden');
}
/* Gira la carta; con la risposta in vista compaiono i due pulsanti */
function flipCard() {
  const answer = el('fcFlipWrap').classList.toggle('flipped');
  el('fcFeedbackRow').classList.toggle('hidden', !answer);
  if (!answer) return;
  S.stats.fcFlips = (S.stats.fcFlips || 0) + 1;
  lsSet(LS.stats, S.stats);
  checkBadge('fcMaster', S.stats.fcFlips >= 50);
}
/* Avanza alla prossima carta dopo il giudizio */
function _fcAdvance() {
  if (S.fc.idx < S.fc.list.length - 1) {
    S.fc.idx++;
    renderFlashcard();
  } else {
    // Fine mazzo — torna al setup
    toast('Mazzo completato', 'success', 2800);
    el('fcArena').classList.add('hidden');
    el('fcSetup').classList.remove('hidden');
  }
}
/* ── KEYBOARD ────────────────────────────────────────────────── */
function setupKeyboard() {
  document.addEventListener('keydown',e=>{
    // Finestra aperta: i tasti sono suoi, non del quiz che sta sotto
    const dlg = document.querySelector('dialog[open]');
    if (dlg) { if (e.key === '?' && dlg.id === 'modalShortcuts') dlg.close(); return; }
    // Ctrl+K / Cmd+K — ricerca globale (prima di qualsiasi altro check)
    if ((e.ctrlKey||e.metaKey) && e.key==='k') { e.preventDefault(); openGlobalSearch(); return; }
    if (e.key === 'Escape') {
      // Prima: esci da focus mode se attivo
      if (_focusActive) { toggleFocusMode(false); return; }
      if (document.activeElement?.classList.contains('nc-editor')) {
        document.activeElement.blur(); return;
      }
    }
    const tag = document.activeElement?.tagName;
    const inField = tag==='INPUT' || tag==='TEXTAREA' || tag==='SELECT'
                 || document.activeElement?.closest('.nc-editor') !== null
                 || document.activeElement?.getAttribute('contenteditable') === 'true';
    if (!inField && e.key==='?') { openDialog('modalShortcuts'); return; }
    if (inField) return;
    const quizActive=el('panel-quiz')?.classList.contains('active');
    if(quizActive){
      const btns=el('optionsList').querySelectorAll('.option-btn');
      const num=parseInt(e.key,10);
      if(num>=1&&num<=btns.length){ btns[num-1].click(); return; }
      const li=e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey ? e.key.toUpperCase().charCodeAt(0)-65 : -1;
      if(li>=0&&li<btns.length){ btns[li].click(); return; }
      if(e.key===' '){ e.preventDefault(); el('btnNextQ').classList.contains('hidden')?el('btnFinish').click():el('btnNextQ').click(); return; }
      if(e.key==='f'||e.key==='F'){ toggleFlag(); return; }
      if(e.key==='m'||e.key==='M'){ toggleQuizMap(); return; }
      if(e.key==='o'||e.key==='O'){ omitQuestion(); return; }
      if(e.key==='z'||e.key==='Z'){ toggleFocusMode(); return; }
      if(e.key==='ArrowLeft'){ prevQuestion(); return; }
      if(e.key==='ArrowRight'){ el('btnNextQ').classList.contains('hidden')?el('btnFinish').click():nextQuestion(); return; }
    }
    const fcActive=el('panel-flashcard')?.classList.contains('active')&&!el('fcArena').classList.contains('hidden');
    if(fcActive){
      if(e.key===' '){ e.preventDefault(); flipCard(); return; }
      if(e.key==='ArrowLeft'&&S.fc.idx>0){ S.fc.idx--; renderFlashcard(); return; }
      if(e.key==='ArrowRight'&&S.fc.idx<S.fc.list.length-1){ S.fc.idx++; renderFlashcard(); return; }
    }
  });

  // Swipe gesture flashcard su touch (mobile)
  let _fcTouchStartX = 0;
  let _fcTouchStartY = 0;
  const fcScene = el('fcFlipWrap');
  if (fcScene) {
    fcScene.addEventListener('touchstart', e => {
      _fcTouchStartX = e.touches[0].clientX;
      _fcTouchStartY = e.touches[0].clientY;
    }, { passive: true });

    // Non-passive: blocca il gesto di back/forward del browser su iOS Safari
    // quando lo swipe è prevalentemente orizzontale
    fcScene.addEventListener('touchmove', e => {
      const dx = e.touches[0].clientX - _fcTouchStartX;
      const dy = e.touches[0].clientY - _fcTouchStartY;
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        e.preventDefault();
      }
    }, { passive: false });

    fcScene.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - _fcTouchStartX;
      const dy = e.changedTouches[0].clientY - _fcTouchStartY;
      // Swipe solo se orizzontale (dx > dy in valore assoluto) e > 50px
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
      const fcArenaVisible = !el('fcArena').classList.contains('hidden');
      if (!fcArenaVisible) return;
      if (dx < 0 && S.fc.idx < S.fc.list.length - 1) {
        // Swipe sinistra → prossima
        S.fc.idx++;
        renderFlashcard();
      } else if (dx > 0 && S.fc.idx > 0) {
        // Swipe destra → precedente
        S.fc.idx--;
        renderFlashcard();
      }
    }, { passive: true });
  }
}

/* ── INIT ────────────────────────────────────────────────────── */

/* ── One-time static event delegation (called from init) ── */
function initStaticDelegation() {
  const _a = (id, ev, fn) => el(id)?.addEventListener(ev, fn);

  // Results panel — read S.quiz.answers at click time, no closure needed
  _a('btnRetryWrong', 'click', () => {
    const ids = S.quiz.answers.filter(a => a.chosen && !a.correct && !a.omitted).map(a => a.id);
    if (!ids.length) { toast('Nessun errore in questa sessione', 'success'); return; }
    retryWrongFromSession(ids);
  });
  _a('btnGoSetup',      'click', () => navigateTo('setup'));
  _a('btnPrintResults', 'click', printResults);

  // Flashcard start — reads current form state at click time
  _a('btnStartFlash', 'click', startFlashcard);

  // Errors panel — static action buttons (filter/search bound separately via _errBound)
  _a('btnStartErrorsQuiz', 'click', startErrorsQuiz);
  _a('btnExportErrors', 'click', exportErrors);
  _a('btnPrintErrors',  'click', () => printPanel('errors'));
  _a('btnClearErrors',  'click', () => showConfirm({
    heading: 'Svuotare la lista degli errori?',
    body: 'Le domande sbagliate escono dall’elenco. Le statistiche restano.',
    okLabel: 'Svuota', okIcon: 'trash', danger: true,
    onOk: () => { S.wrong = {}; lsSet(LS.wrong, {}); filterErrors(0); updateErrorCount(); toast('Lista degli errori svuotata', 'info'); }
  }));

  // Setup subject buttons
  _a('btnSelAll',  'click', () => {
    el('subjChecklist').querySelectorAll('input:not(:disabled)').forEach(i => {
      i.checked = true; i.closest('.subj-check-row')?.classList.add('is-checked');
    });
    syncPillsActive('all'); refreshSetupCounts();
  });
  _a('btnSelNone', 'click', () => {
    el('subjChecklist').querySelectorAll('input').forEach(i => {
      i.checked = false; i.closest('.subj-check-row')?.classList.remove('is-checked');
    });
    syncPillsActive('none'); refreshSetupCounts();
  });
}

let _initDone = false;

