/* ARENA — 11-colonne-calendario.js — Conto alla rovescia, calendario di studio, avvio dell'app.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── DATA DELL'ESAME E RITMO ─────────────────────────────────── */
const EXAM_DATE_KEY = 'sim_examdate';
const DAY_MS_R = 86400000;
let _examDate = null; // 'AAAA-MM-GG'

const _dayStart = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
function examDaysLeft() {
  if (!_examDate) return null;
  const [y, m, d] = _examDate.split('-').map(Number);
  return Math.round((new Date(y, m - 1, d).getTime() - _dayStart(Date.now())) / DAY_MS_R);
}
/* Domande mai viste e quante al giorno servono per vederle tutte entro l'esame */
function examPace() {
  const left = examDaysLeft();
  const unseen = S.db.reduce((n, q) => n + (S.seen.has(String(q.id_domanda)) ? 0 : 1), 0);
  return { left, unseen, perDay: left !== null && left > 0 ? Math.ceil(unseen / left) : null };
}
/* Domande affrontate in una sessione: quelle mai raggiunte (quiz chiuso prima) non contano */
const sessFaced = s => (s.correct || 0) + (s.wrong || 0) + (s.omitted || 0) - (s.blank || 0);
/* Domande affrontate per giorno. Fa fede il registro, che comprende i quiz lasciati a metà;
   per i giorni precedenti al registro restano le sessioni. */
function answersByDay() {
  const days = new Map(), fromSessions = new Map();
  const add = (map, ts, n) => { const k = _ymd(new Date(ts)); map.set(k, (map.get(k) || 0) + n); };
  _log.forEach(([ts]) => add(days, ts, 1));
  S.sessions.forEach(s => add(fromSessions, s.ts, sessFaced(s)));
  fromSessions.forEach((n, k) => { if (n > (days.get(k) || 0)) days.set(k, n); });
  return days;
}

function renderExamCountdown() {
  const val = el('examCountdownVal'), btn = el('examCountdown');
  if (!val || !btn) return;
  const left = examDaysLeft();
  btn.classList.remove('is-soon', 'is-urgent', 'is-set');
  if (left === null) { val.textContent = 'Data esame'; return; }
  btn.classList.add('is-set');
  if (left > 0) val.textContent = left === 1 ? 'Domani' : `${left} giorni`;
  else if (left === 0) val.textContent = 'Esame oggi';
  else val.textContent = 'Esame passato';
  if (left >= 0 && left <= 7) btn.classList.add('is-urgent');
  
}

/* Calendario di studio: mese con numeri dei giorni, intensità di studio per
   giorno (answersByDay), giorno dell'esame e un'agenda
   personale di attività, promemoria e scadenze (salvata in `sim_planner`). */
const PLANNER_KEY = 'sim_planner';
const PLAN_TYPES = {
  task:     { label: 'Attività',   icon: 'check-circle' },
  reminder: { label: 'Promemoria', icon: 'clock' },
  deadline: { label: 'Scadenza',   icon: 'warning-circle' },
};
let _plan = [];          // [{ id, date:'AAAA-MM-GG', title, type, time, done, created }]
let _calMonth = null;    // primo giorno del mese mostrato
let _calSel = null;      // giorno selezionato 'AAAA-MM-GG'
let _calToday = '';      // giorno dell'ultimo disegno, per accorgersi del cambio di data

const _ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const _fromYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const _savePlan = () => lsSet(PLANNER_KEY, _plan);
const _planOn = day => _plan.filter(p => p.date === day)
  .sort((a, b) => (a.done - b.done) || (a.time || '99').localeCompare(b.time || '99') || a.created - b.created);

function renderCalendar() {
  const host = el('homeCalendar'); if (!host) return;
  const now = new Date();
  const todayKey = _ymd(now);
  if (!_calMonth) _calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  // a cavallo della mezzanotte (l'app resta aperta sull'iPad) la selezione segue il giorno nuovo
  if (!_calSel || (_calToday && _calToday !== todayKey && _calSel === _calToday)) {
    _calSel = todayKey; _calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  }
  _calToday = todayKey;

  const perDay = answersByDay();
  const level = n => n === 0 ? 0 : n < 10 ? 1 : n < 25 ? 2 : n < 50 ? 3 : 4;

  // Griglia: 6 settimane da lunedì
  const first = new Date(_calMonth);
  const lead = (first.getDay() + 6) % 7;
  const start = new Date(first); start.setDate(first.getDate() - lead);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const key = _ymd(d);
    const items = _plan.filter(p => p.date === key);
    const open = items.filter(p => !p.done);
    const n = perDay.get(key) || 0;
    const cls = ['cal-day', `lvl${level(n)}`,
      d.getMonth() !== _calMonth.getMonth() ? 'is-out' : '',
      key === todayKey ? 'is-today' : '',
      key === _calSel ? 'is-sel' : '',
      key === _examDate ? 'is-exam' : '',
      key < todayKey ? 'is-past' : ''].filter(Boolean).join(' ');
    const dots = open.slice(0, 3).map(p => `<i class="cd-${p.type}"></i>`).join('') + (items.length && !open.length ? '<i class="cd-done"></i>' : '');
    const tip = [d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }),
      n ? `${n} domande` : '', key === _examDate ? 'esame' : '',
      items.length ? `${items.length} in agenda` : ''].filter(Boolean).join(' · ');
    cells += `<button type="button" class="${cls}" data-cal="cal-pick" data-date="${key}" title="${tip}" aria-label="${tip}"${key === _calSel ? ' aria-pressed="true"' : ''}>
      <span class="cal-num">${d.getDate()}</span><span class="cal-dots">${dots}</span></button>`;
  }

  // Agenda del giorno selezionato
  const selDate = _fromYmd(_calSel);
  const selLabel = selDate.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const selN = perDay.get(_calSel) || 0;
  const items = _planOn(_calSel);
  const list = items.length ? `<ul class="cal-items">${items.map(p => `
      <li class="cal-item t-${p.type}${p.done ? ' is-done' : ''}">
        <button type="button" class="cal-check" data-cal="cal-toggle" data-id="${p.id}" aria-label="${p.done ? 'Segna come da fare' : 'Segna come fatto'}">${p.done ? _si('check-circle', 15) : ''}</button>
        <div class="cal-item-body">
          <span class="cal-item-title">${esc(p.title)}</span>
          <span class="cal-item-meta"><span class="cal-chip">${PLAN_TYPES[p.type].label}</span>${p.time ? `<span class="cal-time">${p.time}</span>` : ''}</span>
        </div>
        <button type="button" class="cal-del" data-cal="cal-del" data-id="${p.id}" aria-label="Elimina">${_si('x', 13)}</button>
      </li>`).join('')}</ul>` : `<p class="cal-empty">Niente in programma.</p>`;

  // Prossimi impegni da oggi in poi (non fatti)
  const upcoming = _plan.filter(p => !p.done && p.date >= todayKey && p.date !== _calSel)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99')).slice(0, 3);
  const upHTML = upcoming.length ? `
    <div class="cal-upcoming"><span class="cal-sub">Prossimi</span>${upcoming.map(p => {
      const dd = _fromYmd(p.date);
      return `<button type="button" class="cal-up t-${p.type}" data-cal="cal-pick" data-date="${p.date}">
        <span class="cal-up-date"><b>${dd.getDate()}</b>${dd.toLocaleDateString('it-IT', { month: 'short' })}</span>
        <span class="cal-up-title">${esc(p.title)}</span></button>`;
    }).join('')}</div>` : '';

  const monthLabel = _calMonth.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  host.innerHTML = `<div class="card-row"><h3 class="card-title">Calendario</h3><button type="button" class="link-btn" data-cal="cal-today">Oggi</button></div>
    <div class="cal-nav">
      <button type="button" class="cal-arrow" data-cal="cal-prev" aria-label="Mese precedente">${_si('caret-left', 14)}</button>
      <span class="cal-month">${monthLabel}</span>
      <button type="button" class="cal-arrow" data-cal="cal-next" aria-label="Mese successivo">${_si('caret-right', 14)}</button>
    </div>
    <div class="cal-dow" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>G</span><span>V</span><span>S</span><span>D</span></div>
    <div class="cal-grid">${cells}</div>
    <div class="cal-legend" aria-hidden="true"><span>studio</span><i class="lvl0"></i><i class="lvl1"></i><i class="lvl2"></i><i class="lvl3"></i><i class="lvl4"></i>
      <span class="cal-legend-sep"></span><i class="cd-task"></i>attività<i class="cd-reminder"></i>promemoria<i class="cd-deadline"></i>scadenza</div>
    <div class="cal-agenda">
      <div class="cal-agenda-head"><strong>${esc(selLabel)}</strong>${selN ? `<span>${selN} domande</span>` : ''}</div>
      ${_calSel === _examDate ? `<div class="cal-exam-note">${_si('trophy', 14)} Giorno dell’esame</div>` : ''}
      ${list}
      <form class="cal-add" data-cal-form autocomplete="off">
        <div class="cal-add-row">
          <input type="text" name="title" class="cal-input" maxlength="80" placeholder="Aggiungi un impegno" aria-label="Nuovo impegno" required>
          <button type="submit" class="cal-submit" aria-label="Aggiungi">${_si('plus', 15)}</button>
        </div>
        <div class="cal-add-more">
          <div class="cal-types" role="radiogroup" aria-label="Tipo">
            ${Object.entries(PLAN_TYPES).map(([k, t], i) => `<label class="cal-type t-${k}"><input type="radio" name="type" value="${k}"${i === 0 ? ' checked' : ''}><span>${t.label}</span></label>`).join('')}
          </div>
          <label class="cal-when">Ora, se serve <input type="time" name="time" class="cal-time-input"></label>
        </div>
      </form>
    </div>${upHTML}`;
}

function _calAction(act, a) {
  if (act === 'cal-pick') {
    _calSel = a.dataset.date;
    const d = _fromYmd(_calSel);
    if (d.getMonth() !== _calMonth.getMonth() || d.getFullYear() !== _calMonth.getFullYear()) _calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
  } else if (act === 'cal-prev' || act === 'cal-next') {
    _calMonth = new Date(_calMonth.getFullYear(), _calMonth.getMonth() + (act === 'cal-next' ? 1 : -1), 1);
  } else if (act === 'cal-today') {
    const t = new Date(); _calMonth = new Date(t.getFullYear(), t.getMonth(), 1); _calSel = _ymd(t);
  } else if (act === 'cal-toggle') {
    const p = _plan.find(x => x.id === a.dataset.id); if (p) { p.done = !p.done; _savePlan(); }
  } else if (act === 'cal-del') {
    _plan = _plan.filter(x => x.id !== a.dataset.id); _savePlan();
  } else return false;
  renderCalendar();
  return true;
}
function _calSubmit(form) {
  const title = form.elements.title.value.trim();
  if (!title) return;
  _plan.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    date: _calSel, title, type: form.elements.type.value || 'task',
    time: form.elements.time.value || '', done: false, created: Date.now(),
  });
  _savePlan();
  renderCalendar();
  el('homeCalendar')?.querySelector('.cal-input')?.focus();
}

/* Selettore data dell'esame: mini calendario disegnato dall'app (niente
   picker nativo del sistema); il valore scelto vive in #examDateInput. */
let _dpMonth = null;
function renderExamDatePicker() {
  const host = el('examDatePicker'), inp = el('examDateInput');
  if (!host || !inp) return;
  const today = new Date(), todayKey = _ymd(today);
  const sel = inp.value;
  if (!_dpMonth) { const b = sel ? _fromYmd(sel) : today; _dpMonth = new Date(b.getFullYear(), b.getMonth(), 1); }
  const lead = (_dpMonth.getDay() + 6) % 7;
  const start = new Date(_dpMonth); start.setDate(1 - lead);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const key = _ymd(d);
    // stesse celle del calendario della dashboard (.cal-day): un solo componente
    const cls = ['cal-day', d.getMonth() !== _dpMonth.getMonth() ? 'is-out' : '', key === todayKey ? 'is-today' : '',
      key === sel ? 'is-sel' : '', key < todayKey ? 'is-past' : ''].filter(Boolean).join(' ');
    const lbl = d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
    cells += `<button type="button" class="${cls}" data-dp-date="${key}" aria-label="${lbl}"${key < todayKey ? ' disabled' : ''}${key === sel ? ' aria-pressed="true"' : ''}><span class="cal-num">${d.getDate()}</span></button>`;
  }
  host.innerHTML = `
    <div class="cal-nav">
      <button type="button" class="cal-arrow" data-dp-move="-1" aria-label="Mese precedente">${_si('caret-left', 14)}</button>
      <span class="cal-month">${_dpMonth.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}</span>
      <button type="button" class="cal-arrow" data-dp-move="1" aria-label="Mese successivo">${_si('caret-right', 14)}</button>
    </div>
    <div class="cal-dow" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>G</span><span>V</span><span>S</span><span>D</span></div>
    <div class="cal-grid">${cells}</div>`;
  const prev = el('examDatePreview');
  if (prev) {
    if (!sel) prev.textContent = 'Scegli un giorno';
    else {
      const left = Math.round((_fromYmd(sel).getTime() - _dayStart(Date.now())) / DAY_MS_R);
      prev.textContent = `${_fromYmd(sel).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long' })} · ${left === 0 ? 'oggi' : `tra ${left} ${left === 1 ? 'giorno' : 'giorni'}`}`;
    }
  }
  el('btnExamDateSave').disabled = !sel;
}
function _openExamDatePop(open) {
  const pop = el('examDatePop'), btn = el('examCountdown');
  if (!pop || !btn) return;
  const show = open ?? pop.hidden;
  pop.hidden = !show;
  btn.setAttribute('aria-expanded', String(show));
  if (show) {
    el('examDateInput').value = _examDate || '';
    el('btnExamDateClear').hidden = !_examDate;
    _dpMonth = null;
    renderExamDatePicker();
    setTimeout(() => pop.querySelector('.cal-day.is-sel, .cal-day.is-today')?.focus(), 0);
  }
}
async function initCalendar() {
  _examDate = (await IDB.get(EXAM_DATE_KEY)) || null;
  _plan = (await IDB.get(PLANNER_KEY)) || [];
  el('examCountdown')?.addEventListener('click', e => { e.stopPropagation(); _openExamDatePop(); });
  el('btnExamDateSave')?.addEventListener('click', () => {
    const v = el('examDateInput').value;
    if (!v) { toast('Scegli una data', 'warning'); return; }
    _examDate = v; lsSet(EXAM_DATE_KEY, v);
    _openExamDatePop(false); refreshDashboard(); renderExamCountdown();
    toast(`Esame fissato: mancano ${examDaysLeft()} giorni`, 'success');
  });
  el('examDatePop')?.addEventListener('click', e => {
    const day = e.target.closest('[data-dp-date]'), move = e.target.closest('[data-dp-move]'), add = e.target.closest('[data-dp-add]');
    if (day) el('examDateInput').value = day.dataset.dpDate;
    else if (move) _dpMonth = new Date(_dpMonth.getFullYear(), _dpMonth.getMonth() + Number(move.dataset.dpMove), 1);
    else if (add) {
      const d = new Date(); d.setDate(d.getDate() + Number(add.dataset.dpAdd));
      el('examDateInput').value = _ymd(d); _dpMonth = new Date(d.getFullYear(), d.getMonth(), 1);
    } else return;
    renderExamDatePicker();
  });
  el('btnExamDateClear')?.addEventListener('click', () => {
    _examDate = null; lsSet(EXAM_DATE_KEY, null);
    _openExamDatePop(false); refreshDashboard(); renderExamCountdown();
  });
  document.addEventListener('pointerdown', e => { // non «click»: Safari su iPad non lo manda dalle zone vuote
    const pop = el('examDatePop');
    if (pop && !pop.hidden && !e.target.closest('.exam-cd-wrap')) _openExamDatePop(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el('examDatePop')?.hidden) _openExamDatePop(false); });
  // Azioni del calendario (delegate: il contenuto viene ridisegnato)
  el('homeCalendar')?.addEventListener('click', e => {
    const a = e.target.closest('[data-cal]');
    if (a) _calAction(a.dataset.cal, a);
  });
  // tipo e ora compaiono quando si comincia a scrivere (Safari non dà il fuoco ai
  // pulsanti toccati: una classe regge, :focus-within no)
  el('homeCalendar')?.addEventListener('focusin', e => e.target.closest('.cal-add')?.classList.add('is-open'));
  el('homeCalendar')?.addEventListener('submit', e => {
    if (!e.target.matches('[data-cal-form]')) return;
    e.preventDefault(); _calSubmit(e.target);
  });
  renderExamCountdown();
  // Promemoria del giorno all'apertura dell'app
  const todayKey = _ymd(new Date());
  const dueToday = _plan.filter(p => p.date === todayKey && !p.done);
  if (dueToday.length) setTimeout(() => toast(`Oggi in agenda: ${dueToday.slice(0, 2).map(p => p.title).join(', ')}${dueToday.length > 2 ? ` e altri ${dueToday.length - 2}` : ''}`, 'info', 6000), 1200);
}

async function init() {
  if (_initDone) return;
  _initDone = true;
  cacheHotElements();

  // Se i dati non si aprono la prima mossa è riprovare: la cancellazione resta
  // possibile, ma a parte e con conferma, perché porta via progressi e note.
  const showInitError = () => {
    const box = document.createElement('div');
    box.className = 'init-error';
    box.setAttribute('role', 'alert');
    box.innerHTML = `<span class="tile tile-lg tone-red">${_si('warning-fill', 28)}</span>
      <h2>I dati salvati non si aprono</h2>
      <p>Chiudi le altre schede di ARENA e riprova. Progressi e note sono ancora sul dispositivo.</p>
      <div class="init-error-act"><button type="button" class="btn btn-primary" data-init="retry">Riprova</button>
      <button type="button" class="btn btn-danger" data-init="wipe">Cancella tutto e riparti</button></div>`;
    box.addEventListener('click', e => {
      const act = e.target.closest('[data-init]')?.dataset.init;
      if (act === 'retry') location.reload();
      if (act === 'wipe' && window.confirm('Cancellare domande, statistiche, note e obiettivi da questo dispositivo? Non si può annullare.')) {
        indexedDB.deleteDatabase('SimulazioniDB'); localStorage.clear(); location.reload();
      }
    });
    document.body.prepend(box);
  };

  try {
    await IDB.init(); // Apre connessione a IndexedDB (ed esegue migrazione se avevi vecchi dati)
    await loadState(); // Carica il database asincronamente senza bloccare la UI
  } catch (e) {
    console.error('[init] loadState failed:', e);
    showInitError();
    return;
  }

  updateUploadUI(); refreshDashboard();
  initCalendar();
  initHome();
  initQuizMap();
  autoLoadQuestionFiles(); // JSON della cartella database_domande/ (solo via http)
  initGoals();
  initDecks(); // mazzi tematici (13-mazzi.js)
  initGestures(); // gesti e vibrazione (20-gesti.js)
  initRegistro(); // registro delle risposte (19-registro.js)
  initExtra(); // backup, argomenti, regole d'esame (14-extra.js)
  initSessione(); // quiz in sospeso e sessione da 10 minuti (17-sessione.js)
  initChapters(); // capitoli.json (16-capitoli.js)
  initFonts(); // carattere dei testi (18-font.js)
  buildSetupSubjectChecklist();
  updateFlagCount();
  updateErrorCount();
  updateOmitCount();
  initGlobalToolbarDelegation();
  initStaticDelegation();
  _doNavigate('dashboard');

  // Collapse/expand sezioni per materia (delegato a livello documento)
  document.addEventListener('click', e => {
    const tog = e.target.closest('.subj-section-toggle');
    if (!tog) return;
    e.stopPropagation();
    const section = tog.closest('.subj-section');
    if (!section) return;
    const body = section.querySelector('.subj-section-body');
    const head = section.querySelector('.subj-section-head');
    if (!body) return;
    const collapsed = body.classList.toggle('ss-collapsed');
    head.classList.toggle('ss-head-collapsed', collapsed);
    tog.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });

  // Navigazione: dock in basso
  document.querySelectorAll('.bnav-btn[data-panel]').forEach(btn=>{
    btn.addEventListener('click',()=>navigateTo(btn.dataset.panel));
  });

  // Quick quiz button on dashboard
  el('btnGoQuickQuiz').addEventListener('click',()=>navigateTo('setup'));
  el('btnOptimalSession')?.addEventListener('click', startOptimalSession);

  // Setup
  el('qtySlider').addEventListener('input',()=>{
    el('qtyDisplay').textContent=el('qtySlider').value;
    refreshSetupCounts();
  });
  document.querySelectorAll('[name="qStatus"]').forEach(r=>r.addEventListener('change',refreshSetupCounts));
  el('btnOfficialTest').addEventListener('click',startExamSimulation);
  el('btnStartQuiz').addEventListener('click',startCustomQuiz);

  // File
  setupFileLoading();

  // Quiz controls
  el('btnPrevQ').addEventListener('click',prevQuestion);
  el('btnNextQ').addEventListener('click',nextQuestion);
  el('btnMisconceptionReview')?.addEventListener('click', openMisconceptionReview);
  el('btnMisconceptionPrev')?.addEventListener('click', () => { if (_misconceptionIdx > 0) { _misconceptionIdx--; renderMisconceptionCard(); } });
  el('btnMisconceptionNext')?.addEventListener('click', () => {
    if (_misconceptionIdx < _misconceptionList.length - 1) { _misconceptionIdx++; renderMisconceptionCard(); }
    else closeDialog('modalMisconceptions');
  });
  el('btnOmit').addEventListener('click',omitQuestion);
  el('btnFinish').addEventListener('click',endQuiz);

  // Termina anticipato
  el('btnTerminate').addEventListener('click', () => {
    const left = S.quiz.answers.filter(a => a.chosen === null && !a.omitted).length;
    showConfirm({
      heading: 'Terminare il quiz?',
      body: left ? (left === 1 ? 'Resta una domanda senza risposta: vale zero punti.' : `Restano ${left} domande senza risposta: valgono zero punti.`) : 'Hai risposto a tutte le domande.',
      okLabel: 'Termina', okIcon: 'sign-out', danger: left > 0, onOk: endQuiz
    });
  });
  el('flagBtn').addEventListener('click',toggleFlag);

  // Timer (solo big card ora, compact rimosso)
  el('btnTimerPlay2').addEventListener('click',timerToggle);

  // Focus mode
  const btnFocus = el('btnFocusMode');
  if (btnFocus) btnFocus.addEventListener('click', () => toggleFocusMode());

  // Timer presets

  // Flashcard
  el('fcFlipWrap').addEventListener('click', flipCard);
  // Lo spazio lo gestisce già setupKeyboard: qui la carta girerebbe due volte
  el('fcFlipWrap').addEventListener('keydown', e => { if (e.key === 'Enter') flipCard(); });
  // Feedback flashcard — aggiorna Ebbinghaus e avanza
  el('btnFcCorrect').addEventListener('click', () => {
    const q = S.fc?.list?.[S.fc.idx];
    if (q) updateSpaced(String(q.id_domanda), true);
    _fcAdvance();
  });
  el('btnFcWrong').addEventListener('click', () => {
    const q = S.fc?.list?.[S.fc.idx];
    if (q) updateSpaced(String(q.id_domanda), false);
    _fcAdvance();
  });
  el('btnFcExit').addEventListener('click',()=>{ el('fcArena').classList.add('hidden'); el('fcSetup').classList.remove('hidden'); });
  // fc-order chips
  document.querySelectorAll('.fc-order-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.fc-order-chip').forEach(c=>c.classList.remove('active'));
      chip.classList.add('active');
    });
  });
  el('btnFcPrev').addEventListener('click',()=>{ if(S.fc.idx>0){ S.fc.idx--; renderFlashcard(); } });
  el('btnFcNext').addEventListener('click',()=>{ if(S.fc.idx<S.fc.list.length-1){ S.fc.idx++; renderFlashcard(); } });
  document.querySelectorAll('[name="fcStatus"]').forEach(r=>r.addEventListener('change',checkFcReady));

  // Tema: il pulsante in barra scambia chiaro e scuro; «Automatico» sta nel pannello Aspetto
  initTheme();

  // Palette colori (Graphite predefinita: nessun attributo). Persistita come il tema.
  initPalette();
  // Ricerca globale (Ctrl+K)
  el('btnGlobalSearch').addEventListener('click', openGlobalSearch);
  el('globalSearchInput').addEventListener('input', e => {
    clearTimeout(_searchTimeout);
    _searchTimeout = setTimeout(() => runGlobalSearch(e.target.value), 220);
  });

  // Modalità adattiva
  const btnAdapt = el('btnAdaptiveQuiz');
  if (btnAdapt) {
    btnAdapt.addEventListener('click', startAdaptiveQuiz);
    // Abilita solo se c'è almeno 1 materia con dati
    const hasData = SUBJECTS.some(s => (S.stats[s]?.total||0) >= 3);
    btnAdapt.disabled = !hasData;
  }

  // Ripetizione spaziata
  const btnSpaced = el('btnSpacedReview');
  if (btnSpaced) btnSpaced.addEventListener('click', startSpacedReview);
  // Aggiorna pill spaziata
  const spacedPill = el('spacedDuePill');
  if (spacedPill) {
    const n = getSpacedDueCount();
    spacedPill.textContent = n > 0 ? n : '';
    spacedPill.style.display = n > 0 ? 'inline-flex' : 'none';
  }

  // Note del quiz: barra di formattazione, apri/chiudi, Salva, Elimina (due tempi)
  document.querySelectorAll('[data-nc-toolbar]').forEach(n => { n.outerHTML = noteToolbarHTML(); });
  const ddShell = () => el('ddNoteArea').closest('.nc-shell');
  const ddAfterSave = () => {
    const area = el('ddNoteArea');
    el('btnDeleteNote').hidden = !getNoteForQuestion(area.dataset.qid);
    ncUpdateStatus(ddShell());
    updateNotesPreview();
  };
  el('btnNotesToggle')?.addEventListener('click', () => setNotesOpen(el('ddNotesBody').hidden));
  el('btnSaveNote').addEventListener('click', () => {
    const area = el('ddNoteArea');
    if (!area.dataset.qid) return;
    saveNoteForQuestion(area.dataset.qid, ceGetHTML(area));
    ddAfterSave();
    toast('Nota salvata', 'success', 1800);
  });
  el('btnDeleteNote').addEventListener('click', e => {
    const area = el('ddNoteArea');
    if (!area.dataset.qid || !ncArmDelete(e.currentTarget)) return;
    saveNoteForQuestion(area.dataset.qid, '');
    ceSetHTML(area, '');
    if (!el('ddNotePreview').hidden) ncSetMode(ddShell(), 'edit');
    ddAfterSave();
    toast('Nota eliminata', 'info', 1800);
  });
  // Salvataggio automatico quando si esce dall'editor
  el('ddNoteArea').addEventListener('blur', () => {
    const area = el('ddNoteArea');
    if (!area.dataset.qid) return;
    saveNoteForQuestion(area.dataset.qid, ceGetHTML(area));
    ddAfterSave();
  });

  el('btnShortcuts').addEventListener('click', () => openDialog('modalShortcuts'));

  // Keyboard
  setupKeyboard();

  // Initial gauge state
  updateGauge();

}

document.addEventListener('DOMContentLoaded',init);

/* ── RICORDO STIMATO AL GIORNO DELL'ESAME ──────────────────────
   Proietta la curva di dimenticanza di ogni domanda già ripassata fino alla
   data d'esame: P = exp(-giorni / S). S viene dal modello personale
   (fitPersonalStability) quando ci sono abbastanza revisioni; altrimenti si
   ricava dall'intervallo SM-2 della carta, che per costruzione corrisponde
   a circa l'85% di ricordo (S = intervallo / ln(1/0,85)). */
function estimateRecallAtExam() {
  const left = examDaysLeft();
  if (left === null || left < 0) return null;
  const examTs = _dayStart(Date.now()) + left * DAY_MS_R;
  const model = fitPersonalStability();
  const subjOf = new Map(S.db.map(q => [String(q.id_domanda), q.materia || '']));
  const bySubj = {};
  let sum = 0, n = 0, repeated = 0;
  for (const [id, card] of Object.entries(S.spaced)) {
    if (!card || !card.lastSeenTs || !subjOf.has(String(id))) continue;
    const stab = model ? model.stability : Math.max(1, card.interval || 1) / Math.log(1 / 0.85);
    // Le carte appena sbagliate (reviews 0) partono da una stabilità minima
    const s = card.reviews > 0 ? stab : Math.min(stab, 1);
    const p = Math.exp(-Math.max(0, examTs - card.lastSeenTs) / DAY_MS_R / s);
    const subj = subjOf.get(String(id));
    (bySubj[subj] ||= { sum: 0, n: 0 });
    bySubj[subj].sum += p; bySubj[subj].n++;
    sum += p; n++;
    if (card.reviews > 1) repeated++;
  }
  // Una sola risposta non dice quanto dura il ricordo: servono domande riviste almeno due volte
  if (n < 10 || (!model && repeated < 10)) return null;
  const subjects = Object.entries(bySubj)
    .filter(([, v]) => v.n >= 5)
    .map(([name, v]) => ({ name, pct: Math.round(v.sum / v.n * 100), n: v.n }))
    .sort((a, b) => a.pct - b.pct);
  return { pct: Math.round(sum / n * 100), n, subjects, personal: !!model, left };
}

/* Quanto resterà in mente il giorno dell'esame, senza altri ripassi */
function examRecallLine() {
  const r = estimateRecallAtExam();
  if (!r) return null;
  const when = r.left === 0 ? 'Oggi' : r.left === 1 ? 'Domani' : `Tra ${r.left} giorni`;
  const weak = r.subjects.length > 1 ? ` Più a rischio: ${SUBJ_SHORT[r.subjects[0].name] || r.subjects[0].name}.` : '';
  return { icon: 'brain', tone: r.pct >= 70 ? 'green' : r.pct >= 45 ? 'orange' : 'red',
    text: `${when}, senza altri ripassi, ricorderesti circa il ${r.pct}\u202F% delle ${r.n} domande fatte.${weak}` };
}
