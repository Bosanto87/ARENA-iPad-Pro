/* ARENA — 02-interfaccia.js — Utilità, toast, finestra di conferma, etichette fonte, navigazione.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── UTILS ───────────────────────────────────────────────────── */
const el = id => document.getElementById(id);
// Cache degli elementi HUD più acceduti (popolata dopo DOMContentLoaded)
const EL = {};
function cacheHotElements() {
  ['metricTotal','metricStreak','metricScore',
   'snavErrCount','snavFlagCount','snavOmitCount',
   'quizProgFill','quizProgressBar','liveSc',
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
    if (onDocClick) { document.removeEventListener('mousedown', onDocClick); onDocClick = null; }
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
    document.addEventListener('mousedown', onDocClick);
  };

  trigger.addEventListener('click', () => { panel.hidden ? openPanel() : closePanel(); });
  trigger.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });

  syncLabel();
  fitWidth();
}
const fmtTime = s => `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
const fmtDate = ts => ts ? new Date(ts).toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit',year:'2-digit'}) : '—';
const fmtDateFull = ts => ts ? new Date(ts).toLocaleDateString('it-IT',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '—';
const hexRgba = (hex,a) => { const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16); return `rgba(${r},${g},${b},${a})`; };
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
  success:'check-circle', error:'x-circle',
  warning:'warning-circle', info:'info'
};
function toast(msg, type='info', dur=3000) {
  const host = el('toastHost');
  const t    = document.createElement('div');
  t.className = `toast t-${type}`;
  // Usa textContent per il messaggio — nessun HTML grezzo nel toast
  const msgSpan = document.createElement('span');
  msgSpan.className = 'toast-msg';
  msgSpan.textContent = msg;
  t.innerHTML = `
    <div class="toast-icon">${_si(TOAST_ICON[type]||'info')}</div>
    <div class="toast-body"></div>
    <div class="toast-bar" style="animation-duration:${dur}ms"></div>`;
  t.querySelector('.toast-body').appendChild(msgSpan);
  host.appendChild(t);
  setTimeout(() => {
    t.style.cssText = 'opacity:0;transform:translateX(20px) scale(.94);transition:.26s ease';
    setTimeout(() => t.remove(), 280);
  }, dur);
}


/* ── CONFIRM MODAL ───────────────────────────────────────────── */
function showConfirm({ heading, body, okLabel='Conferma', okIcon='check-circle', danger=true, onOk }) {
  // 1. Popolamento UI e icone
  el('modalConfirmHeading').textContent = heading;
  el('modalConfirmBody').textContent    = body;
  el('modalConfirmOkLabel').textContent = okLabel;
  el('modalConfirmOkIcon').innerHTML    = _si(okIcon, 14);
  el('modalConfirmIcon').innerHTML      = danger ? _si('warning-circle', 14) : _si('question', 14);
  
  const okBtn = el('btnConfirmOk');
  const cancelBtn = el('btnConfirmCancel');
  const closeBtn = el('btnConfirmClose');
  const modal = el('modalConfirm');
  
  okBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm`;
  modal.classList.remove('hidden');

  // 2. Funzione di pulizia (rimuove i listener per non accumularli in memoria)
  const cleanup = () => {
    modal.classList.add('hidden');
    okBtn.removeEventListener('click', handleOk);
    cancelBtn.removeEventListener('click', cleanup);
    closeBtn.removeEventListener('click', cleanup);
    modal.removeEventListener('click', handleOutside);
  };

  function handleOk() {
    cleanup();
    if (typeof onOk === 'function') onOk(); // Esegue l'azione solo se confermato
  }

  function handleOutside(e) {
    if (e.target === modal) cleanup();
  }

  // 3. Aggancio dei listener "una tantum"
  okBtn.addEventListener('click', handleOk);
  cancelBtn.addEventListener('click', cleanup);
  closeBtn.addEventListener('click', cleanup);
  modal.addEventListener('click', handleOutside);
}


/* Helper: empty state con icona */
function emptyState(icon, text) {
  return `<p class="empty-state"><span class="empty-state-icon">${_si(icon, 20)}</span>${text}</p>`;
}

/* ── Source badge helpers ── */
const _hexRgb = hex => {
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  return `${r},${g},${b}`;
};
/* ── SOURCE BADGE — etichetta dal compositeId, accordata al colore materia ── */
function qSourceLabel(id) {
  if (!id) return '';
  const stem = String(id).split('__')[0];
  return stem
    .replace(/domande[_-]?/gi, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}
/* subject opzionale: se passato colora il badge col colore materia */
function qSourceBadge(id, subject) {
  const chap = chapterOf(id, subject); // il capitolo dice più del nome del file
  const lbl = chap ? chap.label : qSourceLabel(id);
  if (!lbl) return '';
  const col    = (subject && SUBJ_COLOR[subject]) || null;
  const colAttr = col
    ? ` style="--qsb-col:${col};--qsb-rgb:${_hexRgb(col)}"`
    : '';
  const icon = '<svg class="lg lg-box" width="12" height="12" aria-hidden="true"></svg>';
  return `<span class="q-source-badge"${colAttr}${chap ? ` title="${esc(chapterName(chap))}"` : ''}><span class="qsb-icon">${icon}</span>${esc(lbl)}</span>`;
}


/* ── NAVIGATION ──────────────────────────────────────────────── */
function navigateTo(panel) {
  if (S.quiz.active && panel!=='quiz') {
    showConfirm({
      heading: 'Sospendere il quiz?',
      body: 'Lo ritrovi nella Home e riparti da questa domanda.',
      okLabel: 'Sospendi', okIcon: 'ph-sign-out', danger: false,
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
  if (panel !== 'results' && S._isRetrySession) S._isRetrySession = false;
  document.querySelectorAll('.bnav-btn[data-panel]').forEach(b => {
    b.classList.toggle('active', b.dataset.panel === panel);
    if (b.dataset.panel === panel) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  moveDockIndicator();
  // L'area dei contenuti è il contenitore che scorre: ogni pagina riparte dall'alto
  const host = el('contentHost'); if (host) host.scrollTop = 0;
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  const target = el(`panel-${panel}`);
  if (target) target.classList.add('active');

  // Update topbar breadcrumb
  const pInfo = PANEL_INFO[panel];
  if (pInfo) {
    const bcIcon     = el('topbarBcIcon');
    const bcLabel    = el('topbarBcLabel');
    const bcSublabel = el('topbarBcSublabel');
    if (bcIcon) {
      bcIcon.innerHTML = _si(pInfo.icon, 16);
    }
    if (bcLabel)    bcLabel.textContent    = pInfo.label;
    if (bcSublabel) {
      bcSublabel.textContent = pInfo.sublabel || '';
      bcSublabel.hidden      = !pInfo.sublabel;
    }
  }

  if (panel==='stats')     renderStats();
  if (panel==='goals')     renderGoals();
  if (panel==='errors')    renderErrors();
  if (panel==='flagged')    renderFlagged();
  if (panel==='omitted')    renderOmitted();
  if (panel==='flashcard')  { initFlashcardSetup(); updateFcStats(); }
  if (panel==='dashboard') refreshDashboard();
  if (panel==='setup')     { refreshSetupCounts(); if (typeof renderDecks === 'function') renderDecks(); if (typeof renderExamRules === 'function') renderExamRules(); }
  renderRails();
}

