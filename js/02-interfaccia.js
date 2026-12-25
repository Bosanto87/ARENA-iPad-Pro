/* ARENA — 02-interfaccia.js — Utilità, toast, finestra di conferma, etichette fonte, navigazione.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── UTILS ───────────────────────────────────────────────────── */
const el = id => document.getElementById(id);
// Cache degli elementi HUD più acceduti (popolata dopo DOMContentLoaded)
const EL = {};
function cacheHotElements() {
  ['snavErrCount','snavFlagCount','snavOmitCount',
   'liveSc',
   'gaugeTimeText','gaugeFill'
  ].forEach(id => { EL[id] = document.getElementById(id); });
}
const esc = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

/* Sostituisce il popup nativo di un <select> (angoli non stilizzabili in
   Chrome) con un pannello custom in tema. Il <select> originale resta nel
   DOM come "ponte" per valore/evento change: tutto il codice esistente che
   legge sel.value o ascolta 'change' continua a funzionare senza modifiche.
   Idempotente: richiamabile ad ogni render, si aggancia una sola volta. */
function enhanceSelect(select) {
  if (!select || select._csEnhanced) {
    if (select) { select._csSyncLabel && select._csSyncLabel(); select._csFitWidth && select._csFitWidth(); }
    return;
  }
  select._csEnhanced = true;
  const wrap = select.closest('.select-wrap');
  if (!wrap) return;
  wrap.classList.add('cs-wrap');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cs-trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  const label = select.getAttribute('aria-label');
  if (label) trigger.setAttribute('aria-label', label);
  wrap.appendChild(trigger);

  const panel = document.createElement('div');
  panel.className = 'cs-panel';
  panel.setAttribute('role', 'listbox');
  panel.hidden = true;
  const list = document.createElement('div');
  list.className = 'cs-panel-list';
  panel.appendChild(list);
  wrap.appendChild(panel);

  const syncLabel = () => {
    const opt = select.options[select.selectedIndex];
    trigger.textContent = opt ? opt.textContent : '';
  };
  select._csSyncLabel = syncLabel;

  // Il bottone chiuso va dimensionato sulla voce PIÙ LARGA tra le opzioni,
  // non solo su quella mostrata al momento: altrimenti il pannello (che
  // condivide la stessa larghezza) risulta più stretto del testo più lungo
  // quando lo apri. Misura reale via layout, nessun valore inventato.
  const fitWidth = () => {
    const original = trigger.textContent;
    let max = 0;
    Array.from(select.options).forEach(opt => {
      trigger.textContent = opt.textContent;
      max = Math.max(max, wrap.scrollWidth);
    });
    trigger.textContent = original;
    wrap.style.minWidth = `${Math.ceil(max)}px`;
  };
  select._csFitWidth = fitWidth;

  let onDocClick = null;
  const closePanel = () => {
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    wrap.classList.remove('cs-open');
    if (onDocClick) { document.removeEventListener('pointerdown', onDocClick); onDocClick = null; }
  };
  const openPanel = () => {
    list.innerHTML = '';
    Array.from(select.options).forEach(opt => {
      const item = document.createElement('div');
      const selected = opt.value === select.value;
      item.className = 'cs-option' + (selected ? ' is-selected' : '');
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', selected ? 'true' : 'false');
      item.textContent = opt.textContent;
      item.addEventListener('click', () => {
        if (select.value !== opt.value) {
          select.value = opt.value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        syncLabel();
        closePanel();
      });
      list.appendChild(item);
    });
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    wrap.classList.add('cs-open');
    onDocClick = e => { if (!wrap.contains(e.target)) closePanel(); };
    document.addEventListener('pointerdown', onDocClick);
  };

  trigger.addEventListener('click', () => { panel.hidden ? openPanel() : closePanel(); });
  trigger.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });

  syncLabel();
  fitWidth();
}
const fmtTime = s => `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
const fmtDay = ts => { const d = new Date(ts); return d.toLocaleDateString('it-IT', { day:'numeric', month:'short', ...(d.getFullYear() !== new Date().getFullYear() && { year:'numeric' }) }); };
const fmtDateFull = ts => ts ? new Date(ts).toLocaleDateString('it-IT',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '—';
const shuffle = arr => { const a=[...arr]; for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const stripLetter = s => String(s||'').replace(/^[A-Ea-e]\s*[).\-–]\s*/,'').trim();
// Maiuscole e minuscole contano: nei genotipi «DD», «Dd» e «dd» sono risposte diverse
const normAns = s => stripLetter(s).trim();
/* Ritorna la lettera ATTUALE dell'opzione corretta (post-shuffle) */
function resolveCorrectLetter(q) {
  const c = (q._opts||[]).find(o => o.isCorrect);
  return c ? c.letter : '';
}
/* Ritorna il testo dell'opzione corretta senza lettera prefissa */
function resolveCorrectText(q) {
  const c = (q._opts||[]).find(o => o.isCorrect);
  return c ? c.text : (q.risposta_esatta ? stripLetter(q.risposta_esatta) : '—');
}
/* Formatta come "A) testo" con la lettera attuale */
function resolveCorrectFormatted(q) {
  const letter = resolveCorrectLetter(q);
  const text   = resolveCorrectText(q);
  return letter ? `${letter}) ${text}` : text || '—';
}
/* Livello errore storico: 0=prima volta, 1=recidivo(1-2x), 2=cronico(3+) */

/* ── TOAST ───────────────────────────────────────────────────── */
const TOAST_ICON = {
  success:'check-circle-fill', error:'x-circle-fill',
  warning:'warning-circle-fill', info:'info-fill'
};
function toast(msg, type='info', dur=3000) {
  const host = el('toastHost');
  const t    = document.createElement('div');
  t.className = `toast t-${type}`;
  // Usa textContent per il messaggio — nessun HTML grezzo nel toast
  const msgSpan = document.createElement('span');
  msgSpan.className = 'toast-msg';
  msgSpan.textContent = msg;
  t.innerHTML = _si(TOAST_ICON[type] || 'info', 18);
  t.appendChild(msgSpan);
  host.appendChild(t);
  setTimeout(() => {
    t.classList.add('is-leaving');
    setTimeout(() => t.remove(), 280);
  }, dur);
}


/* ── CONFIRM MODAL ───────────────────────────────────────────── */
function openDialog(id) {
  const d = el(id);
  if (!d._bound) { // sul <dialog> e non sul documento: Safari su iPad non fa risalire i tocchi fuori dal riquadro
    d._bound = true;
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  }
  if (!d.open) d.showModal();
}
function closeDialog(id) { const d = el(id); if (d?.open) d.close(); }
/* Chiede conferma. Con un'azione che cancella il fuoco parte da «Annulla». */
function showConfirm({ heading, body, okLabel = 'Conferma', okIcon = 'question', danger = true, onOk }) {
  el('modalConfirmHeading').textContent = heading;
  el('modalConfirmBody').textContent = body;
  el('modalConfirmIcon').className = `tile tile-lg tone-${danger ? 'red' : 'ink'}`;
  el('modalConfirmIcon').innerHTML = _si(okIcon, 26);
  const ok = el('btnConfirmOk');
  ok.textContent = okLabel;
  ok.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
  ok.onclick = () => { closeDialog('modalConfirm'); onOk?.(); };
  openDialog('modalConfirm');
  (danger ? el('btnConfirmCancel') : ok).focus();
}


/* Helper: empty state con icona */
function emptyState(icon, text) {
  return `<p class="empty-state"><span class="empty-state-icon">${_si(icon, 20)}</span>${text}</p>`;
}

/* ── ETICHETTA DELLA FONTE: capitolo o nome del file ── */
function qSourceLabel(id) {
  if (!id) return '';
  const stem = String(id).split('__')[0];
  return stem
    .replace(/domande[_-]?/gi, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}
function qSourceBadge(id, subject) {
  const chap = chapterOf(id, subject); // il capitolo dice più del nome del file
  const lbl = chap ? chap.label : qSourceLabel(id);
  if (!lbl) return '';
  return `<span class="q-source-badge"${chap ? ` title="${esc(chapterName(chap))}"` : ''}>${esc(lbl)}</span>`;
}


/* ── NAVIGATION ──────────────────────────────────────────────── */
function navigateTo(panel) {
  if (S.quiz.active && panel!=='quiz') {
    showConfirm({
      heading: 'Sospendere il quiz?',
      body: 'Lo ritrovi nella Home e riparti da questa domanda.',
      okLabel: 'Sospendi', okIcon: 'sign-out', danger: false,
      onOk: () => { suspendQuiz(); _doNavigate(panel); }
    });
    return;
  }
  _doNavigate(panel);
}

/* Dock: la pillola dello stato attivo scivola sotto la voce selezionata.
   Nessuna voce attiva (es. Risultati) → pillola nascosta. */
function moveDockIndicator() {
  const tray = document.querySelector('.dock-tray');
  const ind = tray?.querySelector('.dock-indicator');
  if (!ind) return;
  const act = tray.querySelector('.bnav-btn.active');
  if (!act || !act.offsetWidth) { ind.style.opacity = '0'; return; }
  const t = tray.getBoundingClientRect(), r = act.getBoundingClientRect();
  ind.style.width  = `${r.width}px`;
  ind.style.height = `${r.height}px`;
  ind.style.transform = `translate(${r.left - t.left - tray.clientLeft}px, ${r.top - t.top - tray.clientTop}px)`;
  ind.style.opacity = '1';
  if (!tray.classList.contains('is-ready')) requestAnimationFrame(() => tray.classList.add('is-ready'));
}
window.addEventListener('resize', () => requestAnimationFrame(moveDockIndicator));
document.fonts?.ready?.then(() => moveDockIndicator());

function _doNavigate(panel) {
  // «Rifai gli errori» vale per un quiz solo: si dimentica uscendo, non entrando nel quiz
  if (panel !== 'results' && panel !== 'quiz') S._isRetrySession = false;
  if (panel === 'quiz') toggleQuizMap(false);
  document.querySelectorAll('.bnav-btn[data-panel]').forEach(b => {
    b.classList.toggle('active', b.dataset.panel === panel);
    if (b.dataset.panel === panel) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  // L'area dei contenuti è il contenitore che scorre: ogni pagina riparte dall'alto
  const host = el('contentHost'); if (host) host.scrollTop = 0;
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  const target = el(`panel-${panel}`);
  if (target) target.classList.add('active');
  moveDockIndicator(); // dopo il cambio di pagina: durante il quiz la barra è nascosta e non ha misure

  if (panel==='stats')     renderStats();
  if (panel==='goals')     renderGoals();
  if (panel==='errors')    renderErrors();
  if (panel==='flagged')    renderFlagged();
  if (panel==='omitted')    renderOmitted();
  if (panel==='flashcard')  { initFlashcardSetup(); updateFcStats(); }
  if (panel==='dashboard') refreshDashboard();
  if (panel==='setup')     { refreshSetupCounts(); if (typeof renderDecks === 'function') renderDecks(); if (typeof renderExamRules === 'function') renderExamRules(); }
  if (panel !== 'dashboard') renderExamCountdown();
}

