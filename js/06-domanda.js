/* ARENA — 06-domanda.js — Rendering domanda, note personali, palette, approfondimento.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── RENDER QUESTION ─────────────────────────────────────────── */
function renderQuestion() {
  const q   = S.quiz.questions[S.quiz.idx];
  const ans = S.quiz.answers[S.quiz.idx];
  const tot = S.quiz.questions.length;
  const isLast = S.quiz.idx === tot - 1;
  const col = SUBJ_COLOR[q.materia] || '#888';

  // Topbar pill (subject + num badge)
  el('qNumBadge').textContent = `${S.quiz.idx + 1} / ${tot}`;
  const pill = el('qSubjPill');
  pill.textContent = q.materia || '';
  pill.style.background   = hexRgba(col, .13);
  pill.style.borderColor  = hexRgba(col, .32);
  pill.style.color        = col;

  // Question card — colour strip via CSS custom property
  const card = el('questionCard');
  card.style.setProperty('--q-col', col);
  el('qCardSubj').textContent = q.materia || '';
  el('qCardNum').textContent  = `${S.quiz.idx + 1} / ${tot}`;
  // Badge fonte (nome file senza estensione)
  const srcBadgeEl = el('qSourceBadge');
  if (srcBadgeEl) {
    // Il capitolo compare solo dopo la risposta (showDeepDive): qui sarebbe un indizio
    const lbl = chapterOf(q._id, q.materia) ? '' : qSourceLabel(q._id);
    srcBadgeEl.hidden = !lbl;
    if (lbl) {
      const col = (q.materia && SUBJ_COLOR[q.materia]) || null;
      if (col) {
        srcBadgeEl.style.setProperty('--qsb-col', col);
        srcBadgeEl.style.setProperty('--qsb-rgb', _hexRgb(col));
      } else {
        srcBadgeEl.style.removeProperty('--qsb-col');
        srcBadgeEl.style.removeProperty('--qsb-rgb');
      }
      const icon = '<svg class="lg lg-box" width="12" height="12" aria-hidden="true"></svg>';
      srcBadgeEl.innerHTML = `<span class="qsb-icon">${icon}</span>${esc(lbl)}`;
    }
  }
  // Sistema espansione brani: testi > 450 char vengono contratti con pulsante
  const rawTesto = q.testo_domanda || q.domanda || '—';
  const qTextEl  = el('questionText');
  if (rawTesto.length > 450) {
    qTextEl.innerHTML = '';
    const container = document.createElement('div');
    container.className = 'q-text-container is-collapsed';
    container.textContent = rawTesto;
    const expandBtn = document.createElement('button');
    expandBtn.className   = 'btn-expand-q';
    expandBtn.setAttribute('aria-label', 'Espandi o riduci brano');
    expandBtn.innerHTML   =
      '<span class="btn-text">Leggi tutto</span>' +
      '<svg class="icon-chevron lg lg-expand-arrow" width="14" height="14" aria-hidden="true"></svg>';
    expandBtn.addEventListener('click', () => {
      container.classList.toggle('is-expanded');
      container.classList.toggle('is-collapsed');
      expandBtn.classList.toggle('is-expanded');
    });
    qTextEl.appendChild(container);
    qTextEl.appendChild(expandBtn);
  } else {
    qTextEl.textContent = rawTesto;
  }

  el('flagBtn').classList.toggle('flagged', ans.flagged);

  // Opzioni: un pulsante per ogni alternativa reale (4 o 5), nessuno slot fisso.
  // La lettera nasce dall'indice; il contenitore riceve il conteggio per
  // adattare spaziatura e colonne (vedi #optionsList[data-count] nel CSS).
  const list = el('optionsList');
  const frag = document.createDocumentFragment();
  q._opts.forEach((opt, i) => {
    const letter = String.fromCharCode(65 + i);
    const btn = document.createElement('button');
    btn.type        = 'button';
    btn.className   = 'option-btn';
    btn.dataset.idx = i;
    btn.dataset.letter = letter;
    // Nessun aria-label: il testo visibile (lettera + risposta) è già il nome accessibile
    btn.innerHTML   = `<span class="opt-press-ring"></span><span class="opt-press-edge"></span><span class="option-letter" aria-hidden="true">${letter}</span><span class="option-text">${esc(opt.text)}</span><span class="option-state" aria-hidden="true">${_si('check-circle', 18)}${_si('x-circle', 18)}</span>`;
    bindOptionGesture(btn, i);
    frag.appendChild(btn);
  });
  list.replaceChildren(frag);
  const nOpts = q._opts.length;
  list.dataset.count = nOpts;
  list.style.setProperty('--opt-count', nOpts);
  // Numero pari di risposte brevi: griglia 2×N bilanciata; altrimenti lista verticale
  const longest = q._opts.reduce((m, o) => Math.max(m, o.text.length), 0);
  list.classList.toggle('options-compact', nOpts % 2 === 0 && longest <= 60);

  S.answered = ans.chosen !== null || ans.omitted;
  if (S.answered) {
    restoreAnsweredUI(q, ans);
    showDeepDive(q);
  } else {
    el('deepDivePanel').hidden = true;
    el('ddBody').hidden = true;
    el('ddToggleBtn').setAttribute('aria-expanded', 'false');
    // Pulisci l'area CE note per non mostrare quella della domanda precedente
    const noteArea = el('ddNoteArea');
    if (noteArea) { ceSetHTML(noteArea, ''); noteArea.dataset.qid = ''; }
    const delBtn = el('btnDeleteNote');
    if (delBtn) delBtn.hidden = true;
  }

  el('btnPrevQ').disabled = S.quiz.idx === 0;
  el('btnOmit').disabled  = S.answered;
  el('btnNextQ').classList.toggle('hidden', isLast);
  el('btnFinish').classList.toggle('hidden', !isLast);

  // Progress bar
  const pct = (S.quiz.idx + 1) / tot * 100;
  el('quizProgFill').style.width = pct + '%';
  el('quizProgressBar').setAttribute('aria-valuenow', Math.round(pct));
  el('liveSc').textContent = calcLiveScore().toFixed(1);

  renderMinimap();
  updateQuizStats();
  el('quizScroll').scrollTop = 0;
  S.quiz.pauseMs = 0;  // reset accumulo pausa per questa domanda
  S.quiz.pauseTs = 0;
  S.quiz.qStartTs = Date.now(); // timestamp inizio domanda
  timerStartQuestion();
}

/* Gesto di risposta: tocco rapido = sicuro, pressione tenuta = incerto.
   Attivo solo se "Chiedi il livello di sicurezza" è acceso in Setup; altrimenti
   si comporta come un click normale (nessuna fiducia tracciata). Attivazione
   da tastiera (Enter/Spazio) risponde comunque, senza gesto da misurare. */
const HOLD_MS = 550;
function bindOptionGesture(btn, i) {
  const ring = btn.querySelector('.opt-press-ring');
  const edge = btn.querySelector('.opt-press-edge');
  let pressTs = 0, pressed = false, raf = null, handledByPointer = false;
  const askConfidence = () => el('optAskConfidence')?.checked;

  const frame = () => {
    if (!pressed) return;
    const held = Date.now() - pressTs;
    const pct = Math.min(100, held / HOLD_MS * 100);
    ring.style.width = pct + '%';
    edge.style.height = (16 + pct * 0.5) + '%';
    if (pct < 100) raf = requestAnimationFrame(frame);
  };
  const start = () => {
    if (S.answered || !askConfidence()) return;
    pressed = true; pressTs = Date.now();
    edge.style.transition = 'none';
    edge.style.background = 'var(--purple)';
    raf = requestAnimationFrame(frame);
  };
  const cancelPress = () => {
    if (!pressed) return;
    pressed = false; cancelAnimationFrame(raf);
    ring.style.transition = 'width .3s ease';
    ring.style.width = '0%';
    edge.style.transition = 'height .3s ease';
    edge.style.height = '16%';
    edge.style.background = 'transparent';
  };
  const finish = () => {
    if (S.answered) return;
    if (!askConfidence()) { handledByPointer = true; selectOption(i, null); return; }
    if (!pressed) return;
    pressed = false; cancelAnimationFrame(raf);
    const confident = (Date.now() - pressTs) < HOLD_MS;
    handledByPointer = true;
    selectOption(i, confident);
  };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', finish);
  btn.addEventListener('pointerleave', cancelPress);
  btn.addEventListener('pointercancel', cancelPress);
  btn.addEventListener('click', () => {
    // Il click segue sempre pointerup su mouse/touch: se già gestito lì, ignora.
    // Se non c'è stato nessun pointerdown prima (attivazione da tastiera), risponde comunque.
    if (handledByPointer) { handledByPointer = false; return; }
    selectOption(i, null);
  });
}

/* Piccola animazione di conferma sull'opzione appena scelta: il bordo
   d'accento sinistro e un bagliore diffuso, colorati in base alla fiducia
   dichiarata dal gesto. Si spegne da solo, nessun testo permanente. */
const CONFIDENCE_STYLE = {
  true:  { grad:'linear-gradient(180deg,#5eead4,#0891b2)', glowA:'rgba(45,212,191,.55)', glowB:'rgba(45,212,191,.30)', announce:'Colpo sicuro' },
  false: { grad:'linear-gradient(180deg,#fda4af,#e11d48)', glowA:'rgba(244,63,94,.55)',  glowB:'rgba(244,63,94,.30)',  announce:'Il dubbio è il primo passo verso la padronanza' },
};
function playConfidenceFeedback(btn, confident) {
  const edge = btn.querySelector('.opt-press-edge');
  const ring = btn.querySelector('.opt-press-ring');
  const c = CONFIDENCE_STYLE[confident];
  ring.style.transition = 'width .4s ease';
  ring.style.width = '0%';
  edge.style.transition = 'height .4s cubic-bezier(.34,1.56,.64,1), background .25s ease';
  edge.style.height = 'calc(100% - 16px)';
  edge.style.background = c.grad;
  btn.classList.remove('breathing'); void btn.offsetWidth;
  btn.style.setProperty('--glowA', c.glowA);
  btn.style.setProperty('--glowB', c.glowB);
  btn.classList.add('breathing');
  const announce = el('confidenceAnnounce');
  if (announce) announce.textContent = c.announce;
  setTimeout(() => {
    edge.style.transition = 'background 1.2s ease, height .5s ease';
    edge.style.background = 'transparent';
    edge.style.height = '16%';
  }, 1500);
}

function selectOption(optIdx, confident) {
  if (S.answered) return;
  const q   = S.quiz.questions[S.quiz.idx];
  const ans = S.quiz.answers[S.quiz.idx];
  const opt = q._opts[optIdx];
  ans.chosen = opt.text; ans.correct = opt.isCorrect; ans.omitted = false;
  if (confident !== null) {
    ans.confident = confident;
    logCalibration(confident, ans.correct);
  }
  S.answered = true;
  // Traccia velocità per materia (sottrarre il tempo in pausa) e per-domanda
  // (ans.elapsedMs): prima veniva solo aggregato in S.speed e scartato subito,
  // ora resta anche sulla singola risposta — serve a distinguere una
  // misconcezione (veloce+sicuro+sbagliato) da una lacuna (lento+incerto+sbagliato)
  if (S.quiz.qStartTs) {
    const pausedSinceQ = (S.quiz.pauseTs > S.quiz.qStartTs)
      ? (Date.now() - S.quiz.pauseTs) : 0; // pausa corrente non ancora chiusa
    const elapsed = Date.now() - S.quiz.qStartTs - (S.quiz.pauseMs || 0) - pausedSinceQ;
    const mat = q.materia || '';
    if (mat && elapsed > 500 && elapsed < 300000) { // ignora valori anomali
      ans.elapsedMs = elapsed;
      if (!S.speed[mat]) S.speed[mat] = { totalMs:0, count:0 };
      S.speed[mat].totalMs += elapsed;
      S.speed[mat].count++;
      // Persisti speed con debounce (non ogni risposta)
      clearTimeout(_speedSaveTimer);
      _speedSaveTimer = setTimeout(() => lsSet(LS.speed, S.speed), 2000);
    }
  }
  timerStop(); setTimerIcons(false);
  recordAnswer(q, ans);
  updateStreakAndBadges(ans.correct);
  document.querySelectorAll('#optionsList .option-btn').forEach((b, i) => {
    b.disabled = true;
    if (i === optIdx) {
      b.classList.add(ans.correct ? 'opt-correct' : 'opt-wrong');
      if (confident !== null) playConfidenceFeedback(b, confident);
    }
    if (q._opts[i].isCorrect && !ans.correct) b.classList.add('opt-correct');
  });
  showDeepDive(q);
  revealAnalysis();
  updateMapDot(S.quiz.idx);
  updateQuizStats();
  el('liveSc').textContent = calcLiveScore().toFixed(1);
  if (ans.correct) {
    const pill = el('liveSc').closest('.score-live-pill');
    if (pill) { pill.classList.remove('score-live-pulse'); void pill.offsetWidth; pill.classList.add('score-live-pulse'); }
  }
  el('btnOmit').disabled = true;
  const isLast = S.quiz.idx === S.quiz.questions.length - 1;
  el('btnNextQ').classList.toggle('hidden', isLast);
  el('btnFinish').classList.toggle('hidden', !isLast);
}
function omitQuestion() {
  if (!S.quiz.active) return;
  if (S.answered) return;
  const q   = S.quiz.questions[S.quiz.idx];
  const ans = S.quiz.answers[S.quiz.idx];
  if (!q || !ans) return;
  ans.omitted = true; ans.correct = false; S.answered = true;
  timerStop(); setTimerIcons(false);
  // recordAnswer aggiorna stats.total, markSeen e updateSpaced(id, false)
  recordAnswer(q, ans);
  updateStreakAndBadges(false);
  document.querySelectorAll('#optionsList .option-btn').forEach((b, i) => {
    b.disabled = true;
    if (q._opts[i].isCorrect) b.classList.add('opt-correct');
  });
  showDeepDive(q);
  revealAnalysis();
  updateMapDot(S.quiz.idx);
  updateQuizStats();
  el('btnOmit').disabled = true;
  const isLast = S.quiz.idx === S.quiz.questions.length - 1;
  el('btnNextQ').classList.toggle('hidden', isLast);
  el('btnFinish').classList.toggle('hidden', !isLast);
}
/* Pannello "Sessione" del quiz: conteggi live con le stesse regole di endQuiz() */
function updateQuizStats() {
  const a = S.quiz.answers || [];
  const ok  = a.filter(x => x.correct).length;
  const om  = a.filter(x => x.omitted).length;
  const err = a.filter(x => x.chosen && !x.correct && !x.omitted).length;
  const tot = a.length || 1;
  const set = (id, v) => { const n = el(id); if (n) n.textContent = v; };
  set('qsCorrect', ok); set('qsWrong', err); set('qsOmit', om);
  set('qsAnswered', `${ok + err + om} / ${a.length}`);
  set('qsAcc', ok + err > 0 ? Math.round(ok / (ok + err) * 100) + '\u202F%' : '—');
  [['qsBarOk', ok], ['qsBarErr', err], ['qsBarOm', om]].forEach(([id, v]) => {
    const n = el(id); if (n) n.style.width = (v / tot * 100) + '%';
  });
}
function restoreAnsweredUI(q, ans) {
  document.querySelectorAll('#optionsList .option-btn').forEach((b, i) => {
    b.disabled = true;
    const opt = q._opts[i];
    if (!ans.omitted && normAns(ans.chosen||'') === normAns(opt.text))
      b.classList.add(ans.correct ? 'opt-correct' : 'opt-wrong');
    if (opt.isCorrect) b.classList.add('opt-correct');
  });
}
/* Salva nota attiva prima di navigare ad altra domanda */
function _flushCurrentNote() {
  const area = el('ddNoteArea');
  if (area && area.dataset.qid) saveNoteForQuestion(area.dataset.qid, ceGetHTML(area));
}
const nextQuestion = () => {
  if(S.quiz.idx<S.quiz.questions.length-1){
    _flushCurrentNote();
    el('questionCard')?.setAttribute('data-dir','forward');
    S.quiz.idx++;S.answered=false;renderQuestion();
  }
};
const prevQuestion = () => {
  if(S.quiz.idx>0){
    _flushCurrentNote();
    el('questionCard')?.setAttribute('data-dir','back');
    S.quiz.idx--;S.answered=false;renderQuestion();
  }
};
const goToQ = idx => {
  const dir = idx > S.quiz.idx ? 'forward' : 'back';
  el('questionCard')?.setAttribute('data-dir', dir);
  _flushCurrentNote(); S.quiz.idx=idx; S.answered=false; renderQuestion();
};

function toggleFlag() {
  if (!S.quiz.active) return;
  const ans=S.quiz.answers[S.quiz.idx];
  const id=S.quiz.questions[S.quiz.idx]?._id;
  if (!ans || !id) return;
  ans.flagged=!ans.flagged;
  if(ans.flagged) S.flagged.add(id); else S.flagged.delete(id);
  lsSet(LS.flagged,[...S.flagged]);
  el('flagBtn').classList.toggle('flagged',ans.flagged);
  updateMapDot(S.quiz.idx);
  updateFlagCount();
  toast(ans.flagged?'🚩 Contrassegnata':'🚩 Rimossa','info',1400);
}


/* ── NOTE PERSONALI ──────────────────────────────────────────── */
function getNoteForQuestion(id) {
  return S.notes[String(id)] || '';
}
function saveNoteForQuestion(id, text) {
  const sid = String(id);
  const clean = sanitizeNoteHTML(text.trim());
  if (clean) {
    S.notes[sid] = clean;
  } else {
    delete S.notes[sid];
  }
  lsSet(LS.notes, S.notes);
}

/* ── PALETTE ─────────────────────────────────────────────────── */
function setPalette(name) {
  const root = document.documentElement;
  if (name === 'graphite') root.removeAttribute('data-palette'); else root.setAttribute('data-palette', name);
  try { localStorage.setItem('palettePref', name); } catch (e) {}
  document.querySelectorAll('[data-palette-opt]').forEach(b =>
    b.setAttribute('aria-checked', String(b.dataset.paletteOpt === name)));
  requestAnimationFrame(moveDockIndicator); // i font cambiano larghezza alle voci
  updateAppIcon();
}
/* Favicon = icona dell'app ridisegnata con i colori della palette e del tema attivi */
function updateAppIcon() {
  const cs = getComputedStyle(document.documentElement);
  const v = n => cs.getPropertyValue(n).trim();
  const a = v('--p-accent'), b = v('--p-accent-2'), bg = v('--p-surface'), rim = v('--p-line-strong');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs>`
    + `<linearGradient id="g" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`
    + `<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`
    + `<rect x=".5" y=".5" width="31" height="31" rx="8" fill="${bg}" stroke="${rim}"/><rect x=".5" y=".5" width="31" height="31" rx="8" fill="${a}" fill-opacity=".16"/><rect x=".5" y=".5" width="31" height="31" rx="8" fill="url(#s)"/>`
    + `<g transform="translate(3 3) scale(.8125)">${document.getElementById('arena-emblem').innerHTML.replace(/url\(#arenaGrad\)/g, 'url(#g)')}</g></svg>`;
  const link = document.querySelector('link[rel="icon"]');
  if (link) link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
}
function initPalette() {
  const btn = el('btnPalette'), pop = el('palettePop');
  if (!btn || !pop) return;
  const open = v => { pop.hidden = !v; btn.setAttribute('aria-expanded', String(v)); };
  setPalette(document.documentElement.getAttribute('data-palette') || 'graphite');
  btn.addEventListener('click', e => { e.stopPropagation(); open(pop.hidden); });
  pop.addEventListener('click', e => {
    const opt = e.target.closest('[data-palette-opt]');
    if (opt) { setPalette(opt.dataset.paletteOpt); open(false); btn.focus(); }
  });
  document.addEventListener('click', e => { if (!pop.hidden && !e.target.closest('.palette-wrap')) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { open(false); btn.focus(); } });
}

/* ── DEEP DIVE ───────────────────────────────────────────────── */
function showDeepDive(q) {
  el('deepDivePanel').hidden = false;
  // Esito in testa all'analisi: icona + testo (non solo colore), annunciato ai lettori di schermo
  const ans = S.quiz.answers[S.quiz.idx] || {};
  const correctTxt = resolveCorrectFormatted(q);
  const verdict = el('ddVerdict');
  const [cls, icon, title] = ans.correct
    ? ['is-ok', 'check-circle', 'Risposta corretta']
    : ans.omitted
      ? ['is-skip', ans.timedOut ? 'clock' : 'minus-circle', ans.timedOut ? 'Tempo scaduto' : 'Domanda omessa']
      : ['is-ko', 'x-circle', 'Risposta errata'];
  verdict.className = `dd-verdict ${cls}`;
  verdict.innerHTML = `<span class="dd-verdict-icon">${_si(icon, 18)}</span><span class="dd-verdict-txt"><strong>${title}</strong></span>${ans.correct ? '' : `<span class="sr-only">Risposta esatta: ${esc(correctTxt)}</span>`}`;
  // Contenuti: ogni riquadro compare solo se la domanda ha quel campo
  const fill = (block, textEl, value) => {
    const v = String(value || '').trim();
    el(textEl).textContent = v;
    el(block).hidden = !v;
    return !!v;
  };
  const hasExpl  = fill('ddExplBlock',  'ddExplanationText', q.spiegazione_esatta || q.spiegazione);
  const hasExtra = fill('ddExtraBlock', 'ddExtraText',       q.spiegazione_integrativa);
  const hasTrick = fill('ddTrickBlock', 'ddTrickText',       q.suggerimenti_trucchi || q.trucco);
  const chap = chapterOf(q._id, q.materia);
  const topic = String(q.argomento_approfondimento || q.argomento || '').trim();
  const hasTopic = fill('ddTopicBlock', 'ddTopicText', [chap && chapterName(chap), topic].filter(Boolean).join(' — '));
  el('ddEmpty').hidden = hasExpl || hasExtra || hasTrick || hasTopic;
  // L'analisi è sempre aperta dopo la risposta; le note restano chiuse
  el('ddBody').hidden = false;
  el('ddToggleBtn').setAttribute('aria-expanded', 'true');
  setNotesOpen(false);
  // Note personali — popola editor CE e mostra/nascondi Elimina
  const noteArea = el('ddNoteArea');
  if (noteArea) {
    const saved = getNoteForQuestion(q._id);
    ceSetHTML(noteArea, saved);
    noteArea.dataset.qid = q._id;
    // Elimina solo se la nota esiste già; ogni domanda riparte da "Scrivi"
    el('btnDeleteNote').hidden = !saved.trim();
    const shell = noteArea.closest('.nc-shell');
    if (!el('ddNotePreview').hidden) ncSetMode(shell, 'edit');
    ncUpdateStatus(shell);
    updateNotesPreview();
  }
}

/* Porta l'analisi in vista subito dopo la risposta (dentro l'area che scorre del quiz) */
function revealAnalysis() {
  // Si scorre solo quanto basta per leggere la spiegazione, senza far uscire la
  // domanda dallo schermo; se non c'è posto per tutto, vince l'esito.
  const box = el('quizScroll'), dd = el('deepDivePanel'), card = el('questionCard');
  if (!box || !dd || dd.hidden) return;
  const gap = 12, view = box.getBoundingClientRect();
  const past = node => node.getBoundingClientRect().bottom - view.bottom + gap; // quanto sporge in basso
  const toShowAll   = past(dd);
  const keepsCard   = card.getBoundingClientRect().top - view.top - gap;
  const showVerdict = past(el('ddVerdict'));
  const delta = Math.min(toShowAll, Math.max(keepsCard, showVerdict));
  if (delta <= 0) return;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.scrollTo({ top: box.scrollTop + delta, behavior: smooth ? 'smooth' : 'auto' });
}

/* Note del quiz: pannello richiudibile sotto l'analisi, chiuso di default.
   La riga di apertura mostra un'anteprima della nota salvata. */
function setNotesOpen(open) {
  const body = el('ddNotesBody'), btn = el('btnNotesToggle');
  if (!body || !btn) return;
  body.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  el('ddNotes')?.classList.toggle('is-open', open);
  if (open) setTimeout(() => el('ddNoteArea')?.focus(), 0);
}
function updateNotesPreview() {
  const area = el('ddNoteArea'), prev = el('ddNotesPreview');
  if (!area || !prev) return;
  const txt = ceHTMLtoText(getNoteForQuestion(area.dataset.qid || '')).trim();
  prev.textContent = txt ? (txt.length > 90 ? txt.slice(0, 90) + '…' : txt) : 'Aggiungi un appunto su questa domanda';
  el('ddNotes')?.classList.toggle('has-note', !!txt);
}

/* ── NOTE PERSONALI — WYSIWYG ───────────────────────────────── */

/* ── Serializza contenteditable → HTML stringa ── */
function ceGetHTML(el) { 
  if (!el) return '';
  // Rimuove il carattere invisibile \u200B prima di salvare per non sporcare il database
  return el.innerHTML.replace(/\u200B/g, '').trim(); 
}

/* ── Popola contenteditable con HTML salvato ── */
function ceSetHTML(el, html) { if (el) el.innerHTML = html || ''; }

/* ── HTML salvato → testo puro per il length check ── */
function ceHTMLtoText(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  return d.textContent || '';
}

/* ── Converti shortcode $\simbolo$ → carattere Unicode in tempo reale ── */
function applyMathShortcodes(editorEl) {
  const text = editorEl.textContent || '';
  const pattern = /\$([^$\s]{1,30})\$/g;
  let match, found = false;
  const replacements = [];
  while ((match = pattern.exec(text)) !== null) {
    const symbol = MATH_SYMBOLS[match[1].trim()];
    if (symbol) replacements.push({ full: match[0], symbol });
  }
  if (!replacements.length) return;
  // Salva posizione cursore (indice carattere nel textContent)
  const sel = window.getSelection();
  let caretOffset = 0;
  if (sel && sel.rangeCount > 0) {
    const r = sel.getRangeAt(0);
    const pre = r.cloneRange();
    pre.selectNodeContents(editorEl);
    pre.setEnd(r.endContainer, r.endOffset);
    caretOffset = pre.toString().length;
  }
  let html = editorEl.innerHTML;
  for (const { full, symbol } of replacements) {
    const escaped = full.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    html = html.replace(new RegExp(escaped, 'g'), symbol);
    caretOffset -= (full.length - symbol.length);
    found = true;
  }
  if (!found) return;
  editorEl.innerHTML = html;
  // Ripristina cursore
  try {
    const treeWalker = document.createTreeWalker(editorEl, NodeFilter.SHOW_TEXT);
    let node, offset = Math.max(0, caretOffset);
    while ((node = treeWalker.nextNode())) {
      if (offset <= node.textContent.length) {
        const r = document.createRange();
        r.setStart(node, offset); r.collapse(true);
        sel.removeAllRanges(); sel.addRange(r);
        return;
      }
      offset -= node.textContent.length;
    }
    placeCaretAtEnd(editorEl);
  } catch { placeCaretAtEnd(editorEl); }
}

/* ── Barra di formattazione della nota (quiz e pannelli) ──
   Grassetto, corsivo, sottolineato, elenco puntato e numerato in una capsula
   di vetro; a destra il selettore Scrivi / Anteprima. Lo stato dei pulsanti
   segue la selezione (aria-pressed), vedi initGlobalToolbarDelegation(). */
function noteToolbarHTML() {
  const tb = (cmd, label, keys, inner) =>
    `<button type="button" class="nc-tb-btn" data-cmd="${cmd}" aria-pressed="false" aria-label="${label}" title="${label}${keys ? ` (${keys})` : ''}">${inner}</button>`;
  return `<div class="nc-toolbar" role="toolbar" aria-label="Formattazione nota">
      <div class="nc-tools">
        ${tb('bold', 'Grassetto', 'Ctrl+B', '<span class="nc-g nc-g-b">B</span>')}
        ${tb('italic', 'Corsivo', 'Ctrl+I', '<span class="nc-g nc-g-i">I</span>')}
        ${tb('underline', 'Sottolineato', 'Ctrl+U', '<span class="nc-g nc-g-u">U</span>')}
        <span class="nc-tb-sep" aria-hidden="true"></span>
        ${tb('insertUnorderedList', 'Elenco puntato', '', '<svg class="lg lg-list-bullet" width="16" height="16" aria-hidden="true"></svg>')}
        ${tb('insertOrderedList', 'Elenco numerato', '', '<svg class="lg lg-list-number" width="16" height="16" aria-hidden="true"></svg>')}
      </div>
      <div class="seg nc-mode" role="group" aria-label="Modalità della nota">
        <button type="button" class="seg-btn" data-nc-mode="edit" aria-pressed="true">Scrivi</button>
        <button type="button" class="seg-btn" data-nc-mode="preview" aria-pressed="false">Anteprima</button>
      </div>
    </div>`;
}

/* ── Blocco nota dei pannelli Errori / Omesse / Contrassegnate ──
   Senza nota: editor aperto. Con nota: lettura, "Modifica" apre l'editor
   (con Annulla, Elimina in due tempi e Salva). */
function noteBlockHTML(id) {
  const sid     = esc(id);
  const html    = S.notes[id] || '';
  const text    = ceHTMLtoText(html).trim();
  const hasNote = text.length > 0;
  const isLong  = text.length >= 150;
  const wc      = text.split(/\s+/).filter(Boolean).length;

  const editor = (body, actions) => `
      <div class="nc-shell" data-note-widget="${sid}"${hasNote ? ' hidden' : ''}>
        <div class="nc-header">
          <span class="nc-header-left"><svg class="lg lg-edit" width="13" height="13" aria-hidden="true"></svg><span class="nc-label">${hasNote ? 'Modifica nota' : 'Nota personale'}</span></span>
        </div>
        ${noteToolbarHTML()}
        <div class="nc-editor" contenteditable="true" role="textbox" aria-multiline="true" data-note-id="${sid}"
             data-placeholder="Scrivi la tua nota…" aria-label="Nota personale">${body}</div>
        <div class="nc-preview" hidden></div>
        <div class="nc-footer">
          <span class="nc-status" data-nc-status aria-live="polite"></span>
          ${actions}
          <button type="button" class="btn btn-primary btn-sm nc-btn-save note-save-btn" data-note-id="${sid}">
            <svg class="lg lg-checkmark" width="14" height="14" aria-hidden="true"></svg> Salva nota
          </button>
        </div>
      </div>`;

  if (!hasNote) return `<div class="note-card-wrap" data-note-wrap="${sid}">${editor('', '')}</div>`;

  return `<div class="note-card-wrap has-note" data-note-wrap="${sid}">
    <div class="nc-read" data-note-saved="${sid}">
      <div class="nc-read-header">
        <span class="nc-header-left">
          <svg class="lg lg-edit" width="13" height="13" aria-hidden="true"></svg>
          <span class="nc-label">Nota personale</span>
          <span class="nc-read-wc">${wc} ${wc === 1 ? 'parola' : 'parole'}</span>
        </span>
        <button type="button" class="btn btn-ghost btn-xs note-edit-btn" data-note-id="${sid}">
          <svg class="lg lg-edit" width="12" height="12" aria-hidden="true"></svg> Modifica
        </button>
      </div>
      <div class="nc-read-body${isLong ? ' nc-clamped' : ''}" data-note-clamp="${sid}">${html}</div>
      ${isLong ? `<button type="button" class="nc-expand-btn" data-note-expand="${sid}" aria-expanded="false">
        <svg class="lg lg-expand-arrow" width="12" height="12" aria-hidden="true"></svg> <span>Espandi nota</span>
      </button>` : ''}
    </div>
    ${editor(html, `
          <button type="button" class="btn btn-ghost btn-sm note-cancel-btn" data-note-id="${sid}">Annulla</button>
          <button type="button" class="btn btn-danger btn-sm nc-btn-del note-delete-btn" data-note-id="${sid}">
            <svg class="lg lg-trash" width="14" height="14" aria-hidden="true"></svg> <span>Elimina</span>
          </button>`)}
  </div>`;
}

/* Clic sui pulsanti nota dei pannelli; rerender ridisegna la lista. true = gestito */
function handleNoteClick(e, rerender) {
  const btn = e.target.closest('.note-save-btn, .note-delete-btn, .note-edit-btn, .note-cancel-btn, .nc-expand-btn');
  if (!btn) return false;
  e.stopPropagation();
  const wrap = btn.closest('.note-card-wrap');
  const shell = wrap?.querySelector('.nc-shell'), read = wrap?.querySelector('.nc-read');
  // Ridisegna la lista lasciando aperta la card della nota
  const redraw = () => {
    const card = wrap.closest('.error-card, .flagged-card');
    const open = ['err-open', 'fl-open'].filter(c => card?.classList.contains(c));
    rerender();
    const again = document.querySelector(`[data-note-wrap="${CSS.escape(btn.dataset.noteId)}"]`);
    again?.closest('.error-card, .flagged-card')?.classList.add(...open);
  };
  if (btn.classList.contains('note-save-btn')) {
    const ce = shell?.querySelector('.nc-editor');
    saveNoteForQuestion(btn.dataset.noteId, ce ? ceGetHTML(ce) : '');
    redraw();
    toast('Nota salvata', 'success', 1800);
  } else if (btn.classList.contains('note-delete-btn')) {
    if (!ncArmDelete(btn)) return true;
    saveNoteForQuestion(btn.dataset.noteId, '');
    redraw();
    toast('Nota eliminata', 'info', 1800);
  } else if (btn.classList.contains('note-edit-btn')) {
    if (shell) shell.hidden = false;
    if (read) read.hidden = true;
    const ce = shell?.querySelector('.nc-editor');
    ncSetMode(shell, 'edit');
    ncUpdateStatus(shell);
    placeCaretAtEnd(ce);
  } else if (btn.classList.contains('note-cancel-btn')) {
    // Annulla: torna alla lettura e scarta le modifiche non salvate
    const ce = shell?.querySelector('.nc-editor');
    if (ce) ceSetHTML(ce, getNoteForQuestion(btn.dataset.noteId));
    if (shell) shell.hidden = true;
    if (read) read.hidden = false;
  } else {
    const body = wrap?.querySelector('.nc-read-body');
    if (!body) return true;
    const open = body.classList.toggle('nc-expanded');
    body.classList.toggle('nc-clamped', !open);
    btn.setAttribute('aria-expanded', String(open));
    btn.querySelector('.lg')?.classList.toggle('lg-flip', open);
    btn.querySelector('span').textContent = open ? 'Chiudi nota' : 'Espandi nota';
  }
  return true;
}

/* Elimina in due tempi: il primo clic arma il pulsante ("Conferma") per 3 s,
   il secondo elimina. Ritorna true quando l'eliminazione è confermata. */
function ncArmDelete(btn) {
  if (btn.classList.contains('is-armed')) {
    clearTimeout(btn._armT);
    btn.classList.remove('is-armed');
    btn.querySelector('span').textContent = 'Elimina';
    return true;
  }
  btn.classList.add('is-armed');
  btn.querySelector('span').textContent = 'Conferma';
  btn._armT = setTimeout(() => {
    btn.classList.remove('is-armed');
    btn.querySelector('span').textContent = 'Elimina';
  }, 3000);
  return false;
}

/* Id della nota collegata a un editor (pannelli: data-note-id, quiz: data-qid) */
const ncNoteId = ed => ed?.dataset.noteId || ed?.dataset.qid || '';

/* Riga di stato in fondo all'editor: parole e salvataggio */
function ncUpdateStatus(shell) {
  const ed = shell?.querySelector('.nc-editor'), st = shell?.querySelector('[data-nc-status]');
  if (!ed || !st) return;
  const words = (ed.innerText || ed.textContent || '').replace(/​/g, '').trim().split(/\s+/).filter(Boolean).length;
  const saved = getNoteForQuestion(ncNoteId(ed));
  const dirty = sanitizeNoteHTML(ceGetHTML(ed)) !== saved;
  const state = !words && !saved ? 'empty' : dirty ? 'dirty' : 'saved';
  st.dataset.state = state;
  st.textContent = state === 'empty' ? 'Nota vuota'
    : `${words} ${words === 1 ? 'parola' : 'parole'} · ${dirty ? 'non salvata' : 'salvata'}`;
}

/* Scrivi / Anteprima. In anteprima la formattazione è disattivata */
function ncSetMode(shell, mode) {
  if (!shell) return;
  const ed = shell.querySelector('.nc-editor'), pv = shell.querySelector('.nc-preview');
  if (!ed || !pv) return;
  const preview = mode === 'preview';
  if (preview) {
    const html = sanitizeNoteHTML(ceGetHTML(ed));
    pv.innerHTML = html || '<span class="nc-preview-empty">Nessun contenuto da mostrare</span>';
  }
  pv.hidden = !preview;
  ed.hidden = preview;
  shell.querySelectorAll('[data-nc-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ncMode === mode)));
  shell.querySelectorAll('.nc-tb-btn').forEach(b => { b.disabled = preview; if (preview) b.setAttribute('aria-pressed', 'false'); });
  if (!preview) placeCaretAtEnd(ed);
}

/* ── Sanitize HTML note: DOMParser (inert document — XSS-safe) ── */
function sanitizeNoteHTML(html) {
  if (!html) return '';
  // DOMParser crea un documento INERTE: gli handler (onerror, onload) non vengono
  // mai eseguiti, a differenza di createElement('div').innerHTML sul documento vivo.
  const doc  = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;

  const ALLOWED = new Set(['B','STRONG','I','EM','U','UL','OL','LI','BR','SPAN','P']);
  // Raccogli tutti gli elementi nel documento inerte
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_ELEMENT);
  const toRemove = [];
  let node = walker.nextNode();
  while (node) {
    if (!ALLOWED.has(node.tagName)) {
      toRemove.push(node);
    } else {
      // Rimuovi TUTTI gli attributi: niente style, class, on*, href, src
      [...node.attributes].forEach(a => node.removeAttribute(a.name));
    }
    node = walker.nextNode();
  }
  toRemove.forEach(n => {
    const frag = doc.createDocumentFragment();
    while (n.firstChild) frag.appendChild(n.firstChild);
    n.parentNode?.replaceChild(frag, n);
  });
  // Serializza dal documento inerte — MAI usare innerHTML sul DOM vivo prima di sanitizzare
  return body.innerHTML;
}

/* ── Posiziona cursore in fondo — robusto su nodi vuoti e blocchi ── */
function placeCaretAtEnd(el) {
  if (!el || !el.isContentEditable) { el?.focus?.(); return; }
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  try {
    // Recursive descent: find the deepest last TextNode
    const lastTextNode = (node => {
      const walk = n => {
        for (let i = n.childNodes.length - 1; i >= 0; i--) {
          const child = n.childNodes[i];
          if (child.nodeType === Node.TEXT_NODE) return child;
          const found = walk(child);
          if (found) return found;
        }
        return null;
      };
      return walk(node);
    })(el);

    const range = document.createRange();
    if (lastTextNode) {
      range.setStart(lastTextNode, lastTextNode.length);
      range.collapse(true);
    } else {
      // No text node: anchor after last child or inside empty editor
      const last = el.lastChild;
      if (last && last.nodeType === Node.ELEMENT_NODE && last.tagName === 'BR') {
        // Before the trailing <br> to keep cursor visible
        range.setStartBefore(last);
      } else {
        // Insert a zero-width space so the caret has a text node to land on
        const zws = document.createTextNode('​');
        el.appendChild(zws);
        range.setStart(zws, 1);
      }
      range.collapse(true);
    }
    sel.removeAllRanges();
    sel.addRange(range);
  } catch {
    // Cross-browser fallback: selectNodeContents + collapse
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch { /* silent */ }
  }
}

/* ── Barra della nota: delega sul documento, vale anche dopo il ridisegno ── */
function initGlobalToolbarDelegation() {
  const CMDS = ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList'];
  let _savedRange = null;

  const editorOf = n => n?.closest('.nc-shell')?.querySelector('.nc-editor');
  const inEditor = (ed, node) => !!(ed && node && ed.contains(node));

  // Stato dei pulsanti dalla selezione corrente (solo se è dentro quell'editor)
  const syncActiveStates = ed => {
    const toolbar = ed?.closest('.nc-shell')?.querySelector('.nc-toolbar');
    if (!toolbar) return;
    const sel = window.getSelection();
    const here = sel && sel.rangeCount && inEditor(ed, sel.anchorNode);
    toolbar.querySelectorAll('.nc-tb-btn').forEach(b => {
      let on = false;
      if (here && !b.disabled) { try { on = document.queryCommandState(b.dataset.cmd); } catch {} }
      b.setAttribute('aria-pressed', String(on));
    });
  };

  document.addEventListener('selectionchange', () => {
    const ed = document.activeElement?.closest?.('.nc-editor');
    if (!ed) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount && inEditor(ed, sel.anchorNode)) _savedRange = sel.getRangeAt(0).cloneRange();
    syncActiveStates(ed);
  });

  // Uscendo dall'editor (non verso la sua barra) i pulsanti si spengono
  document.addEventListener('focusout', e => {
    const ed = e.target.closest?.('.nc-editor');
    if (!ed) return;
    const shell = ed.closest('.nc-shell');
    if (shell && shell.contains(e.relatedTarget)) return;
    shell?.querySelectorAll('.nc-tb-btn').forEach(b => b.setAttribute('aria-pressed', 'false'));
  });

  // Scorciatoie $\simbolo$ e riga di stato in tempo reale
  document.addEventListener('input', e => {
    const ed = e.target.closest?.('.nc-editor');
    if (!ed) return;
    if ((ed.textContent || '').includes('$')) applyMathShortcodes(ed);
    ncUpdateStatus(ed.closest('.nc-shell'));
  });

  // Il mouse sui pulsanti non toglie il fuoco all'editor (la selezione resta)
  document.addEventListener('mousedown', e => {
    if (e.target.closest('.nc-tb-btn')) e.preventDefault();
  });

  document.addEventListener('click', e => {
    const btn = e.target.closest('.nc-tb-btn');
    if (btn) {
      const ed = editorOf(btn);
      if (!ed || btn.disabled) return;
      // Da tastiera il fuoco è sul pulsante: torna all'editor con la selezione salvata
      if (document.activeElement !== ed) {
        ed.focus();
        const sel = window.getSelection();
        if (_savedRange && inEditor(ed, _savedRange.startContainer)) { sel.removeAllRanges(); sel.addRange(_savedRange); }
        else placeCaretAtEnd(ed);
      }
      if (CMDS.includes(btn.dataset.cmd)) document.execCommand(btn.dataset.cmd, false, null);
      syncActiveStates(ed);
      ncUpdateStatus(ed.closest('.nc-shell'));
      return;
    }
    const mode = e.target.closest('[data-nc-mode]');
    if (mode) ncSetMode(mode.closest('.nc-shell'), mode.dataset.ncMode);
  });
}


