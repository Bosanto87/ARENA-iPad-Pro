/* ARENA — 17-sessione.js — Quiz in sospeso (riprendi da dove eri) e sessione da 10 minuti.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine).
   Si aggancia a launchQuiz, endQuiz e updateQuizStats avvolgendole, come 14-extra.js. */
'use strict';

const RESUME_KEY = 'sim_ripresa';
let _suspended = null;

const _answeredIn = snap => snap ? snap.items.filter(i => i.a.chosen !== null || i.a.omitted).length : 0;

/* ── SALVATAGGIO ─────────────────────────────────────────────── */
/* Si salva a ogni risposta e a ogni cambio di domanda: su iPad il sistema può
   chiudere l'app senza preavviso. Delle domande bastano ID e ordine delle opzioni. */
function _snapshotQuiz() {
  const z = S.quiz;
  return {
    ts: Date.now(), idx: z.idx, official: !!z.official, timer: !!S.timer.enabled,
    elapsed: Date.now() - z.startTs, kind: z.kind || '', adaptive: !!z.adaptive, goal: S.sessionGoal ?? null, retry: !!S._isRetrySession,
    items: z.questions.map((q, i) => ({ id: q._id, opts: q._opts.map(o => o.text), a: { ...z.answers[i] } })),
  };
}
function saveQuizProgress() {
  if (!S.quiz.active || !S.quiz.questions.length) return;
  _suspended = _snapshotQuiz();
  lsSet(RESUME_KEY, _suspended);
}
function dropSuspendedQuiz() {
  _suspended = null;
  lsSet(RESUME_KEY, null);
  renderResumeCard();
}
/* Uscita dal quiz: con almeno una risposta resta in sospeso, altrimenti non c'è nulla da salvare */
function suspendQuiz() {
  saveQuizProgress();
  S.quiz.active = false;
  timerStop();
  if (_answeredIn(_suspended)) renderResumeCard(); else dropSuspendedQuiz();
}

/* ── RIPRESA ─────────────────────────────────────────────────── */
function resumeQuiz() {
  const snap = _suspended;
  if (!snap) return;
  const byId = new Map(S.db.map(q => [String(q.id_domanda), q]));
  const questions = [], answers = [];
  let idx = 0;
  snap.items.forEach((it, i) => {
    const raw = byId.get(String(it.id));
    if (!raw) return; // domanda tolta dal database nel frattempo
    const [q] = prepareQuestions([raw], false, false);
    const sameOptions = q._opts.length === it.opts.length && it.opts.every(t => q._opts.some(o => o.text === t));
    if (sameOptions) {
      q._opts = it.opts.map((text, k) => ({ ...q._opts.find(o => o.text === text), letter: String.fromCharCode(65 + k) }));
    }
    const a = { ...it.a, flagged: S.flagged.has(q._id) };
    // Opzioni cambiate da un aggiornamento: la vecchia risposta non è più confrontabile
    if (a.chosen !== null && !q._opts.some(o => o.text === a.chosen)) { a.chosen = null; a.correct = false; }
    if (i <= snap.idx) idx = questions.length;
    questions.push(q); answers.push(a);
  });
  if (!questions.length) { dropSuspendedQuiz(); toast('Le domande di questo quiz non ci sono più', 'warning'); return; }

  Object.assign(S.quiz, {
    active: true, official: snap.official, kind: snap.kind || '', adaptive: !!snap.adaptive, questions, answers, idx,
    startTs: Date.now() - (snap.elapsed || 0), pauseMs: 0, pauseTs: 0,
  });
  S.sessionGoal = snap.goal;
  S._isRetrySession = snap.retry;
  S.timer.enabled = snap.timer;
  timerStop();
  el('timerCardBig').style.display = snap.timer ? '' : 'none';
  navigateTo('quiz');
  renderQuestion();
}
function renderResumeCard() {
  const host = el('resumeCard');
  if (!host) return;
  const done = _answeredIn(_suspended);
  host.hidden = !done || S.quiz.active;
  if (host.hidden) { host.innerHTML = ''; return; }
  const tot = _suspended.items.length;
  const when = new Date(_suspended.ts).toLocaleString('it-IT', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  host.innerHTML = `
    <div class="resume-main">
      <strong class="resume-title">${_suspended.official ? "Simulazione d’esame in sospeso" : 'Quiz in sospeso'}</strong>
      <span class="resume-sub">${_plural(done, "risposta", "risposte")} su ${tot} · ${esc(when)}</span>
      <div class="resume-bar" aria-hidden="true"><span style="width:${Math.round(done / tot * 100)}%"></span></div>
    </div>
    <button type="button" class="btn" data-resume="drop">Chiudi</button>
    <button type="button" class="btn btn-primary" data-resume="go">Riprendi</button>`;
}

const _launchQuizOrig = launchQuiz;
launchQuiz = function (...args) {
  const done = _answeredIn(_suspended);
  if (!done || S.quiz.active) return _launchQuizOrig(...args);
  showConfirm({
    heading: 'Hai un quiz in sospeso',
    body: `Hai risposto a ${done} domande su ${_suspended.items.length}. Se ne inizi un altro, quello in sospeso si chiude.\nLe risposte già date restano nelle statistiche.`,
    okLabel: 'Inizia il nuovo', okIcon: 'play-circle', danger: false,
    onOk: () => { dropSuspendedQuiz(); _launchQuizOrig(...args); }
  });
};
const _endQuizOrig = endQuiz;
endQuiz = function () { const r = _endQuizOrig(); dropSuspendedQuiz(); return r; };
const _updateQuizStatsOrig = updateQuizStats;
updateQuizStats = function () { const r = _updateQuizStatsOrig(); saveQuizProgress(); return r; };

/* ── SESSIONE DA 10 MINUTI ───────────────────────────────────── */
/* Il numero di domande nasce dal ritmo reale dello studente, più il tempo per
   leggere la spiegazione. Precedenza: ripassi in scadenza, errori, domande nuove. */
const SHORT_SESSION_S = 600;
function shortSessionSize() {
  const sp = Object.values(S.speed).reduce((a, v) => ({ ms: a.ms + v.totalMs, n: a.n + v.count }), { ms: 0, n: 0 });
  const answer = sp.n >= 10 ? sp.ms / sp.n / 1000 : 25;
  return Math.min(24, Math.max(8, Math.round(SHORT_SESSION_S / (answer + 15))));
}
function startShortSession() {
  if (!S.db.length) { toast('Le domande non ci sono ancora: riprova dalla Home', 'error'); return; }
  const size = shortSessionSize();
  const byId = new Map(S.db.map(q => [String(q.id_domanda), q]));
  const picked = new Map();
  const take = (list, max) => {
    let n = 0;
    for (const q of list) {
      if (n >= max || picked.size >= size) break;
      const id = String(q.id_domanda);
      if (!picked.has(id)) { picked.set(id, q); n++; }
    }
    return n;
  };
  const due = getSpacedDueIds().sort((a, b) => S.spaced[a].nextReview - S.spaced[b].nextReview).map(id => byId.get(id)).filter(Boolean);
  const today = _dayKey(Date.now()); // rifare oggi un errore già confermato oggi non serve
  const errors = Object.entries(S.wrong).filter(([, w]) => !w.ok?.includes(today)).sort((a, b) => b[1].count - a[1].count).map(([id]) => byId.get(id)).filter(Boolean);
  const unseen = shuffle(S.db.filter(q => !S.seen.has(String(q.id_domanda))));
  let nDue = take(due, Math.ceil(size * .5));
  let nErr = take(errors, Math.ceil(size * .25));
  const nNew = take(unseen, size);
  nDue += take(due, size);
  nErr += take(errors, size);
  const rest = S.db.filter(q => !picked.has(String(q.id_domanda)));
  if (picked.size < size && rest.length) take(weightedSample(rest, size - picked.size), size);
  const parts = [[nDue, 'da ripassare'], [nErr, 'già sbagliate'], [nNew, 'nuove']].filter(([n]) => n).map(([n, t]) => `${n} ${t}`);
  launchQuiz([...picked.values()], true, true, false, false);
  if (S.quiz.active) toast(`10 minuti: ${_plural(picked.size, 'domanda', 'domande')}${parts.length ? ` (${parts.join(', ')})` : ''}`, 'info', 3600);
}

/* ── AVVIO ───────────────────────────────────────────────────── */
async function initSessione() {
  const saved = await IDB.get(RESUME_KEY);
  if (saved && Array.isArray(saved.items) && !S.quiz.active) _suspended = saved;
  renderResumeCard();
  el('resumeCard')?.addEventListener('click', e => {
    const act = e.target.closest('[data-resume]')?.dataset.resume;
    if (act === 'go') resumeQuiz();
    if (act === 'drop') showConfirm({
      heading: 'Chiudere il quiz in sospeso?',
      body: 'Le risposte già date restano nelle statistiche.',
      okLabel: 'Chiudi quiz', okIcon: 'play-circle', danger: false, onOk: dropSuspendedQuiz
    });
  });
  el('btnShortSession')?.addEventListener('click', startShortSession);
  // Ultima occasione per salvare quando l'app passa in secondo piano
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveQuizProgress(); });
}
