/* ARENA — 04-dashboard.js — Home, voto previsto, osservazioni, tab Obiettivi.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── HOME ────────────────────────────────────────────────────── */
function refreshDashboard() {
  // Debounce: se chiamata più volte nello stesso frame, esegue una sola volta
  if (_dashRafId) return;
  _dashRafId = requestAnimationFrame(() => {
    _dashRafId = null;
    _refreshDashboardNow();
  });
}
function _refreshDashboardNow() {
  el('panel-dashboard').classList.toggle('is-empty', !S.db.length);
  renderHomeHero(); renderVoteCard(); renderWeakCard(); renderHomeLinks();
  renderCalendar(); renderAnalysis(); renderNextBadge(); renderSessions();
  renderSubjectList(); updateUploadUI(); renderExamCountdown();
  document.querySelector('.stats-grid')?.classList.toggle('few-subjects', getDbComposition().length < 3);
}

const fmtN = n => n.toLocaleString('it-IT');
const _plural = (n, one, many) => `${fmtN(n)} ${n === 1 ? one : many}`;
const voteGap = d => d > 0 ? `Sei ${_plural(d, 'punto', 'punti')} sopra la sufficienza.`
  : d === 0 ? 'Sei alla sufficienza.' : `${d === -1 ? 'Manca un punto' : `Mancano ${-d} punti`} alla sufficienza.`;

/* In alto: quanto manca all'esame, il ritmo che serve e la settimana in corso */
function renderHomeHero() {
  const host = el('homeHero'), week = el('homeWeek');
  if (!host || !week) return;
  const { left, unseen, perDay } = examPace();
  const total = S.db.length, seen = total - unseen;
  const today = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const title = !total ? 'Benvenuto in ARENA'
    : left === null ? (seen ? _plural(seen, 'domanda vista', 'domande viste') : _plural(total, 'domanda pronta', 'domande pronte'))
    : left > 1 ? `${left} giorni all’esame` : left === 1 ? 'Domani c’è l’esame' : left === 0 ? 'Oggi c’è l’esame' : 'Esame passato';
  const sub = !total ? 'Le domande si caricano da sole.'
    : left === null ? `${seen ? `Su ${fmtN(total)} in tutto. ` : ''}Con la data dell’esame calcolo quante farne al giorno.`
    : left < 0 ? 'Scegli la data del prossimo appello per sapere quante domande fare al giorno.'
    : !unseen ? 'Hai già visto tutte le domande: adesso contano i ripassi.'
    : left === 0 ? 'Ripassa gli errori e le domande segnate.'
    : `Hai visto ${seen.toLocaleString('it-IT')} domande su ${total.toLocaleString('it-IT')}. ${perDay === 1 ? 'Con una nuova' : `Con ${perDay} nuove`} al giorno le vedi tutte in tempo.`;
  host.innerHTML = `
    <p class="hero-day">${today}</p>
    <h2 class="hero-title">${title}</h2>
    <p class="hero-sub">${sub}</p>
    ${total ? `<button type="button" class="link-btn" data-home="exam-date" title="Cambia la data dell’esame">${_si('calendar-blank', 16)}${left === null ? 'Imposta la data' : examDateText()}</button>` : ''}`;

  const start = _dayStart(Date.now()), dow = (new Date(start).getDay() + 6) % 7, target = dailyTarget();
  const dayAt = i => { const d = new Date(start); d.setDate(d.getDate() + i - dow); return d.getTime(); };
  const byDay = answersByDay();
  const days = Array.from({ length: 7 }, (_, i) => ({ n: byDay.get(_ymd(new Date(dayAt(i)))) || 0, ts: dayAt(i) }));
  const done = days[dow].n;
  week.hidden = !total;
  week.innerHTML = `
    <p class="week-now"><span class="week-n">${done}</span><span class="week-lbl">${done >= target ? 'domande svolte oggi, obiettivo raggiunto' : `domande svolte oggi su ${target}`}</span></p>
    <ol class="week-days">${days.map((d, i) => `
      <li class="week-day${i === dow ? ' is-today' : ''}${d.n >= target ? ' is-full' : ''}" title="${new Date(d.ts).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' })}: ${_plural(d.n, 'domanda', 'domande')}">
        <span class="week-bar"><span style="height:${d.n ? Math.max(12, Math.min(100, d.n / target * 100)) : 0}%"></span></span>
        <span class="week-d">${'LMMGVSD'[i]}</span></li>`).join('')}</ol>`;
}
function examDateText() {
  const [y, m, d] = _examDate.split('-').map(Number);
  const t = new Date(y, m - 1, d).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  return t[0].toUpperCase() + t.slice(1);
}

/* ── PROIEZIONE VOTO IN TRENTESIMI ───────────────────────────── */
/* Accuratezza globale pesata sul volume reale di domande per materia nel DB,
   proiettata su scala 0-30 (100% → 30/30, 60% → 18/30). Si pesano solo le
   materie con dati (≥3 risposte), rinormalizzando: le materie mai affrontate
   non azzerano il voto ma riducono la "copertura", mostrata a parte. */
const voto30Label = (voto, accuracy) => accuracy > 0.98 ? '30L' : String(Math.round(Math.min(voto, 30)));
const sessVoto30  = sess => sess.voto30 ?? (sess.total > 0 ? sess.correct / sess.total * 30 : 0);
const fmtSessVoto = sess => { const l = voto30Label(sessVoto30(sess), sess.total ? sess.correct / sess.total : 0); return l === '30L' ? l : l + '/30'; };

function calcExamScore30() {
  // Stima dal modello (19-registro.js): risposte recenti, capitolo per capitolo
  const RING_C = 2 * Math.PI * 42;
  const model = knowledgeModel();
  const breakdown = {};
  let acc = 0, wSum = 0;
  getDbComposition().forEach(([s, weight]) => {
    const answered = S.stats[s]?.total || 0, hasData = answered >= 3;
    const rate = hasData ? modelRate(s) : 0;
    breakdown[s] = { rate, weight, hasData, answered };
    if (hasData) { acc += rate * weight; wSum += weight; }
  });
  const accuracy = wSum > 0 ? acc / wSum : 0;
  Object.values(breakdown).forEach(b => { b.contrib = b.hasData && wSum > 0 ? b.rate * b.weight / wSum * 30 : 0; });
  const voto = accuracy * 30;
  // Esito sul voto arrotondato, coerente con quanto mostrato (17,9 → "18" → sufficiente)
  return { voto, accuracy, coverage: model.total ? model.seen / model.total : 0, units: model.units, lode: accuracy > 0.98, passed: Math.round(voto) >= PASS_GRADE, breakdown, RING_C };
}

/* Voto previsto: numero, fascia probabile e scala da 1 a 30 */
function renderVoteCard() {
  const host = el('homeVote');
  if (!host) return;
  const model = S.db.length ? knowledgeModel() : null;
  const hasData = SUBJECTS.some(s => (S.stats[s]?.total || 0) >= 3);
  if (!hasData || !S.db.length) {
    host.innerHTML = `<h3 class="card-title">Voto previsto</h3>${emptyState('exam', 'Rispondi ad almeno tre domande per avere una prima stima')}`;
    return;
  }
  const r = calcExamScore30(), proj = computeExamProjection();
  const voto = Math.round(Math.min(r.voto, 30));
  const lo = proj ? Math.round(proj.p10) : voto, hi = proj ? Math.round(proj.p90) : voto;
  const tone = voto >= PASS_GRADE ? 'ok' : voto >= 15 ? 'near' : 'ko';
  // Sotto metà del database la stima poggia su capitoli mai provati: va detto accanto al voto
  const provisional = model.seen < model.total / 2;
  const started = r.units.filter(u => u.seen).length;
  host.innerHTML = `
    <h3 class="card-title">Voto previsto</h3>
    <p class="vote-n">${voto30Label(r.voto, r.accuracy).replace('30L', '30 e lode')}<small>su 30</small></p>
    <p class="vote-txt">${lo === hi ? '' : `Tra ${lo} e ${hi}. `}${provisional
      ? `Stima provvisoria: hai visto il ${Math.round(r.coverage * 100)}\u202F% delle domande${r.units.some(u => u.chap) ? `, in ${started} capitoli su ${r.units.length}` : ''}.`
      : voteGap(voto - PASS_GRADE)}</p>
    <div class="vote-scale is-${tone}" role="img" aria-label="Voto previsto ${voto} su 30, tra ${lo} e ${hi}">
      ${Array.from({ length: 30 }, (_, i) => `<i class="${i + 1 === voto ? 'is-now' : i + 1 >= lo && i + 1 <= hi ? 'is-range' : ''}"></i>`).join('')}
    </div>
    <div class="vote-marks" aria-hidden="true"><span>1</span><span>18</span><span>30</span></div>`;
}

/* Capitoli da ripassare: i più deboli tra quelli con abbastanza risposte */
function renderWeakCard() {
  const host = el('homeWeak');
  if (!host) return;
  const weak = weakestChapters().slice(0, 4);
  host.innerHTML = '<h3 class="card-title">Capitoli da ripassare</h3>' + (weak.length ? `
    <ul class="weak-list">${weak.map(({ c, pct }) => {
      const [num, ...rest] = chapterName(c).split(' · ');
      return `<li class="weak-row">
        <span class="weak-num">${esc(num.replace('Cap. ', ''))}</span>
        <span class="weak-name">${esc(rest.join(' · ') || num)}</span>
        <span class="bar" aria-hidden="true"><span style="width:${pct}%"></span></span>
        <span class="weak-pct">${pct}\u202F%</span>
        <button type="button" class="btn btn-tint btn-sm" data-home="chapter" data-chapter="${esc(c.key)}" aria-label="Ripassa ${esc(chapterName(c))}">Ripassa</button>
      </li>`; }).join('')}</ul>`
    : emptyState('books', 'Dopo qualche risposta per capitolo trovi qui i più deboli'));
}

/* Tre scorciatoie con il loro conteggio */
function renderHomeLinks() {
  const host = el('homeLinks');
  if (!host) return;
  const { unseen } = examPace();
  const link = (act, tone, icon, n, lbl) => `
    <button type="button" class="home-link" data-home="${act}"${n ? '' : ' disabled'}>
      <span class="tile tone-${tone}">${_si(icon, 18)}</span>
      <span class="home-link-txt"><strong>${n.toLocaleString('it-IT')}</strong><span>${lbl}</span></span>
      ${_si('caret-right', 14)}</button>`;
  const errors = Object.keys(S.wrong).length;
  host.innerHTML = link('spaced', 'orange', 'arrows-clockwise', getSpacedDueCount(), 'da ripassare oggi')
    + link('errors', 'red', 'x', errors, errors === 1 ? 'errore da confermare' : 'errori da confermare')
    + link('never', 'blue', 'sparkle', unseen, 'mai viste');
}
function initHome() {
  el('panel-dashboard').addEventListener('click', e => {
    const a = e.target.closest('[data-home]');
    if (!a) return;
    const act = a.dataset.home;
    if (act === 'exam-date') _openExamDatePop(true);
    else if (act === 'spaced') startSpacedReview();
    else if (act === 'errors' || act === 'goals') navigateTo(act);
    else if (act === 'chapter') startChapterQuiz(a.dataset.chapter);
    else if (act === 'sessions') { _sessAll = !_sessAll; renderSessions(); }
    else if (act === 'subject') { applyQuickSubjectToSetup(a.dataset.subj); navigateTo('setup'); }
    else if (act === 'never') {
      const r = document.querySelector('[name="qStatus"][value="never"]');
      r.checked = true;
      navigateTo('setup');
    }
  });
}

/* Fascia di voto probabile: prove simulate da EXAM_SIZE domande divise tra i capitoli
   come nella Simulazione d'Esame. La preparazione di ogni capitolo varia entro la sua
   incertezza, quindi con pochi dati la fascia è larga. Il risultato resta in memoria
   finché non arrivano nuove risposte, così il numero non balla a ogni apertura. */
let _projCache = { model: null, value: null };
function computeExamProjection() {
  if (!S.db.length || !SUBJECTS.some(s => (S.stats[s]?.total || 0) >= 5)) return null;
  const model = knowledgeModel();
  if (_projCache.model === model) return _projCache.value;
  const size = Math.min(EXAM_SIZE, model.total);
  const quotas = allocateProportional(size, model.units.map(u => [u.key, u.n / model.total]));
  const parts = model.units.filter(u => quotas[u.key]).map(u => ({ ...u, k: quotas[u.key] }));
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  const N = 3000, scores = [];
  for (let i = 0; i < N; i++) {
    let ok = 0;
    for (const u of parts) {
      const p = Math.min(1, Math.max(0, u.p + u.sd * gauss()));
      for (let k = 0; k < u.k; k++) if (Math.random() < p) ok++;
    }
    scores.push(ok / size * 30);
  }
  scores.sort((a, b) => a - b);
  const pct = q => scores[Math.floor(q * (N - 1))];
  _projCache = { model, value: { p10: pct(0.1), p50: pct(0.5), p90: pct(0.9) } };
  return _projCache.value;
}

/* Quale materia conviene studiare oggi: punti dell'esame ancora da guadagnare */
function computeStudyPriority() {
  if (!S.db.length || !SUBJECTS.some(s => (S.stats[s]?.total || 0) >= 5)) return null;
  return getDbComposition().map(([subj, weight]) => {
    const rate = modelRate(subj);
    return { subj, delta: weight * (1 - rate) * 30, accuracy: Math.round(rate * 100) };
  }).sort((a, b) => b.delta - a.delta);
}

/* Osservazioni ricavate dai dati. Ripassi, capitolo più debole e voto previsto hanno
   già il loro spazio nella Home: qui c'è solo quello che non si vede altrove. */
function studyInsights() {
  const lines = [];
  const rated = SUBJECTS.map(s => ({ s, st: S.stats[s] || { total: 0, correct: 0 } }))
    .filter(x => x.st.total >= 5).map(x => ({ ...x, r: Math.round(x.st.correct / x.st.total * 100) })).sort((a, b) => a.r - b.r);
  if (rated.length > 1) {
    const lo = rated[0], hi = rated.at(-1);
    lines.push({ icon:'chart-line-up', tone:'green', text:`Vai meglio in ${SUBJ_SHORT[hi.s]} (${hi.r}\u202F%) che in ${SUBJ_SHORT[lo.s]} (${lo.r}\u202F%).` });
  }
  const priority = computeStudyPriority();
  if (priority && priority.length > 1 && priority[0].delta > 1) {
    lines.push({ icon:'target', tone:'blue', text:`Oggi conviene ${subjName(priority[0].subj)}: è la materia con più punti ancora da guadagnare.` });
  }
  const recall = examRecallLine();
  if (recall) lines.push(recall);
  const weekAgo = Date.now() - 7 * 864e5;
  const rec = S.sessions.filter(s => s.ts > weekAgo).length;
  if (S.sessions.length) lines.push(rec
    ? { icon:'calendar-check', tone:'purple', text:`${_plural(rec, 'sessione', 'sessioni')} negli ultimi sette giorni.` }
    : { icon:'calendar-check', tone:'orange', text:'Nessuna sessione negli ultimi sette giorni.' });
  // Rendimento sotto pressione: simulazione a tempo contro pratica libera
  const p = computePressurePerformance();
  if (p && Math.abs(p.gap) >= 6) {
    const a = p.officialAcc.toFixed(0), b = p.practiceAcc.toFixed(0);
    lines.push(p.gap > 0
      ? { icon:'timer', tone:'orange', text:`Con il tempo che scorre rendi meno: ${a}\u202F% nelle simulazioni, ${b}\u202F% nei quiz liberi.` }
      : { icon:'timer', tone:'green', text:`Con il tempo che scorre rendi di più: ${a}\u202F% nelle simulazioni, ${b}\u202F% nei quiz liberi.` });
  }
  return lines;
}

/* Confronta l'accuratezza tra Simulazioni d'Esame (a tempo) e pratica libera:
   dati già raccolti per ogni sessione (correct/total, flag official), mai
   incrociati finora — le statistiche generali li mediano insieme, nascondendo
   un eventuale calo di rendimento specifico sotto il vincolo del tempo. */
function computePressurePerformance() {
  const official = S.sessions.filter(s => s.official && sessFaced(s) > 0);
  const practice = S.sessions.filter(s => !s.official && sessFaced(s) > 0);
  if (official.length < 3 || practice.length < 3) return null;
  const acc = arr => arr.reduce((a,s) => a + s.correct, 0) / arr.reduce((a,s) => a + sessFaced(s), 0) * 100;
  const officialAcc = acc(official), practiceAcc = acc(practice);
  return { officialAcc, practiceAcc, gap: practiceAcc - officialAcc };
}

function renderAnalysis() {
  const host = el('homeAnalysis');
  if (!host) return;
  const lines = studyInsights();
  host.hidden = !lines.length;
  host.innerHTML = `<h3 class="card-title">Come stai andando</h3>
    <ul class="insight-list">${lines.map(l => `<li><span class="tile tile-sm tone-${l.tone}">${_si(l.icon, 15)}</span><span>${esc(l.text)}</span></li>`).join('')}</ul>`;
}

/* Il traguardo più vicino tra quelli non ancora sbloccati */
function renderNextBadge() {
  const host = el('homeBadge');
  if (!host) return;
  const earned = BADGES.filter(b => S.badges.has(b.id)).length;
  const best = BADGES.filter(b => !S.badges.has(b.id))
    .map(b => ({ b, p: getBadgeProgress(b.id) }))
    .filter(x => x.p && x.p[1] && x.p[0] < x.p[1])
    .sort((x, y) => y.p[0] / y.p[1] - x.p[0] / x.p[1])[0];
  host.innerHTML = `<div class="card-row"><h3 class="card-title">Prossimo traguardo</h3>
      <button type="button" class="link-btn" data-home="goals">${earned} di ${BADGES.length}${_si('caret-right', 12)}</button></div>` + (best ? `
    <div class="next-badge">${badgeMedal(best.b)}
      <div class="next-badge-txt"><strong>${esc(best.b.name)}</strong><span>${esc(best.b.desc)}</span>
        <span class="next-badge-prog"><span class="bar"><span style="width:${Math.max(4, best.p[0] / best.p[1] * 100).toFixed(1)}%"></span></span>${fmtN(best.p[0])} di ${fmtN(best.p[1])}</span></div>
    </div>` : '<p class="card-text">Completa un quiz per sbloccare i primi traguardi.</p>');
}

/* Materie caricate, in righe: toccandone una si apre «Avvia Quiz» già filtrato */
function renderSubjectList() {
  const host = el('subjectList');
  if (!host) return;
  const loaded = getDbComposition().map(([s]) => s);
  const cnt = {}, seen = {};
  S.db.forEach(q => {
    cnt[q.materia] = (cnt[q.materia] || 0) + 1;
    if (S.seen.has(String(q.id_domanda))) seen[q.materia] = (seen[q.materia] || 0) + 1;
  });
  const planTotal = CURRICULUM.reduce((n, y) => n + y.subjects.length, 0);
  host.innerHTML = loaded.map(s => {
    const st = S.stats[s] || { total: 0, correct: 0 }, n = cnt[s] || 0;
    const done = n ? Math.round((seen[s] || 0) / n * 100) : 0;
    const year = CURRICULUM_INFO[s]?.year;
    return `<button type="button" class="subj-row" data-home="subject" data-subj="${esc(s)}">
      <span class="tile" style="--c:${SUBJ_COLOR[s]}">${_si(SUBJ_ICON[s] || 'book-open', 18)}</span>
      <span class="subj-row-main"><strong>${esc(subjName(s))}</strong>
        <span>${year ? `${year}° anno · ` : ''}${(seen[s] || 0).toLocaleString('it-IT')} di ${_plural(n, 'domanda vista', 'domande viste')}</span></span>
      <span class="bar" aria-hidden="true"><span style="width:${done}%"></span></span>
      <span class="subj-row-pct">${st.total ? `${Math.round(st.correct / st.total * 100)}\u202F%<small>giuste</small>` : '<small>da iniziare</small>'}</span>
      ${_si('caret-right', 14)}</button>`;
  }).join('') + `<p class="card-note">${_plural(loaded.length, 'materia caricata', 'materie caricate')} su ${planTotal} del piano di studi, ${S.db.length.toLocaleString('it-IT')} domande in tutto.</p>`;
}
const SESSIONS_SHOWN = 5;
let _sessAll = false;
function renderSessions() {
  const host=el('sessionsList');
  const more=el('btnSessionsAll');
  more.hidden=S.sessions.length<=SESSIONS_SHOWN;
  more.textContent=_sessAll?'Mostra meno':'Mostra tutte';
  more.setAttribute('aria-expanded',String(_sessAll));
  if (!S.sessions.length){ host.innerHTML=emptyState('calendar-blank', 'Ancora nessuna sessione'); return; }
  host.innerHTML=[...S.sessions].reverse().slice(0,_sessAll?50:SESSIONS_SHOWN).map(sess=>{
    const pct=sess.total>0?Math.round(sess.correct/sess.total*100):0;
    const cls=pct>=70?'s-good':pct>=50?'s-ok':'s-bad';
    const subjs=(sess.subjects||[]).map(s=>SUBJ_SHORT[s]||s).join(', ');
    const time = sess.elapsed ? ` in ${fmtTime(sess.elapsed)}` : '';
    const score = sess.official ? fmtSessVoto(sess) : Number(sess.score).toFixed(1) + ' pt';
    return `<div class="session-row">
      <span class="sess-score ${cls}">${score}</span>
      <span class="sess-body"><strong>${sess.official ? 'Simulazione' : 'Quiz'}${subjs ? ` · ${esc(subjs)}` : ''}</strong>
        <span>${sess.official ? `${pct}\u202F% giuste` : `${sess.correct} giuste su ${sess.total}`}${time}</span></span>
      <span class="sess-date">${fmtDay(sess.ts)}</span>
    </div>`;
  }).join('');
}
/* Calibrazione metacognitiva: non "quante ne sai" ma "sai di sapere le cose
   che sai". Ogni risposta con dichiarazione di fiducia viene loggata; da qui
   si calcola quanto la fiducia dichiarata corrisponde davvero all'esito —
   un "sicuro" sbagliato pesa in modo diverso da un "incerto" sbagliato. */
function logCalibration(confident, correct) {
  S.calibrationLog.push({ confident, correct, ts: Date.now() });
  if (S.calibrationLog.length > 2000) S.calibrationLog = S.calibrationLog.slice(-2000);
  lsSet(LS.calibrationLog, S.calibrationLog);
}
function computeCalibration() {
  const log = S.calibrationLog;
  if (log.length < 10) return null;
  const sure   = log.filter(r => r.confident);
  const unsure = log.filter(r => !r.confident);
  const pct = arr => arr.length ? Math.round(arr.filter(r => r.correct).length / arr.length * 100) : null;
  // Brier score: media di (probabilità dichiarata - esito)^2. "Sicuro" = p=1, "Incerto" = p=0.5.
  // Più basso è meglio; 0 = calibrazione perfetta, 0.25 = equivalente a tirare a caso sempre "incerto".
  const brier = log.reduce((sum, r) => {
    const p = r.confident ? 1 : 0.5;
    const outcome = r.correct ? 1 : 0;
    return sum + (p - outcome) ** 2;
  }, 0) / log.length;
  return {
    n: log.length,
    surePct: pct(sure), sureCount: sure.length,
    unsurePct: pct(unsure), unsureCount: unsure.length,
    overconfident: sure.filter(r => !r.correct).length,
    brier: brier.toFixed(3),
  };
}

/* Giorni consecutivi di studio fino a oggi (o fino a ieri, se oggi non hai ancora studiato) */
function consecutiveStudyDays() {
  const days = answersByDay(), d = new Date();
  if (!days.get(_ymd(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.get(_ymd(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
/* Miglior accuratezza (%) tra le materie con almeno 30 risposte */
function bestModuleMastery() {
  return SUBJECTS.reduce((best, s) => {
    const st = S.stats[s];
    return st && st.total >= 30 ? Math.max(best, Math.round(st.correct / st.total * 100)) : best;
  }, 0);
}

function getBadgeProgress(id) {
  const tot = SUBJECTS.reduce((a,s)=>a+(S.stats[s]?.total||0),0);
  const notesCount = Object.keys(S.notes).length;
  const perfectCount = S.sessions.filter(s=>s.wrong===0&&s.total>=10&&s.omitted===0).length;
  const noOmit3Count = S.sessions.filter(s=>s.omitted===0&&s.total>=20).length;
  const examSessions = S.sessions.filter(s=>s.official && s.total>0);
  const officialCount = examSessions.filter(s=>sessVoto30(s)>=PASS_GRADE).length;
  const bestVoto = Math.floor(examSessions.reduce((m,s)=>Math.max(m, sessVoto30(s)), 0));
  const maxAnswered = SUBJECTS.reduce((m,s)=>Math.max(m, S.stats[s]?.total||0), 0);
  const map = {
    first:[S.sessions.length,1], sessions5:[S.sessions.length,5], sessions20:[S.sessions.length,20], sessions50:[S.sessions.length,50],
    q100:[tot,100], q500:[tot,500], q1000:[tot,1000], q2500:[tot,2500], q5000:[tot,5000], q10000:[tot,10000],
    seen500:[S.seen.size,500], seen2000:[S.seen.size,2000],
    halfway:[S.seen.size, Math.ceil(S.db.length/2)], completionist:[S.seen.size, S.db.length],
    streak5:[S.streak.best,5], streak10:[S.streak.best,10], streak20:[S.streak.best,20], streak30:[S.streak.best,30], streak50:[S.streak.best,50],
    ironLegion:[S.streak.best,100],
    perfect3:[perfectCount,3], perfect10:[perfectCount,10],
    noOmit3:[noOmit3Count,3],
    cleaner:[S.stats.totalErrorsCleared||0,20],
    amnesia:[S.stats.amnesiaCount||0,5],
    flagmaster:[S.flagged.size,30],
    adaptive:[S.stats.adaptiveCount||0,5],
    scholar:[notesCount,5], archivist:[notesCount,20],
    fcMaster:[S.stats.fcFlips||0,50],
    allSubjects:[SUBJECTS.filter(s=>(S.stats[s]?.total||0)>=10).length, SUBJECTS.length],
    tuttologo:[SUBJECTS.filter(s=>(S.stats[s]?.total||0)>=10 && (S.stats[s].correct/S.stats[s].total)>=0.9).length, SUBJECTS.length],
    lode30:[bestVoto,30], passExam:[Math.min(bestVoto,PASS_GRADE),PASS_GRADE],
    official3:[officialCount,3], official5:[officialCount,5],
    moduleMastery: maxAnswered < 30 ? [maxAnswered,30] : [Math.min(bestModuleMastery(),85),85],
    studySystematic:[Math.min(consecutiveStudyDays(),5),5],
    memoryVault:[S.stats.spacedRecovered||0,15],
    allHourHero:[new Set(S.sessions.map(s=>new Date(s.ts).getHours())).size,24],
    skullHunter:[S.stats.recoveredChronic||0,10],
  };
  return map[id] || null;
}

/* ── TAB OBIETTIVI ───────────────────────────────────────────── */
/* Tutto calcolato da dati reali: sessioni (domande per giorno), statistiche,
   domande viste, data d'esame e progressi dei traguardi (getBadgeProgress). */
function dailyTarget() {
  const { perDay } = examPace();
  return perDay ? Math.max(10, Math.min(perDay, 200)) : 30;
}
const WEEK_DAYS_TARGET = 5;
let _goalsFilter = 'all';

function _ringSVG(pct, cls = '') {
  const C = 2 * Math.PI * 30, p = Math.max(0, Math.min(1, pct));
  return `<svg class="g-ring ${cls}" viewBox="0 0 72 72" aria-hidden="true">
    <circle cx="36" cy="36" r="30" class="g-ring-track"/>
    <circle cx="36" cy="36" r="30" class="g-ring-fill${p >= 1 ? ' is-done' : ''}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}"/>
  </svg>`;
}

function renderGoals() {
  const top = el('goalsTop'); if (!top) return;
  const now = new Date(), today = _dayStart(now.getTime());
  const dayAt = (base, add) => { const d = new Date(base); d.setDate(d.getDate() + add); return d.getTime(); };

  // Oggi
  const target = dailyTarget();
  const byDay = answersByDay(), doneOn = ts => byDay.get(_ymd(new Date(ts))) || 0;
  const doneToday = doneOn(today);
  const todayLeft = Math.max(0, target - doneToday);

  // Settimana corrente (lunedì → domenica)
  const monday = dayAt(today, -((now.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const from = dayAt(monday, i), n = doneOn(from);
    return { from, n, isToday: from === today, future: from > today };
  });
  const weekDone = week.reduce((x, d) => x + d.n, 0);
  const activeDays = week.filter(d => d.n > 0).length;
  const weekTarget = target * WEEK_DAYS_TARGET;
  const DOW = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];

  // Esame
  const { left, unseen, perDay } = examPace();
  const total = S.db.length, seenPct = total ? Math.round((total - unseen) / total * 100) : 0;
  const examBody = left === null
    ? `<p class="g-text">Imposta la data dell’esame per sapere quante domande fare al giorno.</p>
       <button type="button" class="btn btn-primary g-cta" data-goal-action="exam-date">${_si('calendar-blank', 16)} Imposta data dell’esame</button>`
    : `<div class="g-big"><span class="g-big-num">${left > 0 ? left : left === 0 ? 'Oggi' : '—'}</span><span class="g-big-lbl">${left > 0 ? (left === 1 ? 'giorno all’esame' : 'giorni all’esame') : left === 0 ? 'esame oggi' : 'esame passato'}</span></div>
       <div class="g-bar"><span style="width:${seenPct}%"></span></div>
       <p class="g-text">${seenPct}\u202F% delle domande già viste${perDay ? ` · servono <strong>${perDay}</strong> domande nuove al giorno` : ''}.</p>`;

  top.innerHTML = `
    <article class="card g-card">
      <header class="g-head"><span class="g-head-icon">${_si('target', 15)}</span><h3>Oggi</h3><span class="g-tag">${todayLeft ? `ne mancano ${todayLeft}` : 'completato'}</span></header>
      <div class="g-ring-row">
        <div class="g-ring-wrap">${_ringSVG(doneToday / target)}<span class="g-ring-num">${Math.min(100, Math.round(doneToday / target * 100))}\u202F%</span></div>
        <div><span class="g-big-num g-sm">${doneToday}<small>/${target}</small></span><span class="g-big-lbl">domande svolte oggi</span>
        <p class="g-text">${perDay ? 'Obiettivo calcolato sulla data d’esame.' : 'Obiettivo standard: 30 domande al giorno.'}</p></div>
      </div>
      ${todayLeft ? `<button type="button" class="btn btn-tint g-cta" data-goal-action="quiz">${_si('play-circle', 16)}<span>Fai un quiz</span>${_si('caret-right', 14)}</button>` : ''}
    </article>
    <article class="card g-card">
      <header class="g-head"><span class="g-head-icon">${_si('calendar-check', 15)}</span><h3>Questa settimana</h3><span class="g-tag">${activeDays}/${WEEK_DAYS_TARGET} giorni</span></header>
      <div class="g-week" role="list">${week.map((d, i) => `
        <span class="g-day${d.n ? ' is-on' : ''}${d.isToday ? ' is-today' : ''}${d.future ? ' is-future' : ''}" role="listitem" title="${new Date(d.from).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' })}: ${_plural(d.n, 'domanda', 'domande')}">
          <span class="g-day-dot">${d.n ? _si('check', 12) : ''}</span><span class="g-day-lbl">${DOW[i]}</span></span>`).join('')}
      </div>
      <div class="g-bar"><span style="width:${Math.min(100, weekDone / weekTarget * 100).toFixed(1)}%"></span></div>
      <p class="g-text"><strong>${weekDone}</strong> di ${weekTarget} domande (${WEEK_DAYS_TARGET} giorni × ${target}).</p>
    </article>
    <article class="card g-card">
      <header class="g-head"><span class="g-head-icon">${_si('calendar-blank', 15)}</span><h3>Esame</h3>${left !== null ? `<button type="button" class="btn btn-xs g-head-act" data-goal-action="exam-date" aria-label="Cambia la data dell’esame">${_si('pencil-simple', 12)} Cambia</button>` : ''}</header>
      ${examBody}
    </article>`;

  // Percorso complessivo
  const totQ = SUBJECTS.reduce((x, s) => x + (S.stats[s]?.total || 0), 0);
  const totC = SUBJECTS.reduce((x, s) => x + (S.stats[s]?.correct || 0), 0);
  const metric = (val, lbl) => `<div class="g-metric"><span class="g-metric-val">${val}</span><span class="g-metric-lbl">${lbl}</span></div>`;
  el('goalsPath').innerHTML = `
    <div class="card-head"><h3>Il tuo percorso</h3></div>
    <div class="g-metrics">
      ${metric(totQ.toLocaleString('it-IT'), 'domande svolte')}
      ${metric(totQ ? Math.round(totC / totQ * 100) + '\u202F%' : '—', 'precisione complessiva')}
      ${metric(total ? seenPct + '\u202F%' : '—', 'domande già viste')}
      ${metric(consecutiveStudyDays(), 'giorni di studio di fila')}
      ${metric(S.streak.best, 'record di risposte giuste di fila')}
    </div>`;

  // Traguardi
  const items = BADGES.map(b => {
    const earned = S.badges.has(b.id);
    const p = earned ? null : getBadgeProgress(b.id);
    const ratio = earned ? 1 : p && p[1] ? Math.min(1, p[0] / p[1]) : 0;
    return { b, earned, p, ratio };
  });
  const earnedN = items.filter(x => x.earned).length;
  const near = items.filter(x => !x.earned && x.ratio > 0 && x.ratio < 1).sort((x, y) => y.ratio - x.ratio).slice(0, 3);
  el('goalsBadgesCount').textContent = `${earnedN} di ${BADGES.length}`;
  const counts = { all: BADGES.length, earned: earnedN, todo: BADGES.length - earnedN };
  document.querySelectorAll('[data-goals-n]').forEach(n => { n.textContent = counts[n.dataset.goalsN]; });
  el('goalsBadgesSummary').innerHTML = `
    <div class="g-bar g-bar-lg"><span style="width:${(earnedN / BADGES.length * 100).toFixed(1)}%"></span></div>
    ${near.length ? `<div class="g-near"><span class="g-sub">I più vicini</span>${near.map(x => `
      <div class="g-near-item">
        ${badgeMedal(x.b)}
        <span class="g-near-txt"><strong>${esc(x.b.name)}</strong><span>${esc(x.b.desc)}</span></span>
        <span class="g-near-val">${fmtN(x.p[0])}/${fmtN(x.p[1])}</span>
      </div>`).join('')}</div>` : ''}`;
  const visible = items.filter(x => _goalsFilter === 'all' || (_goalsFilter === 'earned' ? x.earned : !x.earned));
  el('goalsBadges').innerHTML = BADGE_GROUP_ORDER.map(g => {
    const list = visible.filter(x => x.b.group === g);
    if (!list.length) return '';
    const all = items.filter(x => x.b.group === g);
    return `<section class="g-group" aria-label="${g}">
      <header class="g-group-head"><h4>${g}</h4><span>${all.filter(x => x.earned).length}/${all.length}</span></header>
      <div class="g-badges">${list.map(x => `
        <div class="g-badge${x.earned ? ' is-earned' : ''}">
          ${badgeMedal(x.b)}
          <div class="g-badge-body">
            <strong>${esc(x.b.name)}</strong>
            <span class="g-badge-desc">${esc(x.b.desc)}</span>
            ${x.earned ? `<span class="g-badge-state">${_si('check-circle', 12)} Sbloccato</span>`
              : x.p ? `<span class="g-badge-prog"><span class="g-bar g-bar-sm"><span style="width:${Math.max(3, x.ratio * 100).toFixed(1)}%"></span></span><span>${fmtN(x.p[0])}/${fmtN(x.p[1])}</span></span>`
              : `<span class="g-badge-state is-locked">Da sbloccare</span>`}
          </div>
        </div>`).join('')}</div>
    </section>`;
  }).join('') || emptyState('trophy', 'Nessun traguardo in questa vista');
}

function initGoals() {
  el('panel-goals')?.addEventListener('click', e => {
    const f = e.target.closest('[data-goals-filter]');
    if (f) {
      _goalsFilter = f.dataset.goalsFilter;
      el('panel-goals').querySelectorAll('[data-goals-filter]').forEach(c => c.setAttribute('aria-pressed', String(c === f)));
      renderGoals();
      return;
    }
    const a = e.target.closest('[data-goal-action]');
    if (!a) return;
    if (a.dataset.goalAction === 'exam-date') _openExamDatePop(true);
    else if (a.dataset.goalAction === 'quiz') navigateTo('setup');
  });
}

