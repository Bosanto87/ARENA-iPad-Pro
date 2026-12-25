/* ARENA — 09-pannelli.js — Errori, omesse, contrassegnate, export/import/reset.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── ERRORS ──────────────────────────────────────────────────── */
/* ── STAMPA PDF ───────────────────────────────────────────────── */
function printPanel(which) {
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
    SUBJECTS.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');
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
/* Scala cromatica: 1 errore=verde, 2=giallo, 3-4=ambra, 5+=rosso */
function errorHeatMeta(count) {
  if (count <= 1) return { cls:'eh-green',  dot:'🟢', label:'Quasi recuperata',   hex:'#2BC155' };
  if (count <= 2) return { cls:'eh-yellow', dot:'🟡', label:'Errore occasionale',  hex:'#D4B800' };
  if (count <= 4) return { cls:'eh-amber',  dot:'🟠', label:'Errore ricorrente',   hex:'#E07800' };
                  return { cls:'eh-red',    dot:'🔴', label:'Errore cronico',      hex:'#C82020' };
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
  if (!entries.length) { host.innerHTML = emptyState('check-circle', 'Nessun errore trovato 🎉'); return; }

  const sorted = entries.sort((a,b) => b[1].count - a[1].count);
  const total  = sorted.length;
  const slice  = sorted.slice(0, (page + 1) * ERRORS_PAGE_SIZE);

  // Spiegazione integrativa letta dal DB caricato (non è salvata nelle voci della banca errori)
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
          <span class="err-heat-dot" title="${heat.label}">${heat.dot}</span>
          <span class="err-count-badge ${heat.cls}-badge">×${w.count}</span>
          ${qSourceBadge(id, w.subject)}
          ${w.ok?.length ? `<span class="err-confirm" title="Manca una risposta giusta, in un altro giorno">${w.ok.length} di ${CONFIRM_DAYS}</span>` : ''}
          <span class="err-q-text">${esc(w.text||'')}</span>
          <button class="card-del-btn" data-del-err="${esc(id)}" title="Elimina dalla banca errori" aria-label="Elimina">
            ${_si('trash', 13)}
          </button>
          <button class="error-toggle" aria-label="Espandi">▼</button>
        </div>
        <div class="error-card-body">
          ${chosenText
            ? `<p class="err-chosen"><span class="no-print">❌ </span>Hai risposto: ${esc(chosenText)}</p>`
            : `<p class="err-chosen-unknown"><span class="no-print">⚠️ </span>Risposta non registrata — rifai questa domanda per vederla qui</p>`
          }
          <p class="err-correct"><span class="no-print">✅ </span>Risposta esatta: ${esc(correctText)}</p>
          ${w.explanation ? `<p class="err-exp"><span class="no-print">🔬 </span>${esc(w.explanation)}</p>` : ''}
          ${extraById.has(id) ? `<p class="err-extra"><span class="no-print">📖 </span>${esc(extraById.get(id))}</p>` : ''}
          ${w.trick       ? `<p class="err-trick"><span class="no-print">⚡ </span>${esc(w.trick)}</p>` : ''}
          ${w.topic       ? `<p class="err-topic"><span class="no-print">🔗 </span>${esc(w.topic)}</p>` : ''}
          ${noteBlockHTML(id)}
        </div>
      </div>`);
  });

  const hasMore = slice.length < total;
  const loadMoreHTML = hasMore
    ? `<button class="btn btn-ghost" id="errLoadMore" style="width:100%;margin-top:.5rem">
        Mostra altri (${total - slice.length} rimasti)
      </button>`
    : '';

  host.innerHTML = _buildSubjSections(grouped) + loadMoreHTML;

  if (hasMore) {
    host.querySelector('#errLoadMore').addEventListener('click', () => filterErrors(page + 1));
  }

  host.onclick = e => {
    if (handleNoteClick(e, () => filterErrors())) return;
    // Cestino: elimina singola voce dalla banca errori
    const delBtn = e.target.closest('[data-del-err]');
    if (delBtn) {
      e.stopPropagation();
      const eid = delBtn.dataset.delErr;
      delete S.wrong[eid];
      lsSet(LS.wrong, S.wrong);
      updateErrorCount();
      filterErrors(0);
      toast('Domanda rimossa dalla banca errori','info',1800);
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
    const col   = SUBJ_COLOR[mat] || '#888';
    const items = grouped[mat];
    const bodyId = 'ssBody-' + mat.replace(/\s+/g, '_');
    return `<div class="subj-section">
      <div class="subj-section-head" style="color:${col};border-left-color:${col}">
        <span class="subj-section-dot" style="background:${col}"></span>
        <span class="subj-section-name">${esc(mat)}</span>
        <span class="subj-section-count">${items.length}</span>
        <button class="subj-section-toggle" aria-label="Comprimi/Espandi" aria-expanded="true" aria-controls="${bodyId}">
          <svg class="lg lg-expand-arrow" width="12" height="12" aria-hidden="true"></svg>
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
    SUBJECTS.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
  if (prevVal) sel.value = prevVal;
  enhanceSelect(sel);

  if (!sel._omitBound) {
    sel.addEventListener('change', filterOmitted);
    el('omittedSearch').addEventListener('input', filterOmitted);
    el('btnClearOmitted').addEventListener('click', () => {
      if (!S.omitted.size) return;
      showConfirm({
        heading: 'Svuotare le domande omesse?',
        body: `Verranno rimosse tutte le ${S.omitted.size} domande omesse.`,
        okLabel: 'Svuota', okIcon: 'ph-trash', danger: true,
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
      toast(`Quiz con ${pool.length} domande omesse`,'success',3000);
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

  filterOmitted.shown = items; // il quiz parte dalle domande in elenco
  const btn = el('btnStartOmittedQuiz');
  if (btn) btn.disabled = items.length === 0;

  if (!items.length) {
    host.innerHTML = S.omitted.size === 0
      ? emptyState('minus-circle','Nessuna domanda omessa registrata')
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
          ${_si('trash', 13)}
        </button>
        <button class="error-toggle" aria-label="Espandi">▼</button>
      </div>
      <div class="flagged-card-body">
        <p class="err-correct"><span class="no-print">✅ </span>Risposta esatta: ${esc(stripLetter(q.risposta_esatta||'—'))}</p>
        ${q.spiegazione_esatta||q.spiegazione ? `<p class="err-exp"><span class="no-print">🔬 </span>${esc(q.spiegazione_esatta||q.spiegazione)}</p>` : ''}
        ${q.spiegazione_integrativa ? `<p class="err-extra"><span class="no-print">📖 </span>${esc(q.spiegazione_integrativa)}</p>` : ''}
        ${q.suggerimenti_trucchi||q.trucco ? `<p class="err-trick"><span class="no-print">⚡ </span>${esc(q.suggerimenti_trucchi||q.trucco)}</p>` : ''}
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
    SUBJECTS.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
  if (prevVal) sel.value = prevVal;
  enhanceSelect(sel);

  // Collega filtri se non già fatto
  if (!sel._flaggedBound) {
    sel.addEventListener('change', filterFlagged);
    el('flaggedSearch').addEventListener('input', filterFlagged);
    el('btnClearFlagged').addEventListener('click', () => {
      if (!S.flagged.size) return;
      showConfirm({
        heading: 'Rimuovere tutti i flag?',
        body: `Verranno rimossi tutti i ${S.flagged.size} segnalibri.\nL'operazione non è reversibile.`,
        okLabel: 'Rimuovi tutti', okIcon: 'ph-flag-pennant-slash', danger: true,
        onOk: () => {
          S.flagged = new Set();
          lsSet(LS.flagged, []);
          filterFlagged();
          updateFlagCount();
          toast('🚩 Tutti i contrassegni rimossi', 'info');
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

  filterFlagged.shown = items; // il quiz parte dalle domande in elenco
  const btn = el('btnStartFlaggedQuiz');
  if (btn) btn.disabled = items.length === 0;

  if (!items.length) {
    host.innerHTML = S.flagged.size === 0
      ? emptyState('flag-pennant','Nessuna domanda contrassegnata — usa 🚩 durante un quiz')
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
    const errBadge = errCount > 0 ? `<span class="flagged-err-badge" title="${errCount} errori">✗${errCount}</span>` : '';
    grouped[mat].push(`<div class="flagged-card" data-fid="${esc(id)}">
      <div class="flagged-card-head">
        <span class="flagged-flag-icon">🚩</span>
        ${errBadge}
        ${qSourceBadge(id, q.materia)}
        <span class="err-q-text">${esc(txt)}</span>
        <button class="flag-remove-btn" data-remove-flag="${esc(id)}" title="Rimuovi flag" aria-label="Rimuovi flag">
          ${_si('flag-pennant-slash', 13)}
        </button>
        <button class="card-del-btn" data-del-flag="${esc(id)}" title="Elimina definitivamente" aria-label="Elimina">
          ${_si('trash', 13)}
        </button>
        <button class="error-toggle" aria-label="Espandi">▼</button>
      </div>
      <div class="flagged-card-body">
        <p class="err-correct"><span class="no-print">✅ </span>Risposta esatta: ${esc(stripLetter(q.risposta_esatta||'—'))}</p>
        ${q.spiegazione_esatta||q.spiegazione ? `<p class="err-exp"><span class="no-print">🔬 </span>${esc(q.spiegazione_esatta||q.spiegazione)}</p>` : ''}
        ${q.spiegazione_integrativa ? `<p class="err-extra"><span class="no-print">📖 </span>${esc(q.spiegazione_integrativa)}</p>` : ''}
        ${q.suggerimenti_trucchi||q.trucco ? `<p class="err-trick"><span class="no-print">⚡ </span>${esc(q.suggerimenti_trucchi||q.trucco)}</p>` : ''}
        ${q.argomento_approfondimento||q.argomento ? `<p class="err-topic"><span class="no-print">🔗 </span>${esc(q.argomento_approfondimento||q.argomento)}</p>` : ''}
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
    // Cestino: elimina definitivamente dalla lista contrassegnate
    const delBtn = e.target.closest('[data-del-flag]');
    if (delBtn) {
      e.stopPropagation();
      const fid = delBtn.dataset.delFlag;
      S.flagged.delete(fid);
      lsSet(LS.flagged,[...S.flagged]);
      updateFlagCount();
      filterFlagged();
      toast('Domanda eliminata dalle contrassegnate','info',1800);
      return;
    }
    const head = e.target.closest('.flagged-card-head');
    if (head) head.closest('.flagged-card').classList.toggle('fl-open');
  };
}

function removeSingleFlag(rawId) {
  S.flagged.delete(String(rawId));
  lsSet(LS.flagged, [...S.flagged]);
  filterFlagged();
  updateFlagCount();
  toast('🚩 Contrassegno rimosso', 'info', 1800);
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
  el('modalMisconceptions').classList.remove('hidden');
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
  el('btnMisconceptionPrev').disabled = _misconceptionIdx === 0;
  const isLast = _misconceptionIdx === _misconceptionList.length - 1;
  el('btnMisconceptionNext').innerHTML = isLast
    ? 'Fine <svg class="lg lg-checkmark" width="12" height="12" aria-hidden="true"></svg>'
    : 'Successiva <svg class="lg lg-forward" width="12" height="12" aria-hidden="true"></svg>';
}

function startFlaggedQuiz() {
  const pool = filterFlagged.shown || [];
  if (!pool.length) { toast('Nessuna domanda contrassegnata', 'warning'); return; }
  navigateTo('setup');
  // Preseleziona filtro "Contrassegnate" nel setup
  document.querySelectorAll('[name="qStatus"]').forEach(r => {
    r.checked = r.value === 'flagged';
  });
  refreshSetupCounts();
  // Avvia direttamente
  launchQuiz(pool, true, true, el('optTimer').checked, false);
  toast(`🚩 Quiz con ${pool.length} domande contrassegnate`, 'success', 3000);
}

/* ── EXPORT / IMPORT / RESET ─────────────────────────────────── */
function exportErrors() {
  const data=Object.entries(S.wrong).map(([id,w])=>({id,...w}));
  downloadJSON(data,`sim_errori_${new Date().toISOString().slice(0,10)}.json`);
  toast('Errori esportati!','success');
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
  // NOTE: a.click() on file:// triggers a Chrome security warning.
  // We show a modal instead — user clicks the link manually (one real click is fine).
  const json = JSON.stringify(data,null,2);

  // Reuse or create the export modal
  let modal = document.getElementById('exportModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'exportModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-box card" style="max-width:400px">
        <div class="modal-box-head">
          <h3>${_si('download-simple', 14)} Esporta file</h3>
          <button type="button" class="icon-btn" id="exportModalClose" aria-label="Chiudi">${_si('x', 12)}</button>
        </div>
        <p style="font-size:.85rem;color:var(--txt-2);margin-bottom:1rem;line-height:1.6">
          Il file resta tuo: ARENA non lo invia a nessuno.
        </p>
        <button type="button" id="exportShare" class="btn btn-primary btn-full" style="margin-bottom:8px">Condividi o salva in File</button>
        <a id="exportLink" class="btn btn-ghost btn-full" style="text-decoration:none"></a>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if(e.target===modal) modal.classList.add('hidden'); });
    document.getElementById('exportModalClose').addEventListener('click', () => modal.classList.add('hidden'));
  }
  const link = document.getElementById('exportLink');
  if (link.href.startsWith('blob:')) URL.revokeObjectURL(link.href);
  const blob = new Blob([json], { type: 'application/json' });
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.textContent = `Scarica ${filename}`;
  // Nell'app installata su iPad il download non è affidabile: lì si usa il foglio Condividi
  const share = document.getElementById('exportShare');
  const file = new File([blob], filename, { type: 'application/json' });
  share.hidden = !navigator.canShare?.({ files: [file] });
  link.classList.toggle('btn-primary', share.hidden); link.classList.toggle('btn-ghost', !share.hidden);
  share.onclick = async () => {
    try { await navigator.share({ files: [file] }); modal.classList.add('hidden'); }
    catch (e) { if (e.name !== 'AbortError') toast('Condivisione non riuscita: usa «Scarica»', 'warning'); }
  };
  modal.classList.remove('hidden');
}
function confirmImport(file) {
  if (!file) return;
  showConfirm({
    heading: 'Sostituire i dati di questo dispositivo?',
    body: 'I progressi attuali lasciano il posto a quelli del file.\nPer sommare PC e iPad usa «Unisci».\nPrima salvo una copia: puoi tornare indietro con «Ripristina».',
    okLabel: 'Sostituisci', okIcon: 'ph-trash', danger: true,
    onOk: async () => { await runBackup({ force: true }); importProfile(file); }
  });
}
function importProfile(file) {
  if (!file) return;
  const fr = new FileReader();
  fr.onload = e => {
    try {
      applyProfile(JSON.parse(e.target.result));
      toast('Profilo importato!', 'success');
    } catch { toast('Errore: file non valido', 'error'); }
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
      updateHUD(); refreshDashboard(); updateUploadUI(); updateErrorCount(); updateFlagCount(); updateOmitCount();
}

function resetStats() {
  showConfirm({
    heading: 'Azzerare le statistiche?',
    body: 'Sessioni, errori, serie, traguardi, note e domande segnate verranno eliminati.\nIl database domande verrà conservato.',
    okLabel: 'Azzera', okIcon: 'ph-arrows-counter-clockwise', danger: true,
    onOk: () => {
      S.stats=blankStats(); S.sessions=[]; S.wrong={}; S.streak={cur:0,best:0}; S.badges=new Set();
      S.flagged=new Set(); S.seen=new Set(); S.notes={}; S.spaced={}; S.speed={}; S.reviewLog=[]; S.errorCooc={}; S.dailyShown={date:'',texts:[]}; S.seenAt={}; S.calibrationLog=[];
      dropSuspendedQuiz(); _topicStats = {}; lsSet(TOPICS_KEY, {}); S.omitted = new Set(); updateOmitCount(); resetRegistro();
      saveState(); updateHUD(); updateFlagCount(); updateErrorCount(); renderStats(); refreshDashboard();
      toast('Statistiche azzerate','info');
    }
  });
}
function resetAll() {
  showConfirm({
    heading: 'Cancellare tutto?',
    body: 'Verranno eliminati:\n• Database domande\n• Tutte le statistiche\n• Sessioni, errori, serie, traguardi, note\n• Domande contrassegnate\n\nLe copie di sicurezza restano: puoi tornare indietro da Statistiche → Ripristina.',
    okLabel: 'Cancella tutto', okIcon: 'ph-trash', danger: true,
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
      updateUploadUI(); updateHUD(); updateFlagCount(); updateErrorCount(); refreshDashboard();
      buildSetupSubjectChecklist(); refreshSetupCounts();
      toast('Dati cancellati','info',4000);
    }
  });
}

