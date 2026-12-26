/* ARENA — 09-pannelli.js — Errori, omesse, contrassegnate, export/import/reset.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── ERRORS ──────────────────────────────────────────────────── */
/* ── STAMPA PDF ───────────────────────────────────────────────── */
function printPanel(which) {
  // L'elenco degli errori mostra 50 domande per volta: su carta vanno tutte
  if (which === 'errors') filterErrors(Math.ceil((filterErrors.shown?.length || 0) / ERRORS_PAGE_SIZE));
  // 1. Espandi tutte le card del pannello da stampare
  const listId  = which === 'errors' ? 'errorsList' : which === 'flagged' ? 'flaggedList' : 'omittedList';
  const openCls = which === 'errors' ? 'err-open'   : 'fl-open';
  const host    = el(listId);
  const cards   = host ? [...host.querySelectorAll('.error-card, .flagged-card')] :[];
  const wasOpen = cards.map(c => c.classList.contains(openCls));

  // 2. Segnala al CSS quale pannello stampare
  document.body.dataset.printing = which;

  // 3. Stampa
  window.print();

  // 4. Ripristina lo stato originale dopo la stampa
  const restore = () => {
    cards.forEach((c, i) => c.classList.toggle(openCls, wasOpen[i]));
    delete document.body.dataset.printing;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  // Fallback: ripristina dopo 4s se afterprint non scatta (alcuni browser)
  setTimeout(restore, 4000);
}

function renderErrors() {
  const sel=el('errSubjFilter');
  sel.innerHTML='<option value="all">Tutte le materie</option>'+
    SUBJECTS.map(s=>`<option value="${esc(s)}">${esc(subjName(s))}</option>`).join('');
  enhanceSelect(sel);
  // Guard: evita addEventListener multipli ad ogni apertura pannello
  if (!sel._errBound) {
    sel.addEventListener('change', () => filterErrors(0));
    el('errSearch').addEventListener('input', () => filterErrors(0));
    sel._errBound = true;
  }
  filterErrors(0);
  // Static buttons bound once in initStaticDelegation()
}
/* Quante volte l'hai sbagliata: il colore cresce con la frequenza */
function errorHeatMeta(count) {
  if (count <= 2) return { cls:'eh-low',  label: count === 1 ? 'Sbagliata una volta' : 'Sbagliata due volte' };
  if (count <= 4) return { cls:'eh-mid',  label:'Errore ricorrente' };
  return { cls:'eh-high', label:'Errore cronico' };
}

const ERRORS_PAGE_SIZE = 50;
function filterErrors(page = 0) {
  if (typeof page !== 'number') page = 0;
  const subj   = el('errSubjFilter')?.value||'all';
  const search = (el('errSearch')?.value||'').toLowerCase();
  let entries  = Object.entries(S.wrong);
  const chap   = syncChapterSelect('errChapFilter', subj, () => filterErrors(0));
  if (subj !== 'all') entries = entries.filter(([,w]) => w.subject === subj);
  if (chap !== 'all') entries = entries.filter(([id,w]) => inChapter(id, w.subject, chap));
  if (search) entries = entries.filter(([,w]) => (w.text||'').toLowerCase().includes(search));
  const host = el('errorsList');
  el('panel-errors').classList.toggle('is-empty', !Object.keys(S.wrong).length);
  filterErrors.shown = entries.sort((a, b) => b[1].count - a[1].count).map(([id]) => id); // il quiz parte dall'elenco filtrato
  el('btnStartErrorsQuiz').disabled = !entries.length;
  if (!entries.length) { host.innerHTML = emptyState(Object.keys(S.wrong).length ? 'funnel' : 'check-circle', Object.keys(S.wrong).length ? 'Nessuna domanda trovata con questi filtri' : 'Nessun errore da rivedere'); return; }

  const total  = entries.length;
  const slice  = entries.slice(0, (page + 1) * ERRORS_PAGE_SIZE);

  // Spiegazione integrativa letta dal DB caricato (non è salvata con l'errore)
  const extraById = new Map(S.db.filter(q => q.spiegazione_integrativa).map(q => [String(q.id_domanda), q.spiegazione_integrativa]));
  // Raggruppa per materia
  const grouped = {};
  slice.forEach(([id, w]) => {
    const mat = w.subject || 'N/D';
    if (!grouped[mat]) grouped[mat] = [];
    const heat = errorHeatMeta(w.count);
    const correctText = stripLetter(w.correct || '—');
    const rawChosen   = w.chosen ?? null;
    const chosenText  = rawChosen && rawChosen.trim() ? stripLetter(rawChosen) : null;
    grouped[mat].push(`<div class="error-card ${heat.cls}" data-eid="${esc(id)}">
        <div class="error-card-head">
          ${w.count > 1 ? `<span class="err-count-badge" title="${heat.label}">×${w.count}</span>` : ''}
          ${qSourceBadge(id, w.subject)}
          ${w.ok?.length ? `<span class="err-confirm" title="Manca una risposta giusta, in un altro giorno">${w.ok.length} di ${CONFIRM_DAYS}</span>` : ''}
          <span class="err-q-text">${esc(w.text||'')}</span>
          <button class="card-del-btn" data-del-err="${esc(id)}" title="Togli dagli errori" aria-label="Togli dagli errori">
            ${_si('trash', 16)}
          </button>
          <button class="error-toggle" aria-label="Espandi">${_si('caret-down', 15)}</button>
        </div>
        <div class="error-card-body">
          ${chosenText
            ? `<p class="err-chosen">Hai risposto: ${esc(chosenText)}</p>`
            : `<p class="err-chosen-unknown">Risposta non registrata: rifai la domanda per vederla qui</p>`
          }
          <p class="err-correct">Risposta esatta: ${esc(correctText)}</p>
          ${w.explanation ? `<p class="err-exp">${esc(w.explanation)}</p>` : ''}
          ${extraById.has(id) ? `<p class="err-extra">${esc(extraById.get(id))}</p>` : ''}
          ${handoutRefHTML(id, w.subject)}
          ${w.trick       ? `<p class="err-trick">${esc(w.trick)}</p>` : ''}
          ${w.topic       ? `<p class="err-topic">${esc(w.topic)}</p>` : ''}
          ${noteBlockHTML(id)}
        </div>
      </div>`);
  });

  const hasMore = slice.length < total;
  const loadMoreHTML = hasMore
    ? `<button class="btn" id="errLoadMore" style="width:100%;margin-top:.5rem">
        Mostra altri (${total - slice.length} rimasti)
      </button>`
    : '';

  host.innerHTML = _buildSubjSections(grouped) + loadMoreHTML;

  if (hasMore) {
    host.querySelector('#errLoadMore').addEventListener('click', () => filterErrors(page + 1));
  }

  host.onclick = e => {
    if (handleNoteClick(e, () => filterErrors(page))) return;
    // Cestino: toglie una domanda dagli errori
    const delBtn = e.target.closest('[data-del-err]');
    if (delBtn) {
      e.stopPropagation();
      const eid = delBtn.dataset.delErr;
      delete S.wrong[eid];
      lsSet(LS.wrong, S.wrong);
      updateErrorCount();
      filterErrors(0);
      toast('Domanda tolta dagli errori', 'info', 1800);
      return;
    }
    // Toggle espansione card
    const head = e.target.closest('.error-card-head');
    if (head) head.closest('.error-card').classList.toggle('err-open');
  };
}

function _buildSubjSections(grouped) {
  const subjOrder = SUBJECTS.filter(s => grouped[s])
    .concat(Object.keys(grouped).filter(s => !SUBJECTS.includes(s)));
  return subjOrder.map(mat => {
    const items = grouped[mat];
    const bodyId = 'ssBody-' + mat.replace(/\s+/g, '_');
    return `<div class="subj-section">
      <div class="subj-section-head">
        <span class="tile tile-sm" style="--c:${SUBJ_COLOR[mat] || 'var(--txt-3)'}">${_si(SUBJ_ICON[mat] || 'book-open', 15)}</span>
        <span class="subj-section-name">${esc(subjName(mat))}</span>
        <span class="subj-section-count">${items.length}</span>
        <button class="subj-section-toggle" aria-label="Comprimi/Espandi" aria-expanded="true" aria-controls="${bodyId}">
          <svg class="ic ic-caret-down" width="12" height="12" aria-hidden="true"></svg>
        </button>
      </div>
      <div class="subj-section-body" id="${bodyId}">${items.join('')}</div>
    </div>`;
  }).join('');
}

/* ── OMITTED PANEL ──────────────────────────────────────────── */
function renderOmitted() {
  const sel = el('omittedSubjFilter');
  const prevVal = sel.value;
  sel.innerHTML = '<option value="all">Tutte le materie</option>' +
    SUBJECTS.map(s => `<option value="${esc(s)}">${esc(subjName(s))}</option>`).join('');
  if (prevVal) sel.value = prevVal;
  enhanceSelect(sel);

  if (!sel._omitBound) {
    sel.addEventListener('change', filterOmitted);
    el('omittedSearch').addEventListener('input', filterOmitted);
    el('btnClearOmitted').addEventListener('click', () => {
      if (!S.omitted.size) return;
      showConfirm({
        heading: 'Svuotare le domande omesse?',
        body: `L’elenco si svuota: ${_plural(S.omitted.size, 'domanda omessa', 'domande omesse')}.`,
        okLabel: 'Svuota', okIcon: 'trash', danger: true,
        onOk: () => {
          S.omitted = new Set();
          lsSet(LS.omitted,[]);
          filterOmitted();
          updateOmitCount();
          toast('Domande omesse rimosse','info');
        }
      });
    });
    el('btnStartOmittedQuiz').addEventListener('click', () => {
      const pool = filterOmitted.shown || [];
      if (!pool.length) { toast('Nessuna domanda omessa','warning'); return; }
      launchQuiz(pool, true, true, el('optTimer')?.checked ?? true, false);
      toast(_plural(pool.length, 'domanda omessa', 'domande omesse'), 'info', 3000);
    });
    el('btnPrintOmitted').addEventListener('click', () => printPanel('omitted'));
    sel._omitBound = true;
  }
  filterOmitted();
}

function filterOmitted() {
  const subj   = el('omittedSubjFilter')?.value || 'all';
  const search = (el('omittedSearch')?.value || '').toLowerCase();
  const host   = el('omittedList');

  const chap   = syncChapterSelect('omittedChapFilter', subj, filterOmitted);
  let items = S.db.filter(q => S.omitted.has(String(q.id_domanda)));
  if (subj !== 'all') items = items.filter(q => q.materia === subj);
  if (chap !== 'all') items = items.filter(q => inChapter(q.id_domanda, q.materia, chap));
  if (search) items = items.filter(q =>
    (q.testo_domanda||q.domanda||'').toLowerCase().includes(search)
  );

  el('panel-omitted').classList.toggle('is-empty', !S.omitted.size);
  filterOmitted.shown = items; // il quiz parte dalle domande in elenco
  const btn = el('btnStartOmittedQuiz');
  if (btn) btn.disabled = items.length === 0;

  if (!items.length) {
    host.innerHTML = S.omitted.size === 0
      ? emptyState('minus-circle','Nessuna domanda omessa')
      : emptyState('funnel','Nessuna domanda trovata con questi filtri');
    return;
  }

  // Raggruppa per materia
  const grouped = {};
  items.forEach(q => {
    const mat = q.materia || 'N/D';
    if (!grouped[mat]) grouped[mat] = [];
    const id  = String(q.id_domanda);
    const txt = q.testo_domanda || q.domanda || '';
    grouped[mat].push(`<div class="flagged-card" data-oid="${esc(id)}">
      <div class="flagged-card-head">
        <span class="omit-icon">${_si('minus-circle', 14)}</span>
        ${qSourceBadge(id, q.materia)}
        <span class="err-q-text">${esc(txt)}</span>
        <button class="card-del-btn" data-del-omit="${esc(id)}" title="Rimuovi dalle omesse" aria-label="Rimuovi">
          ${_si('trash', 16)}
        </button>
        <button class="error-toggle" aria-label="Espandi">${_si('caret-down', 15)}</button>
      </div>
      <div class="flagged-card-body">
        <p class="err-correct">Risposta esatta: ${esc(stripLetter(q.risposta_esatta||'—'))}</p>
        ${q.spiegazione_esatta||q.spiegazione ? `<p class="err-exp">${esc(q.spiegazione_esatta||q.spiegazione)}</p>` : ''}
        ${q.spiegazione_integrativa ? `<p class="err-extra">${esc(q.spiegazione_integrativa)}</p>` : ''}
        ${handoutRefHTML(id, q.materia)}
        ${q.suggerimenti_trucchi||q.trucco ? `<p class="err-trick">${esc(q.suggerimenti_trucchi||q.trucco)}</p>` : ''}
        ${noteBlockHTML(id)}
      </div>
    </div>`);
  });

  host.innerHTML = _buildSubjSections(grouped);

  host.onclick = e => {
    if (handleNoteClick(e, () => filterOmitted())) return;
    const delBtn = e.target.closest('[data-del-omit]');
    if (delBtn) {
      e.stopPropagation();
      const oid = delBtn.dataset.delOmit;
      S.omitted.delete(oid);
      lsSet(LS.omitted,[...S.omitted]);
      updateOmitCount();
      filterOmitted();
      toast('Domanda rimossa dalle omesse','info',1800);
      return;
    }
    const head = e.target.closest('.flagged-card-head');
    if (head) head.closest('.flagged-card').classList.toggle('fl-open');
  };
}


/* ── FLAGGED PANEL ───────────────────────────────────────────── */
function renderFlagged() {
  // Popola select materie
  const sel = el('flaggedSubjFilter');
  const prevVal = sel.value;
  sel.innerHTML = '<option value="all">Tutte le materie</option>' +
    SUBJECTS.map(s => `<option value="${esc(s)}">${esc(subjName(s))}</option>`).join('');
  if (prevVal) sel.value = prevVal;
  enhanceSelect(sel);

  // Collega filtri se non già fatto
  if (!sel._flaggedBound) {
    sel.addEventListener('change', filterFlagged);
    el('flaggedSearch').addEventListener('input', filterFlagged);
    el('btnClearFlagged').addEventListener('click', () => {
      if (!S.flagged.size) return;
      showConfirm({
        heading: 'Togliere tutti i segni?',
        body: `${S.flagged.size === 1 ? 'La domanda segnata esce' : `Le ${S.flagged.size} domande segnate escono`} da questo elenco. Non si può annullare.`,
        okLabel: 'Togli tutti', okIcon: 'bookmark-simple', danger: true,
        onOk: () => {
          S.flagged = new Set();
          lsSet(LS.flagged, []);
          filterFlagged();
          updateFlagCount();
          toast('Nessuna domanda è più segnata', 'info');
        }
      });
    });
    el('btnStartFlaggedQuiz').addEventListener('click', startFlaggedQuiz);
    el('btnPrintFlagged').addEventListener('click', () => printPanel('flagged'));
    sel._flaggedBound = true;
  }

  filterFlagged();
}

function filterFlagged() {
  const subj   = el('flaggedSubjFilter')?.value || 'all';
  const search = (el('flaggedSearch')?.value || '').toLowerCase();
  const host   = el('flaggedList');

  const chap   = syncChapterSelect('flaggedChapFilter', subj, filterFlagged);
  let items = S.db.filter(q => S.flagged.has(String(q.id_domanda)));
  if (subj !== 'all') items = items.filter(q => q.materia === subj);
  if (chap !== 'all') items = items.filter(q => inChapter(q.id_domanda, q.materia, chap));
  if (search) items = items.filter(q =>
    (q.testo_domanda||q.domanda||'').toLowerCase().includes(search)
  );

  el('panel-flagged').classList.toggle('is-empty', !S.flagged.size);
  filterFlagged.shown = items; // il quiz parte dalle domande in elenco
  const btn = el('btnStartFlaggedQuiz');
  if (btn) btn.disabled = items.length === 0;

  if (!items.length) {
    host.innerHTML = S.flagged.size === 0
      ? emptyState('bookmark-simple','Nessuna domanda segnata: usa «Segna» durante un quiz')
      : emptyState('funnel','Nessuna domanda trovata con questi filtri');
    return;
  }

  // Raggruppa per materia
  const grouped = {};
  items.forEach(q => {
    const mat = q.materia || 'N/D';
    if (!grouped[mat]) grouped[mat] = [];
    const id  = String(q.id_domanda);
    const txt = q.testo_domanda || q.domanda || '';
    const errCount = S.wrong[id]?.count || 0;
    const errBadge = errCount > 0 ? `<span class="flagged-err-badge" title="Sbagliata ${_plural(errCount, 'volta', 'volte')}">${_si('x-circle-fill', 15)}${errCount > 1 ? errCount : ''}</span>` : '';
    grouped[mat].push(`<div class="flagged-card" data-fid="${esc(id)}">
      <div class="flagged-card-head">
        <span class="flagged-flag-icon">${_si('bookmark-simple-fill', 16)}</span>
        ${errBadge}
        ${qSourceBadge(id, q.materia)}
        <span class="err-q-text">${esc(txt)}</span>
        <button class="flag-remove-btn" data-remove-flag="${esc(id)}" title="Togli il segno" aria-label="Togli il segno">
          ${_si('x', 15)}
        </button>
        <button class="error-toggle" aria-label="Espandi">${_si('caret-down', 15)}</button>
      </div>
      <div class="flagged-card-body">
        <p class="err-correct">Risposta esatta: ${esc(stripLetter(q.risposta_esatta||'—'))}</p>
        ${q.spiegazione_esatta||q.spiegazione ? `<p class="err-exp">${esc(q.spiegazione_esatta||q.spiegazione)}</p>` : ''}
        ${q.spiegazione_integrativa ? `<p class="err-extra">${esc(q.spiegazione_integrativa)}</p>` : ''}
        ${handoutRefHTML(id, q.materia)}
        ${q.suggerimenti_trucchi||q.trucco ? `<p class="err-trick">${esc(q.suggerimenti_trucchi||q.trucco)}</p>` : ''}
        ${q.argomento_approfondimento||q.argomento ? `<p class="err-topic">${esc(q.argomento_approfondimento||q.argomento)}</p>` : ''}
        ${noteBlockHTML(id)}
      </div>
    </div>`);
  });

  host.innerHTML = _buildSubjSections(grouped);

  host.onclick = e => {
    if (handleNoteClick(e, () => filterFlagged())) return;
    // Rimuovi solo il flag
    const remBtn = e.target.closest('[data-remove-flag]');
    if (remBtn) { e.stopPropagation(); removeSingleFlag(remBtn.dataset.removeFlag); return; }
    const head = e.target.closest('.flagged-card-head');
    if (head) head.closest('.flagged-card').classList.toggle('fl-open');
  };
}

function removeSingleFlag(rawId) {
  S.flagged.delete(String(rawId));
  lsSet(LS.flagged, [...S.flagged]);
  filterFlagged();
  updateFlagCount();
  toast('Segno tolto', 'info', 1800);
}

function updateFlagCount() {
  const badge = el('snavFlagCount');
  if (!badge) return;
  const n = S.flagged.size;
  badge.textContent = n > 0 ? n : '';
  badge.style.display = n > 0 ? 'flex' : 'none';
}

function updateOmitCount() {
  const badge = EL.snavOmitCount || el('snavOmitCount');
  if (!badge) return;
  const n = S.omitted.size;
  badge.textContent = n > 0 ? n : '';
  badge.style.display = n > 0 ? 'flex' : 'none';
}

function updateErrorCount() {
  const badge = el('snavErrCount');
  if (badge) {
    const n = Object.keys(S.wrong).length;
    badge.textContent = n > 0 ? n : '';
    badge.style.display = n > 0 ? 'flex' : 'none';
  }
  updateMisconceptionButton();
}

/* Domande sbagliate classificate come misconcezione (risposta rapida e
   sicura, ma sbagliata) — vedi classifyError(). Solo l'ultimo tentativo
   conta: se poi la risposta viene data lenta/incerta o giusta, la
   classificazione si aggiorna o l'errore esce dalla banca. */
function getMisconceptions() {
  return Object.entries(S.wrong)
    .filter(([, w]) => w.type === 'misconception')
    .map(([id, w]) => ({ id, ...w }));
}
function updateMisconceptionButton() {
  const btn = el('btnMisconceptionReview');
  if (!btn) return;
  const n = getMisconceptions().length;
  el('misconceptionCount').textContent = n;
  btn.classList.toggle('hidden', n === 0);
}

let _misconceptionList = [], _misconceptionIdx = 0;
function openMisconceptionReview() {
  _misconceptionList = getMisconceptions();
  if (!_misconceptionList.length) return;
  _misconceptionIdx = 0;
  renderMisconceptionCard();
  openDialog('modalMisconceptions');
}
function renderMisconceptionCard() {
  const w = _misconceptionList[_misconceptionIdx];
  if (!w) return;
  el('misconceptionProgress').textContent = `${_misconceptionIdx + 1}/${_misconceptionList.length}`;
  el('misconceptionQuestion').textContent = w.text || '';
  el('misconceptionWrongText').textContent = w.chosen || '—';
  el('misconceptionRightText').textContent = w.correct || '—';
  const explainEl = el('misconceptionExplain');
  const explainTxt = w.explanation || w.trick || '';
  explainEl.textContent = explainTxt;
  explainEl.classList.toggle('hidden', !explainTxt);
  el('misconceptionRef').innerHTML = handoutRefHTML(w.id, w.subject);
  el('btnMisconceptionPrev').disabled = _misconceptionIdx === 0;
  const isLast = _misconceptionIdx === _misconceptionList.length - 1;
  el('btnMisconceptionNext').textContent = isLast ? 'Fine' : 'Successiva';
}

function startFlaggedQuiz() {
  const pool = filterFlagged.shown || [];
  if (!pool.length) { toast('Nessuna domanda segnata', 'warning'); return; }
  navigateTo('setup');
  // Preseleziona «Segnate» in Quiz
  document.querySelectorAll('[name="qStatus"]').forEach(r => {
    r.checked = r.value === 'flagged';
  });
  refreshSetupCounts();
  // Avvia direttamente
  launchQuiz(pool, true, true, el('optTimer').checked, false);
  toast(_plural(pool.length, 'domanda segnata', 'domande segnate'), 'info', 3000);
}
/* Quiz sugli errori in elenco, dai più frequenti. Chi ha già una risposta giusta oggi
   aspetta: la conferma vale solo in un altro giorno (19-registro.js). */
function startErrorsQuiz() {
  const byId = new Map(S.db.map(q => [String(q.id_domanda), q]));
  const all = (filterErrors.shown || []).filter(id => byId.has(id));
  if (!all.length) { toast('Nessun errore da ripassare', 'info'); return; }
  const today = _dayKey(Date.now());
  const open = all.filter(id => !(S.wrong[id].ok || []).includes(today));
  if (!open.length) { toast('Per oggi li hai già ripassati tutti: riprova domani', 'success', 4000); return; }
  const pick = open.slice(0, EXAM_SIZE);
  launchQuiz(pick.map(id => byId.get(id)), true, true, false, false, 'wrong');
  toast(`${_plural(pick.length, 'errore', 'errori')} da ripassare${all.length > pick.length ? ` su ${all.length}` : ''}`, 'info', 3000);
}

/* ── EXPORT / IMPORT / RESET ─────────────────────────────────── */
function exportErrors() {
  const data=Object.entries(S.wrong).map(([id,w])=>({id,...w}));
  downloadJSON(data,`sim_errori_${new Date().toISOString().slice(0,10)}.json`);
}
/* Profilo completo: usato da Export e dai backup automatici (14-extra.js).
   Le chiavi aggiunte nella fase 23 (omitted, mazzi, argomenti, regole, data
   d'esame) sono facoltative in import: i vecchi file restano validi. */
function buildProfileData() {
  return {
    stats:   S.stats,
    sessions:S.sessions,
    wrong:   S.wrong,
    flagged: [...S.flagged],
    seen:    [...S.seen],
    badges:  [...S.badges],
    streak:  S.streak,
    notes:   S.notes,
    spaced:  S.spaced,
    speed:   S.speed,
    reviewLog: S.reviewLog,
    errorCooc: S.errorCooc,
    dailyShown: S.dailyShown,
    seenAt: S.seenAt,
    calibrationLog: S.calibrationLog,
    omitted: [...S.omitted],
    dispositivo: _device.id,
    basi: _device.basi,
    registro: _log,
    extra: typeof collectExtraProfile === 'function' ? collectExtraProfile() : undefined,
    exportDate: new Date().toISOString()
  };
}
function exportProfile() {
  const p = buildProfileData();
  downloadJSON(p, `arena_progressi_${new Date().toISOString().slice(0,10)}.json`);
}
function downloadJSON(data,filename) {
  // Un clic simulato su file:// fa comparire un avviso di sicurezza di Chrome: il collegamento lo tocca chi usa l'app
  const json = JSON.stringify(data,null,2);

  // Reuse or create the export modal
  let modal = document.getElementById('exportModal');
  if (!modal) {
    modal = document.createElement('dialog');
    modal.id = 'exportModal';
    modal.setAttribute('aria-labelledby', 'exportTitle');
    modal.innerHTML = `
      <div class="modal-box modal-alert">
        <span class="tile tile-lg tone-blue" aria-hidden="true">${_si('export', 26)}</span>
        <h3 id="exportTitle">Il file è pronto</h3>
        <p>Resta tuo: ARENA non lo invia a nessuno.</p>
        <div class="modal-alert-actions is-stacked">
          <button type="button" id="exportShare" class="btn btn-primary">Condividi o salva in File</button>
          <a id="exportLink" class="btn"></a>
          <button type="button" class="btn" data-close>Annulla</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
  }
  const link = document.getElementById('exportLink');
  if (link.href.startsWith('blob:')) URL.revokeObjectURL(link.href);
  const blob = new Blob([json], { type: 'application/json' });
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.textContent = 'Scarica';
  link.title = filename;
  // Nell'app installata su iPad il download non è affidabile: lì si usa il foglio Condividi
  const share = document.getElementById('exportShare');
  const file = new File([blob], filename, { type: 'application/json' });
  share.hidden = !navigator.canShare?.({ files: [file] });
  link.classList.toggle('btn-primary', share.hidden);
  link.onclick = () => setTimeout(() => closeDialog('exportModal'), 300);
  share.onclick = async () => {
    try { await navigator.share({ files: [file] }); closeDialog('exportModal'); }
    catch (e) { if (e.name !== 'AbortError') toast('Condivisione non riuscita: usa «Scarica»', 'warning'); }
  };
  openDialog('exportModal');
}
function confirmImport(file) {
  if (!file) return;
  showConfirm({
    heading: 'Sostituire i dati di questo dispositivo?',
    body: 'I progressi attuali lasciano il posto a quelli del file.\nPer sommare i progressi di più dispositivi usa «Unisci progressi».\nPrima salvo una copia: puoi tornare indietro con «Ripristina».',
    okLabel: 'Sostituisci', okIcon: 'trash', danger: true,
    onOk: async () => { await runBackup({ force: true }); importProfile(file); }
  });
}
function importProfile(file) {
  if (!file) return;
  const fr = new FileReader();
  fr.onload = e => {
    try {
      applyProfile(JSON.parse(e.target.result));
      toast('Progressi importati', 'success');
    } catch { toast('File non valido: scegline uno esportato da ARENA', 'error'); }
  };
  fr.readAsText(file);
}
/* Applica un profilo (da file o da una copia di backup interna) */
function applyProfile(p) {
      if (!p || typeof p !== 'object') throw new Error('Struttura non valida');
      const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
      const isArr = v => Array.isArray(v);
      if (isObj(p.stats))    { S.stats    = p.stats;                              lsSet(LS.stats,    S.stats);           }
      if (isArr(p.sessions)) { S.sessions = p.sessions;                           lsSet(LS.sessions, S.sessions);        }
      if (isObj(p.wrong))    { S.wrong    = p.wrong;                              lsSet(LS.wrong,    S.wrong);            }
      if (isArr(p.flagged))  { S.flagged  = new Set(p.flagged);                   lsSet(LS.flagged,  p.flagged);          }
      if (isArr(p.seen))     { S.seen     = new Set(p.seen.map(String));          lsSet(LS.seen,     [...S.seen]);        }
      if (isArr(p.badges))   { S.badges   = new Set(p.badges);                   lsSet(LS.badges,   [...p.badges]);      }
      if (isObj(p.streak))   { S.streak   = p.streak;                             lsSet(LS.streak,   S.streak);           }
      if (isObj(p.notes))    { S.notes    = p.notes;                              lsSet(LS.notes,    S.notes);            }
      if (isObj(p.spaced))   { S.spaced   = p.spaced;                             lsSet(LS.spaced,   S.spaced);           }
      if (isObj(p.speed))    { S.speed    = p.speed;                              lsSet(LS.speed,    S.speed);            }
      if (isArr(p.reviewLog)){ S.reviewLog= p.reviewLog;                          lsSet(LS.reviewLog,S.reviewLog);        }
      if (isObj(p.errorCooc)){ S.errorCooc= p.errorCooc;                          lsSet(LS.errorCooc,S.errorCooc);        }
      if (isObj(p.dailyShown)){ S.dailyShown= p.dailyShown;                        lsSet(LS.dailyShown,S.dailyShown);      }
      if (isObj(p.seenAt)){ S.seenAt= p.seenAt;                                  lsSet(LS.seenAt,S.seenAt);              }
      if (isArr(p.calibrationLog)){ S.calibrationLog= p.calibrationLog;              lsSet(LS.calibrationLog,S.calibrationLog); }
      if (isArr(p.omitted))  { S.omitted  = new Set(p.omitted.map(String));       lsSet(LS.omitted,  [...S.omitted]);     }
      if (isArr(p.db) && p.db.length) { S.db = p.db; lsSet(LS.db, S.db); syncDynamicSubjects(); }
      if (isObj(p.extra) && typeof applyExtraProfile === 'function') applyExtraProfile(p.extra);
      adoptRegistro(p); // dopo extra: la base usa anche i conteggi per argomento
      refreshDashboard(); updateUploadUI(); updateErrorCount(); updateFlagCount(); updateOmitCount();
}

function resetStats() {
  showConfirm({
    heading: 'Azzerare le statistiche?',
    body: 'Si cancellano sessioni, errori, serie, traguardi, note e domande segnate.\nLe domande restano.',
    okLabel: 'Azzera', okIcon: 'arrows-counter-clockwise', danger: true,
    onOk: () => {
      S.stats=blankStats(); S.sessions=[]; S.wrong={}; S.streak={cur:0,best:0}; S.badges=new Set();
      S.flagged=new Set(); S.seen=new Set(); S.notes={}; S.spaced={}; S.speed={}; S.reviewLog=[]; S.errorCooc={}; S.dailyShown={date:'',texts:[]}; S.seenAt={}; S.calibrationLog=[];
      dropSuspendedQuiz(); _topicStats = {}; lsSet(TOPICS_KEY, {}); S.omitted = new Set(); updateOmitCount(); resetRegistro();
      saveState(); updateFlagCount(); updateErrorCount(); renderStats(); refreshDashboard();
      toast('Statistiche azzerate','info');
    }
  });
}
function resetAll() {
  showConfirm({
    heading: 'Cancellare tutto?',
    body: 'Si cancellano statistiche, sessioni, errori, segni, note e traguardi di questo dispositivo. Le domande si ricaricano da sole.\nLe copie di sicurezza restano: puoi tornare indietro con «Ripristina».',
    okLabel: 'Cancella tutto', okIcon: 'trash', danger: true,
    onOk: async () => {
      S.db=[]; S.stats=blankStats(); S.sessions=[]; S.wrong={}; S.streak={cur:0,best:0};
      S.badges=new Set(); S.flagged=new Set(); S.seen=new Set(); S.notes={}; S.spaced={}; S.speed={}; S.reviewLog=[]; S.errorCooc={}; S.dailyShown={date:'',texts:[]}; S.seenAt={}; S.calibrationLog=[];
      // Le copie di sicurezza (14-extra.js) sopravvivono al reset: servono proprio
      // a tornare indietro se il reset è stato un errore.
      const keepBackups = await IDB.get('sim_backups'), keepDir = await IDB.get('sim_backup_dir');
      const keepFonts = await IDB.get(USER_FONTS_KEY);
      dropSuspendedQuiz();
      await IDB.clear(); // Elimina tutto da IndexedDB pulendo il magazzino interno
      if (keepBackups) await IDB.set('sim_backups', keepBackups);
      if (keepDir) await IDB.set('sim_backup_dir', keepDir);
      if (keepFonts) await IDB.set(USER_FONTS_KEY, keepFonts);
      _topicStats = {}; S.omitted = new Set(); updateOmitCount(); resetRegistro();
      if (Object.keys(_chapters).length) initChapters();
      S.subjMeta={}; syncDynamicSubjects();
      updateUploadUI(); updateFlagCount(); updateErrorCount(); refreshDashboard();
      buildSetupSubjectChecklist(); refreshSetupCounts();
      toast('Dati cancellati','info',4000);
      autoLoadQuestionFiles(); // le domande tornano subito dal server
    }
  });
}

