/* ARENA — 11-colonne-calendario.js — Colonne laterali, conto alla rovescia, calendario, ripple.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── COLONNE LATERALI + CONTO ALLA ROVESCIA ESAME ───────────── */
/* Solo lettura dello stato esistente (sessioni, ripassi, statistiche,
   traguardi): l'unico dato nuovo è la data dell'esame, salvata a parte. */
const EXAM_DATE_KEY = 'sim_examdate';
_SVG.target = '<svg class="lg lg-star" width="16" height="16" aria-hidden="true"></svg>';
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
const answeredBetween = (from, to) => S.sessions.reduce((n, s) => (s.ts >= from && s.ts < to ? n + (s.total || 0) : n), 0);

function renderExamCountdown() {
  const val = el('examCountdownVal'), btn = el('examCountdown');
  if (!val || !btn) return;
  const left = examDaysLeft();
  btn.classList.remove('is-soon', 'is-urgent', 'is-set');
  if (left === null) { val.textContent = 'Data esame'; return; }
  btn.classList.add('is-set');
  if (left > 0) val.textContent = `−${left} ${left === 1 ? 'giorno' : 'giorni'}`;
  else if (left === 0) val.textContent = 'Esame oggi';
  else val.textContent = 'Esame passato';
  if (left >= 0 && left <= 7) btn.classList.add('is-urgent');
  else if (left > 7 && left <= 30) btn.classList.add('is-soon');
}

function _railHead(icon, title, extra = '') {
  return `<header class="rail-head"><span class="rail-head-icon">${_si(icon, 14)}</span><h4>${title}</h4>${extra}</header>`;
}

function renderRailExam() {
  const host = el('railExam'); if (!host) return;
  const { left, unseen, perDay } = examPace();
  const total = S.db.length, seenPct = total ? Math.round((total - unseen) / total * 100) : 0;
  if (left === null) {
    host.innerHTML = _railHead('calendar-blank', 'Esame') + `
      <p class="rail-text">Imposta la data del tuo esame: vedrai il conto alla rovescia e quante domande fare ogni giorno.</p>
      <button type="button" class="btn btn-primary btn-sm btn-full" data-rail-action="exam-date">${_si('calendar-blank', 14)} Imposta data</button>`;
    return;
  }
  const [y, m, d] = _examDate.split('-').map(Number);
  const dateTxt = new Date(y, m - 1, d).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const big = left > 0 ? left : left === 0 ? 'Oggi' : '—';
  const sub = left > 0 ? (left === 1 ? 'giorno all\'esame' : 'giorni all\'esame') : left === 0 ? 'in bocca al lupo!' : 'esame passato';
  const pace = !total ? 'Carica un database per calcolare il ritmo.'
    : perDay === null ? (left === 0 ? 'Ripassa gli errori e le segnate.' : 'Scegli la prossima data d\'esame.')
    : unseen === 0 ? 'Hai già visto tutte le domande: ora ripassa gli errori.'
    : `<strong>${perDay}</strong> domande nuove al giorno per vederle tutte (${unseen} mai viste).`;
  host.innerHTML = _railHead('calendar-blank', 'Esame', `<button type="button" class="rail-link" data-rail-action="exam-date">Cambia</button>`) + `
    <div class="rail-exam-big"><span class="rail-exam-num">${big}</span><span class="rail-exam-sub">${sub}</span></div>
    <p class="rail-exam-date">${esc(dateTxt)}</p>
    <div class="rail-progress"><div class="rail-progress-fill" style="width:${seenPct}%"></div></div>
    <p class="rail-text">${seenPct}\u202F% del database già visto. ${pace}</p>`;
}

function renderRailGoal() {
  const host = el('railGoal'); if (!host) return;
  const today = _dayStart(Date.now());
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
  const done = answeredBetween(today, tomorrow.getTime());
  const target = dailyTarget();
  const pct = Math.min(1, done / target);
  const C = 2 * Math.PI * 30;
  const streak = consecutiveStudyDays();
  host.innerHTML = _railHead('target', 'Obiettivo di oggi') + `
    <div class="rail-goal">
      <svg class="rail-goal-ring" viewBox="0 0 72 72" aria-hidden="true">
        <circle cx="36" cy="36" r="30" class="rail-goal-track"/>
        <circle cx="36" cy="36" r="30" class="rail-goal-fill${pct >= 1 ? ' is-done' : ''}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}"/>
      </svg>
      <div class="rail-goal-txt">
        <span class="rail-goal-num">${done}<small>/${target}</small></span>
        <span class="rail-goal-lbl">${pct >= 1 ? 'Obiettivo raggiunto' : `mancano ${target - done} domande`}</span>
      </div>
    </div>
    <div class="rail-streak">${_si('fire', 14)}<span><strong>${streak}</strong> ${streak === 1 ? 'giorno' : 'giorni'} di studio di fila</span></div>`;
}

Object.assign(_SVG, { check: '<svg class="lg lg-checkmark" width="16" height="16" aria-hidden="true"></svg>', plus: '<svg class="lg lg-plus-math" width="16" height="16" aria-hidden="true"></svg>', 'chevron-left': '<svg class="lg lg-back" width="16" height="16" aria-hidden="true"></svg>', 'chevron-right': '<svg class="lg lg-forward" width="16" height="16" aria-hidden="true"></svg>', edit: '<svg class="lg lg-edit" width="16" height="16" aria-hidden="true"></svg>' });
/* Calendario di studio: mese con numeri dei giorni, intensità di studio per
   giorno (domande risposte nelle sessioni), giorno dell'esame e un'agenda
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

const _ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const _fromYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const _savePlan = () => lsSet(PLANNER_KEY, _plan);
const _planOn = day => _plan.filter(p => p.date === day)
  .sort((a, b) => (a.done - b.done) || (a.time || '99').localeCompare(b.time || '99') || a.created - b.created);

function renderRailCalendar() {
  const host = el('railCalendar'); if (!host) return;
  const now = new Date();
  const todayKey = _ymd(now);
  if (!_calMonth) _calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  if (!_calSel) _calSel = todayKey;

  // Domande risposte per giorno (dalle sessioni salvate)
  const perDay = new Map();
  S.sessions.forEach(s => { const k = _ymd(new Date(s.ts)); perDay.set(k, (perDay.get(k) || 0) + (s.total || 0)); });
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
    cells += `<button type="button" class="${cls}" data-rail-action="cal-pick" data-date="${key}" title="${tip}" aria-label="${tip}"${key === _calSel ? ' aria-pressed="true"' : ''}>
      <span class="cal-num">${d.getDate()}</span><span class="cal-dots">${dots}</span></button>`;
  }

  // Agenda del giorno selezionato
  const selDate = _fromYmd(_calSel);
  const selLabel = selDate.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const selN = perDay.get(_calSel) || 0;
  const items = _planOn(_calSel);
  const list = items.length ? `<ul class="cal-items">${items.map(p => `
      <li class="cal-item t-${p.type}${p.done ? ' is-done' : ''}">
        <button type="button" class="cal-check" data-rail-action="cal-toggle" data-id="${p.id}" aria-label="${p.done ? 'Segna come da fare' : 'Segna come fatto'}">${p.done ? _si('check-circle', 15) : ''}</button>
        <div class="cal-item-body">
          <span class="cal-item-title">${esc(p.title)}</span>
          <span class="cal-item-meta"><span class="cal-chip">${PLAN_TYPES[p.type].label}</span>${p.time ? `<span class="cal-time">${p.time}</span>` : ''}</span>
        </div>
        <button type="button" class="cal-del" data-rail-action="cal-del" data-id="${p.id}" aria-label="Elimina">${_si('x', 13)}</button>
      </li>`).join('')}</ul>` : `<p class="cal-empty">Niente in programma.</p>`;

  // Prossimi impegni da oggi in poi (non fatti)
  const upcoming = _plan.filter(p => !p.done && p.date >= todayKey && p.date !== _calSel)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99')).slice(0, 3);
  const upHTML = upcoming.length ? `
    <div class="cal-upcoming"><span class="cal-sub">Prossimi</span>${upcoming.map(p => {
      const dd = _fromYmd(p.date);
      return `<button type="button" class="cal-up t-${p.type}" data-rail-action="cal-pick" data-date="${p.date}">
        <span class="cal-up-date"><b>${dd.getDate()}</b>${dd.toLocaleDateString('it-IT', { month: 'short' })}</span>
        <span class="cal-up-title">${esc(p.title)}</span></button>`;
    }).join('')}</div>` : '';

  const monthLabel = _calMonth.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  host.innerHTML = _railHead('calendar-blank', 'Calendario', `<button type="button" class="rail-link" data-rail-action="cal-today">Oggi</button>`) + `
    <div class="cal-nav">
      <button type="button" class="cal-arrow" data-rail-action="cal-prev" aria-label="Mese precedente">${_si('chevron-left', 14)}</button>
      <span class="cal-month">${monthLabel}</span>
      <button type="button" class="cal-arrow" data-rail-action="cal-next" aria-label="Mese successivo">${_si('chevron-right', 14)}</button>
    </div>
    <div class="cal-dow" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>G</span><span>V</span><span>S</span><span>D</span></div>
    <div class="cal-grid">${cells}</div>
    <div class="cal-legend" aria-hidden="true"><span>studio</span><i class="lvl0"></i><i class="lvl1"></i><i class="lvl2"></i><i class="lvl3"></i><i class="lvl4"></i>
      <span class="cal-legend-sep"></span><i class="cd-task"></i>attività<i class="cd-reminder"></i>promem.<i class="cd-deadline"></i>scad.</div>
    <div class="cal-agenda">
      <div class="cal-agenda-head"><strong>${esc(selLabel)}</strong>${selN ? `<span>${selN} domande</span>` : ''}</div>
      ${_calSel === _examDate ? `<div class="cal-exam-note">${_si('trophy', 14)} Giorno dell'esame</div>` : ''}
      ${list}
      <form class="cal-add" data-cal-form autocomplete="off">
        <input type="text" name="title" class="cal-input" maxlength="80" placeholder="Aggiungi attività, promemoria, scadenza…" aria-label="Nuovo impegno" required>
        <div class="cal-add-row">
          <div class="cal-types" role="radiogroup" aria-label="Tipo">
            ${Object.entries(PLAN_TYPES).map(([k, t], i) => `<label class="cal-type t-${k}"><input type="radio" name="type" value="${k}"${i === 0 ? ' checked' : ''}><span>${t.label}</span></label>`).join('')}
          </div>
          <input type="time" name="time" class="cal-time-input" aria-label="Ora (facoltativa)">
          <button type="submit" class="cal-submit" aria-label="Aggiungi">${_si('plus', 15)}</button>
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
  renderRailCalendar();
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
  renderRailCalendar();
  el('railCalendar')?.querySelector('.cal-input')?.focus();
}

function renderRailDue() {
  const host = el('railDue'); if (!host) return;
  const n = getSpacedDueCount();
  host.innerHTML = _railHead('calendar-check', 'Ripassi di oggi') + (n > 0 ? `
    <div class="rail-due"><span class="rail-due-num">${n}</span><span class="rail-due-lbl">${n === 1 ? 'domanda in scadenza' : 'domande in scadenza'}</span></div>
    <button type="button" class="btn btn-primary btn-sm btn-full" data-rail-action="spaced">${_si('play-circle', 14)} Ripassa ora</button>` : `
    <p class="rail-ok">${_si('check-circle', 14)} Tutto in pari, nessun ripasso in scadenza.</p>`);
}

function renderRailWeak() {
  const host = el('railWeak'); if (!host) return;
  const weak = weakestChapters().slice(0, 3);
  if (weak.length) {
    host.innerHTML = _railHead('chart-line-up', 'Capitoli da rinforzare') + `
    <div class="rail-weak">${weak.map(({ c, pct }) => `
      <button type="button" class="rail-weak-row" data-rail-action="chapter" data-chapter="${esc(c.key)}" style="--c:var(--accent)" title="Ripassa ${esc(chapterName(c))}">
        <span class="rail-weak-name">${esc(chapterName(c))}</span>
        <span class="rail-weak-pct">${pct}\u202F%</span>
        <span class="rail-weak-bar"><span style="width:${pct}%"></span></span>
      </button>`).join('')}
    </div>`;
    return;
  }
  const rows = SUBJECTS
    .map(s => ({ s, st: S.stats[s] || { total: 0, correct: 0 } }))
    .filter(x => x.st.total >= 5)
    .map(x => ({ ...x, pct: Math.round(x.st.correct / x.st.total * 100) }))
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 3);
  host.innerHTML = _railHead('chart-line-up', 'Da rinforzare') + (rows.length ? `
    <div class="rail-weak">${rows.map(r => `
      <button type="button" class="rail-weak-row" data-rail-action="subject" data-subj="${esc(r.s)}" style="--c:${SUBJ_COLOR[r.s] || 'var(--accent)'}" title="Allenati su ${esc(r.s)}">
        <span class="rail-weak-name">${esc(SUBJ_SHORT[r.s] || r.s)}</span>
        <span class="rail-weak-pct">${r.pct}\u202F%</span>
        <span class="rail-weak-bar"><span style="width:${r.pct}%"></span></span>
      </button>`).join('')}
    </div>` : `<p class="rail-text">Rispondi ad almeno 5 domande per materia: qui compariranno le più deboli.</p>`);
}

function renderRailNextBadge() {
  const host = el('railNextBadge'); if (!host) return;
  const earned = BADGES.filter(b => S.badges.has(b.id)).length;
  let best = null;
  BADGES.forEach(b => {
    if (S.badges.has(b.id)) return;
    const p = getBadgeProgress(b.id);
    if (!p || !p[1]) return;
    const ratio = p[0] / p[1];
    if (ratio < 1 && (!best || ratio > best.ratio)) best = { b, p, ratio };
  });
  const head = _railHead('trophy', 'Prossimo traguardo', `<button type="button" class="rail-link" data-rail-action="goals">${earned}/${BADGES.length}</button>`);
  if (!best) { host.innerHTML = head + `<p class="rail-text">Completa un quiz per sbloccare i primi traguardi.</p>`; return; }
  host.innerHTML = head + `
    <div class="rail-badge" style="--c:${best.b.color}">
      <span class="rail-badge-emoji">${best.b.emoji}</span>
      <div class="rail-badge-txt"><strong>${esc(best.b.name)}</strong><span>${esc(best.b.desc)}</span></div>
    </div>
    <div class="rail-progress"><div class="rail-progress-fill" style="width:${Math.max(4, best.ratio * 100).toFixed(1)}%;background:${best.b.color}"></div></div>
    <p class="rail-text rail-mono">${best.p[0]} / ${best.p[1]}</p>`;
}

function renderRails() {
  renderExamCountdown();
  renderRailExam(); renderRailGoal(); renderRailCalendar();
  renderRailDue(); renderRailWeak(); renderRailNextBadge();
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
      <button type="button" class="cal-arrow" data-dp-move="-1" aria-label="Mese precedente">${_si('chevron-left', 14)}</button>
      <span class="cal-month">${_dpMonth.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}</span>
      <button type="button" class="cal-arrow" data-dp-move="1" aria-label="Mese successivo">${_si('chevron-right', 14)}</button>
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
    _dpMonth = null;
    renderExamDatePicker();
    setTimeout(() => pop.querySelector('.cal-day.is-sel, .cal-day.is-today')?.focus(), 0);
  }
}
async function initRails() {
  _examDate = (await IDB.get(EXAM_DATE_KEY)) || null;
  _plan = (await IDB.get(PLANNER_KEY)) || [];
  el('examCountdown')?.addEventListener('click', e => { e.stopPropagation(); _openExamDatePop(); });
  el('btnExamDateSave')?.addEventListener('click', () => {
    const v = el('examDateInput').value;
    if (!v) { toast('Scegli una data', 'warning'); return; }
    _examDate = v; lsSet(EXAM_DATE_KEY, v);
    _openExamDatePop(false); renderRails();
    toast(`📅 Esame fissato: mancano ${examDaysLeft()} giorni`, 'success');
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
    _openExamDatePop(false); renderRails();
  });
  document.addEventListener('mousedown', e => {
    const pop = el('examDatePop');
    if (pop && !pop.hidden && !e.target.closest('.exam-cd-wrap')) _openExamDatePop(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el('examDatePop')?.hidden) _openExamDatePop(false); });
  // Azioni delle colonne laterali (delegate: il contenuto viene ridisegnato)
  document.querySelectorAll('.side-rail, #homeToday').forEach(rail => rail.addEventListener('click', e => {
    const a = e.target.closest('[data-rail-action]'); if (!a) return;
    const act = a.dataset.railAction;
    if (act.startsWith('cal-')) { _calAction(act, a); return; }
    if (act === 'exam-date') _openExamDatePop(true);
    else if (act === 'spaced') startSpacedReview();
    else if (act === 'chapter') startChapterQuiz(a.dataset.chapter);
    else if (act === 'goals') navigateTo('goals');
    else if (act === 'subject') { applyQuickSubjectToSetup(a.dataset.subj); navigateTo('setup'); }
  }));
  el('railCalendar')?.addEventListener('submit', e => {
    if (!e.target.matches('[data-cal-form]')) return;
    e.preventDefault(); _calSubmit(e.target);
  });
  renderRails();
  // Promemoria del giorno all'apertura dell'app
  const todayKey = _ymd(new Date());
  const dueToday = _plan.filter(p => p.date === todayKey && !p.done);
  if (dueToday.length) setTimeout(() => toast(`📌 Oggi in agenda: ${dueToday.slice(0, 2).map(p => p.title).join(', ')}${dueToday.length > 2 ? ` e altri ${dueToday.length - 2}` : ''}`, 'info', 6000), 1200);
}

async function init() {
  if (_initDone) return;
  _initDone = true;
  cacheHotElements();

  // Show a minimal loading state while restoring persisted data
  const _setReady = (ok, errMsg) => {
    if (!ok) {
      document.body.insertAdjacentHTML('afterbegin',
        `<div style="position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;
          align-items:center;justify-content:center;background:var(--bg-app);color:var(--txt-0);gap:1rem">
          <svg class="lg lg-info" width="32" height="32" aria-hidden="true"></svg>
          <p style="font-weight:700;max-width:340px;text-align:center">${errMsg}</p>
          <button type="button" class="btn btn-primary" onclick="indexedDB.deleteDatabase('SimulazioniDB');localStorage.clear();location.reload()">Ripristina e ricarica</button>
        </div>`
      );
      return false;
    }
    return true;
  };

  try {
    await IDB.init(); // Apre connessione a IndexedDB (ed esegue migrazione se avevi vecchi dati)
    await loadState(); // Carica il database asincronamente senza bloccare la UI
  } catch (e) {
    console.error('[init] loadState failed:', e);
    _setReady(false, 'Errore nel caricamento dei dati salvati. Puoi ripristinare o ricaricare.');
    return;
  }

  _setReady(true);
  updateUploadUI(); updateHUD(); refreshDashboard();
  initRails();
  autoLoadQuestionFiles(); // JSON della cartella database_domande/ (solo via http)
  initGoals();
  initDecks(); // mazzi tematici (13-mazzi.js)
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
  el('btnCloseMisconceptions')?.addEventListener('click', () => el('modalMisconceptions').classList.add('hidden'));
  el('modalMisconceptions')?.addEventListener('click', e => { if (e.target === el('modalMisconceptions')) el('modalMisconceptions').classList.add('hidden'); });
  el('btnMisconceptionPrev')?.addEventListener('click', () => { if (_misconceptionIdx > 0) { _misconceptionIdx--; renderMisconceptionCard(); } });
  el('btnMisconceptionNext')?.addEventListener('click', () => {
    if (_misconceptionIdx < _misconceptionList.length - 1) { _misconceptionIdx++; renderMisconceptionCard(); }
    else el('modalMisconceptions').classList.add('hidden');
  });
  el('btnOmit').addEventListener('click',omitQuestion);
  el('btnFinish').addEventListener('click',endQuiz);

  // Termina anticipato
  el('btnTerminate').addEventListener('click', () => {
    el('modalTerminate').classList.remove('hidden');
  });
  el('btnCloseTerminate').addEventListener('click', () => {
    el('modalTerminate').classList.add('hidden');
  });
  el('btnTerminateCancel').addEventListener('click', () => {
    el('modalTerminate').classList.add('hidden');
  });
  el('btnTerminateConfirm').addEventListener('click', () => {
    el('modalTerminate').classList.add('hidden');
    endQuiz();
  });
  el('modalTerminate').addEventListener('click', e => {
    if (e.target === el('modalTerminate')) el('modalTerminate').classList.add('hidden');
  });
  el('flagBtn').addEventListener('click',toggleFlag);
  el('ddToggleBtn').addEventListener('click',toggleDeepDive);

  // Timer (solo big card ora, compact rimosso)
  el('btnTimerPlay2').addEventListener('click',timerToggle);

  // Focus mode
  const btnFocus = el('btnFocusMode');
  if (btnFocus) btnFocus.addEventListener('click', () => toggleFocusMode());

  // Timer presets

  // Flashcard
  el('fcFlipWrap').addEventListener('click', () => {
    const isFlipped = el('fcFlipWrap').classList.toggle('flipped');
    // Mostra i bottoni feedback quando la card viene girata
    const fbRow = el('fcFeedbackRow');
    if (fbRow) fbRow.classList.toggle('hidden', !isFlipped);
  });
  el('fcFlipWrap').addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const isFlipped = el('fcFlipWrap').classList.toggle('flipped');
      const fbRow = el('fcFeedbackRow');
      if (fbRow) fbRow.classList.toggle('hidden', !isFlipped);
    }
  });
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

  // Toggle tema chiaro/scuro (persistito; l'attributo iniziale lo mette già
  // lo script anti-flash in <head>, qui serve solo il click per cambiarlo)
  el('btnThemeToggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('themePref', next); } catch(e) {}
    updateAppIcon();
  });

  // Palette colori (Graphite predefinita: nessun attributo). Persistita come il tema.
  initPalette();
  // Card in vetro: la luce segue il puntatore (variabili --mx/--my lette dal CSS)
  document.addEventListener('pointermove', e => {
    const c = e.target.closest?.('.card');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', `${e.clientX - r.left}px`);
    c.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });

  // Ricerca globale (Ctrl+K)
  el('btnGlobalSearch').addEventListener('click', openGlobalSearch);
  el('btnCloseGlobalSearch').addEventListener('click', () => el('modalGlobalSearch').classList.add('hidden'));
  el('modalGlobalSearch').addEventListener('click', e => { if (e.target === el('modalGlobalSearch')) el('modalGlobalSearch').classList.add('hidden'); });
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
  const btnDashSpaced = el('btnDashSpaced');
  if (btnDashSpaced) btnDashSpaced.addEventListener('click', startSpacedReview);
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

  // Shortcuts modal
  el('btnShortcuts').addEventListener('click',()=>el('modalShortcuts').classList.remove('hidden'));
  el('btnCloseShortcuts').addEventListener('click',()=>el('modalShortcuts').classList.add('hidden'));
  el('modalShortcuts').addEventListener('click',e=>{ if(e.target===el('modalShortcuts')) el('modalShortcuts').classList.add('hidden'); });

  // Keyboard
  setupKeyboard();

  // Initial gauge state
  updateGauge();

}

document.addEventListener('DOMContentLoaded',init);

/* ── Ripple al clic sui pulsanti ── */
(function(){
  const s = document.createElement('style');
  s.textContent = '.btn-ripple{position:absolute;border-radius:50%;background:rgba(255,255,255,.25);transform:scale(0);animation:btnRipple .55s ease-out forwards;pointer-events:none;z-index:4}@keyframes btnRipple{to{transform:scale(5);opacity:0}}';
  document.head.appendChild(s);
})();

document.addEventListener('click', e => {
  const btn = e.target.closest('.btn');
  if (!btn || btn.disabled) return;
  const r   = btn.getBoundingClientRect();
  const sz  = Math.max(r.width, r.height);
  const rip = document.createElement('div');
  rip.className = 'btn-ripple';
  rip.style.cssText = `width:${sz}px;height:${sz}px;left:${e.clientX-r.left-sz/2}px;top:${e.clientY-r.top-sz/2}px`;
  btn.appendChild(rip);
  setTimeout(() => rip.remove(), 600);
}, { passive: true });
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

/* Riga per l'Analisi Giornaliera: ricordo previsto e materia più a rischio */
function examRecallBriefingLine() {
  const r = estimateRecallAtExam();
  if (!r) return null;
  const weak = r.subjects[0];
  const when = r.left === 0 ? 'oggi' : r.left === 1 ? 'domani' : `tra ${r.left} giorni`;
  const color = r.pct >= 70 ? 'var(--green)' : r.pct >= 45 ? 'var(--amber)' : 'var(--red)';
  let text = `Senza altri ripassi, all'esame (${when}) ricorderesti circa il ${r.pct} % delle ${r.n} domande fatte`;
  if (weak && r.subjects.length > 1) text += `; la più a rischio è ${SUBJ_SHORT[weak.name] || weak.name} (${weak.pct} %)`;
  return { icon: 'brain', color, text: text + '.' };
}
