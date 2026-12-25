/* ARENA — 04-dashboard.js — Dashboard, proiezione voto, prontezza, tab Obiettivi.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── DASHBOARD ───────────────────────────────────────────────── */
function refreshDashboard() {
  // Debounce: se chiamata più volte nello stesso frame, esegue una sola volta
  if (_dashRafId) return;
  _dashRafId = requestAnimationFrame(() => {
    _dashRafId = null;
    _refreshDashboardNow();
  });
}
function _refreshDashboardNow() {
  renderOverviewCards(); renderSessions();
  renderExamCard(); renderProntezzaCard();
  updateUploadUI(); // la quota di domande viste cambia dopo ogni quiz
  document.querySelector('.stats-grid')?.classList.toggle('few-subjects', getDbComposition().length < 3);
  const dueEl = el('spacedDueCount');
  if (dueEl) {
    const n = getSpacedDueCount();
    dueEl.textContent = n > 0 ? `${n} da ripassare oggi` : 'Nessuna ripetizione in scadenza';
    dueEl.className = n > 0 ? 'spaced-due-alert' : 'spaced-due-ok';
  }
  renderRails();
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
  const RING_C = 2 * Math.PI * 42;
  const breakdown = {};
  let acc = 0, wSum = 0;
  getDbComposition().forEach(([s, weight]) => {
    const st      = S.stats[s] || { total:0, correct:0 };
    const rate    = st.total > 0 ? st.correct / st.total : 0;
    const hasData = st.total >= 3;
    breakdown[s]  = { rate, weight, hasData, answered: st.total };
    if (hasData) { acc += rate * weight; wSum += weight; }
  });
  const accuracy = wSum > 0 ? acc / wSum : 0;
  Object.values(breakdown).forEach(b => { b.contrib = b.hasData && wSum > 0 ? b.rate * b.weight / wSum * 30 : 0; });
  const voto = accuracy * 30;
  // Esito sul voto arrotondato, coerente con quanto mostrato (17,9 → "18" → sufficiente)
  return { voto, accuracy, coverage: wSum, lode: accuracy > 0.98, passed: Math.round(voto) >= PASS_GRADE, max: 30, breakdown, RING_C };
}

function renderExamCard() {
  const host = el('dashExamCard');
  if (!host) return;
  const head = `
    <div class="card-head exam-card-head">
      <div class="card-head-icon" aria-hidden="true">${_si('grad-cap', 16)}</div>
      <h3>Proiezione Voto</h3>
      <span class="exam-card-tag">in trentesimi · sufficienza ${PASS_GRADE}/30</span>
    </div>`;
  const hasData = SUBJECTS.some(s => (S.stats[s]?.total||0) >= 3);
  if (!hasData || !S.db.length) {
    host.innerHTML = head + `<div class="exam-empty">${emptyState('exam', S.db.length
      ? 'Rispondi ad almeno 3 domande di una materia per attivare la proiezione del voto'
      : 'Carica un database di domande per iniziare')}</div>`;
    return;
  }
  const r     = calcExamScore30();
  const proj  = computeExamProjection();
  const label = voto30Label(r.voto, r.accuracy);
  const tone  = r.lode ? 'lode' : r.passed ? 'pass' : r.voto >= 15 ? 'near' : 'fail';
  const verdict = r.lode ? '30 e lode' : r.passed ? 'Sufficiente' : 'Insufficiente';
  const offset = r.RING_C * (1 - Math.min(r.voto, 30) / 30);
  // Tacca della sufficienza sul ring (18/30 = 60% della circonferenza)
  const a = 2 * Math.PI * (PASS_GRADE / 30);
  const tick = [35, 49].map(rad => [50 + rad * Math.cos(a), 50 + rad * Math.sin(a)].map(v => v.toFixed(2)));
  const gapTxt = r.passed ? `margine +${Math.max(0, r.voto - PASS_GRADE).toFixed(1)}` : `mancano ${(PASS_GRADE - r.voto).toFixed(1)} punti`;
  const band = proj ? `${Math.round(proj.p10)}–${Math.round(proj.p90)}` : '—';

  const subjRows = Object.entries(r.breakdown).sort((x, y) => y[1].weight - x[1].weight);
  const segments = subjRows.filter(([,b]) => b.contrib > 0).map(([s, b]) =>
    `<div class="exam-seg" style="flex:${b.contrib.toFixed(3)};background:${SUBJ_COLOR[s]}" title="${esc(s)}: +${b.contrib.toFixed(1)} punti"></div>`).join('');
  const chips = subjRows.map(([s, b]) => `
    <span class="exam-chip${b.hasData ? '' : ' is-idle'}" style="--chip-col:${SUBJ_COLOR[s]}" title="${esc(s)} — peso ${Math.round(b.weight*100)}\u202F% del database">
      <span class="exam-chip-dot"></span>${esc(SUBJ_SHORT[s] || s)}
      <b>${b.hasData ? Math.round(b.rate*100) + '\u202F%' : '—'}</b>
    </span>`).join('');

  host.innerHTML = head + `
    <div class="exam-card-body exam-tone-${tone}">
      <div class="exam-ring-wrap">
        <svg class="dash-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle class="dash-ring-track" cx="50" cy="50" r="42"/>
          <circle class="dash-ring-fill exam-ring-fill" cx="50" cy="50" r="42"
            stroke-dasharray="${r.RING_C.toFixed(1)}" stroke-dashoffset="${r.RING_C.toFixed(1)}" id="examRingFill"/>
          <line class="exam-ring-tick" x1="${tick[0][0]}" y1="${tick[0][1]}" x2="${tick[1][0]}" y2="${tick[1][1]}"/>
        </svg>
        <div class="exam-ring-inner">
          <span class="exam-ring-num">${label}</span>
          <span class="exam-ring-den">/30</span>
        </div>
      </div>
      <div class="exam-main">
        <div class="exam-verdict-row">
          <span class="exam-verdict">${verdict}</span>
          <span class="exam-gap">${gapTxt}</span>
        </div>
        <div class="exam-metrics">
          <div class="exam-metric"><span class="exam-metric-val">${Math.round(r.accuracy*100)}\u202F%</span><span class="exam-metric-lbl">Accuratezza pesata</span></div>
          <div class="exam-metric"><span class="exam-metric-val">${Math.round(r.coverage*100)}\u202F%</span><span class="exam-metric-lbl">Copertura DB</span></div>
          <div class="exam-metric"><span class="exam-metric-val">${band}</span><span class="exam-metric-lbl">Fascia Monte Carlo</span></div>
          <div class="exam-metric"><span class="exam-metric-val">${SUBJECTS.length}</span><span class="exam-metric-lbl">Materie</span></div>
        </div>
        <div class="exam-scale" aria-hidden="true">
          <div class="exam-scale-track">
            ${proj ? `<div class="exam-scale-band" style="left:${(proj.p10/30*100).toFixed(1)}%;width:${Math.max(1, (proj.p90-proj.p10)/30*100).toFixed(1)}%"></div>` : ''}
            <div class="exam-scale-segs" style="width:${(Math.min(r.voto, 30)/30*100).toFixed(1)}%">${segments}</div>
            <div class="exam-scale-mark" style="left:${(PASS_GRADE/30*100).toFixed(1)}%"></div>
          </div>
          <div class="exam-scale-labels">
            <span>0</span><span style="left:${(PASS_GRADE/30*100).toFixed(1)}%">18</span><span>30L</span>
          </div>
        </div>
        <div class="exam-chips">${chips}</div>
      </div>
    </div>`;
  setTimeout(() => {
    const ring = el('examRingFill');
    if (ring) ring.style.strokeDashoffset = offset.toFixed(1);
  }, 350);
}

/* ── INDICE DI PRONTEZZA + ANALISI GIORNALIERA ───────────────── */
function calcProntezza() {
  // 1. Performance ponderata sul peso reale di ogni materia nel DB (0-50)
  let perfScore = 0;
  getDbComposition().forEach(([s, weight]) => {
    const st   = S.stats[s] || { total:0, correct:0 };
    const rate  = st.total >= 5 ? st.correct / st.total : (st.total >= 1 ? st.correct / st.total * 0.5 : 0);
    perfScore  += rate * weight * 50;
  });
  // 2. Costanza settimanale (0-20)
  const now   = Date.now();
  const week  = 7 * 24 * 3600 * 1000;
  const days  = new Set(S.sessions.filter(s => now - s.ts < week).map(s => new Date(s.ts).toDateString()));
  const consistScore = (days.size / 7) * 20;
  // 3. Bonus trend errori in calo (0-10)
  const totalAns  = SUBJECTS.reduce((a,s) => a + (S.stats[s]?.total||0), 0);
  const errorRate = totalAns > 0 ? Object.keys(S.wrong).length / totalAns : 0;
  const trendBonus= totalAns >= 20 ? Math.max(0, 10 - errorRate * 40) : 0;
  // 4. Penalità per i ripassi scaduti (0-15): conta la quota, non il numero,
  //    perché ora ogni risposta dei quiz entra nella ripetizione spaziata
  const cards     = Object.keys(S.spaced).length;
  const spacedPen = cards ? getSpacedDueCount() / cards * 15 : 0;

  return Math.round(Math.max(0, Math.min(100, perfScore + consistScore + trendBonus - spacedPen)));
}

/* Proiezione voto via simulazione Monte Carlo: usa l'accuratezza storica
   reale per materia (S.stats) e una prova da EXAM_SIZE domande ripartite in
   proporzione al peso di ogni materia nel database caricato. Restituisce una
   fascia di voto in trentesimi (10°-90° percentile), non una media secca —
   onesto sull'incertezza invece di un unico numero. Serve almeno una materia
   con 5+ risposte, altrimenti la stima sarebbe solo rumore attorno al 50%. */
function getExamComposition() {
  if (!S.db.length) return null;
  const quotas = allocateProportional(Math.min(EXAM_SIZE, S.db.length), getDbComposition());
  const composition = Object.entries(quotas).map(([s, n]) => [s, { total: n }]);
  if (!composition.some(([s]) => (S.stats[s]?.total || 0) >= 5)) return null;
  return composition.length ? composition : null;
}

/* Simula N esami Monte Carlo data una composizione (materia -> n. domande) e,
   opzionalmente, un override di accuratezza per una singola materia (usato da
   computeStudyPriority per il confronto "e se migliorassi qui?"). Ritorna solo
   la mediana: basta e avanza per un confronto relativo tra materie, e permette
   N più basso (più veloce) rispetto alla proiezione completa con percentili. */
function simulateMedianScore(composition, N, overrideSubj, overrideP) {
  const scores = [];
  for (let i = 0; i < N; i++) {
    let score = 0;
    for (const [subj, d] of composition) {
      let p;
      if (subj === overrideSubj) p = overrideP;
      else { const st = S.stats[subj]; p = (st && st.total >= 5) ? st.correct / st.total : 0.5; }
      let correct = 0;
      for (let k = 0; k < d.total; k++) { if (Math.random() < p) correct++; }
      score += correct * SCORE.correct + (d.total - correct) * SCORE.wrong;
    }
    scores.push(score);
  }
  scores.sort((a,b) => a-b);
  return scores[Math.floor(0.5 * (N - 1))];
}

function computeExamProjection() {
  const composition = getExamComposition();
  if (!composition) return null;
  const N = 4000;
  const scores = [];
  for (let i = 0; i < N; i++) {
    let score = 0;
    for (const [subj, d] of composition) {
      const st = S.stats[subj];
      const p = (st && st.total >= 5) ? st.correct / st.total : 0.5;
      let correct = 0;
      for (let k = 0; k < d.total; k++) { if (Math.random() < p) correct++; }
      score += correct * SCORE.correct + (d.total - correct) * SCORE.wrong;
    }
    scores.push(score);
  }
  scores.sort((a,b) => a-b);
  const maxScore = composition.reduce((a,[,d]) => a + d.total, 0) * SCORE.correct;
  const pct = q => maxScore > 0 ? scores[Math.floor(q * (N - 1))] / maxScore * 30 : 0;
  return { p10: pct(0.1), p50: pct(0.5), p90: pct(0.9), max: 30 };
}

/* Quale materia vale di più studiare OGGI: per ognuna, simula "e se la tua
   accuratezza salisse di 5 punti percentuali?" e misura di quanto si sposta
   la mediana del punteggio atteso. La materia col delta più alto non è detto
   sia quella con l'accuratezza più bassa — dipende anche da quanto pesa nella
   composizione proporzionale del database (stessa usata da computeExamProjection). */
function computeStudyPriority() {
  const composition = getExamComposition();
  if (!composition) return null;
  const N = 1500;
  const baseline = simulateMedianScore(composition, N);
  const deltas = composition.map(([subj, d]) => {
    const st = S.stats[subj];
    const pBase = (st && st.total >= 5) ? st.correct / st.total : 0.5;
    const pBumped = Math.min(1, pBase + 0.05);
    const bumped = simulateMedianScore(composition, N, subj, pBumped);
    return { subj, delta: bumped - baseline, accuracy: Math.round(pBase * 100), questions: d.total };
  });
  deltas.sort((a, b) => b.delta - a.delta);
  return deltas;
}

function generateBriefing() {
  const lines = [];
  // Analisi per materia
  let weakest = null, weakestRate = Infinity;
  let strongest = null, strongestRate = -Infinity;
  SUBJECTS.forEach(s => {
    const st = S.stats[s] || { total:0, correct:0 };
    if (st.total >= 5) {
      const r = st.correct / st.total;
      if (r < weakestRate)  { weakestRate  = r; weakest  = s; }
      if (r > strongestRate){ strongestRate = r; strongest = s; }
    }
  });
  if (weakest && strongest && weakest !== strongest) {
    lines.push({ icon:'chart-line-up', color:'var(--green)',
      text:`Forte in ${SUBJ_SHORT[strongest]} (${Math.round(strongestRate*100)}\u202F%) — potenzia ${SUBJ_SHORT[weakest]} (${Math.round(weakestRate*100)}\u202F%)` });
  } else if (!weakest) {
    lines.push({ icon:'info', color:'var(--accent)',
      text:'Rispondi ad almeno 5 domande per sbloccare l\'analisi' });
  }
  const chap = weakestChapters()[0];
  if (chap) {
    lines.push({ icon:'chart-line-up', color:'var(--accent)',
      text:`Capitolo più debole: ${chapterName(chap.c)} (${chap.pct}\u202F% giuste)` });
  }
  // Ripetizione spaziata
  const due = getSpacedDueCount();
  lines.push(due > 0
    ? { icon:'brain', color:'var(--amber)', text:`${due === 1 ? '1 domanda da ripassare oggi: falla' : `${due} domande da ripassare oggi: falle`} prima di un nuovo quiz` }
    : { icon:'check-circle', color:'var(--green)', text:'Ripetizione spaziata in pari — nessuna domanda in scadenza' }
  );
  // Costanza settimanale
  const now = Date.now();
  const week = 7 * 24 * 3600 * 1000;
  const rec  = S.sessions.filter(s => now - s.ts < week).length;
  if (!rec)       lines.push({ icon:'clock', color:'var(--red)', text:'Nessuna sessione questa settimana — mantieni la costanza' });
  else if (rec>=5) lines.push({ icon:'fire', color:'var(--amber)', text:`${rec} sessioni questa settimana — ritmo eccellente, vai avanti così` });
  else             lines.push({ icon:'lightning', color:'var(--accent)', text:`${rec === 1 ? '1 sessione' : `${rec} sessioni`} questa settimana — prova ad aggiungerne qualcuna` });
  // Proiezione punteggio esame (Monte Carlo su accuratezza reale per materia)
  const proj = computeExamProjection();
  if (proj) {
    lines.push({ icon:'exam', color:'var(--accent-2)',
      text:`Proiezione esame: tra ${Math.round(proj.p10)} e ${Math.round(proj.p90)}/30 (mediana ${proj.p50.toFixed(1)}/30)` });
  }
  // Su quale materia un'ora di studio oggi sposta di più il punteggio atteso
  const priority = computeStudyPriority();
  if (priority && priority.length > 1 && priority[0].delta > 0.15) {
    const top = priority[0];
    lines.push({ icon:'chart-line-up', color:'var(--green)',
      text:`Oggi conviene puntare su ${top.subj} (${top.accuracy}%) — è dove un miglioramento sposta di più il punteggio atteso` });
  }
  // Rendimento sotto pressione: simulazione a tempo vs pratica libera
  const pressure = computePressurePerformance();
  if (pressure && pressure.gap >= 6) {
    lines.push({ icon:'exam', color:'var(--amber)',
      text:`In Simulazione d'Esame il tuo rendimento scende: ${pressure.officialAcc.toFixed(0)}\u202F% contro ${pressure.practiceAcc.toFixed(0)}\u202F% in pratica libera — non è quanto sai, è come reagisci al tempo` });
  } else if (pressure && pressure.gap <= -6) {
    lines.push({ icon:'chart-line-up', color:'var(--green)',
      text:`Rendi meglio sotto pressione: ${pressure.officialAcc.toFixed(0)}\u202F% in Simulazione d'Esame contro ${pressure.practiceAcc.toFixed(0)}\u202F% in pratica libera` });
  }
  return lines;
}

/* Confronta l'accuratezza tra Simulazioni d'Esame (a tempo) e pratica libera:
   dati già raccolti per ogni sessione (correct/total, flag official), mai
   incrociati finora — le statistiche generali li mediano insieme, nascondendo
   un eventuale calo di rendimento specifico sotto il vincolo del tempo. */
function computePressurePerformance() {
  const official = S.sessions.filter(s => s.official && s.total > 0);
  const practice = S.sessions.filter(s => !s.official && s.total > 0);
  if (official.length < 3 || practice.length < 3) return null;
  const acc = arr => arr.reduce((a,s) => a + s.correct, 0) / arr.reduce((a,s) => a + s.total, 0) * 100;
  const officialAcc = acc(official), practiceAcc = acc(practice);
  return { officialAcc, practiceAcc, gap: practiceAcc - officialAcc };
}

function renderProntezzaCard() {
  const host = el('dashProntezzaCard');
  if (!host) return;
  const score    = calcProntezza();
  const briefing = generateBriefing();
  // Ricordo previsto alla data d'esame (definita in 11-colonne-calendario.js)
  const recallLine = typeof examRecallBriefingLine === 'function' ? examRecallBriefingLine() : null;
  if (recallLine) briefing.unshift(recallLine);
  const RING_C   = 2 * Math.PI * 42;
  const offset   = RING_C * (1 - score / 100);
  const sCol     = score >= 70 ? 'var(--green)' : score >= 40 ? 'var(--amber)' : 'var(--red)';
  host.innerHTML = `
    <div class="card-head">
      <div class="card-head-icon" aria-hidden="true">${_si('pulse', 16)}</div>
      <h3>Analisi Giornaliera</h3>
    </div>
    <div class="pront-body">
      <div class="pront-ring-wrap">
        <svg class="dash-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle class="dash-ring-track" cx="50" cy="50" r="42"/>
          <circle class="dash-ring-fill" cx="50" cy="50" r="42"
            stroke="${sCol}"
            stroke-dasharray="${RING_C.toFixed(1)}"
            stroke-dashoffset="${RING_C.toFixed(1)}"
            id="prontRingFill"/>
        </svg>
        <div class="pront-ring-inner">
          <span class="pront-num" style="color:${sCol}" id="prontScoreNum">${score}</span>
          <span class="pront-label">/100</span>
        </div>
      </div>
      <div class="briefing-lines">
        ${briefing.map(l => `
          <div class="briefing-line">
            <div class="briefing-icon" style="color:${l.color}">${_si(l.icon, 13)}</div>
            <span class="briefing-text">${esc(l.text)}</span>
          </div>`).join('')}
      </div>
    </div>`;
  setTimeout(() => {
    const ring = el('prontRingFill');
    if (ring) ring.style.strokeDashoffset = offset.toFixed(1);
  }, 350);
}
function renderOverviewCards() {
  const host = el('dashOverviewRow');
  host.innerHTML = '';
  if (!S.db.length) { host.innerHTML = emptyState('folder-open', 'Carica il JSON di una materia per vederla qui'); return; }
  const loaded = SUBJECTS.filter(isCurriculumSubject);
  if (!loaded.length) {
    host.innerHTML = emptyState('subj-grid', "Nessuna materia del piano di studi nel database caricato. Le card compaiono quando carichi il JSON di una materia.");
    return;
  }
  // Un solo passaggio sul DB: domande totali e già viste per materia
  const cnt = {}, seen = {};
  S.db.forEach(q => {
    cnt[q.materia] = (cnt[q.materia] || 0) + 1;
    if (S.seen.has(String(q.id_domanda))) seen[q.materia] = (seen[q.materia] || 0) + 1;
  });
  // Build all cards as a single HTML string — one DOM write, no per-card reflow
  const card = s => {
    const st   = S.stats[s] || {total:0, correct:0};
    const n    = cnt[s] || 0;
    const pct  = st.total > 0 ? Math.round(st.correct / st.total * 100) : 0;
    const done = n > 0 ? Math.round((seen[s] || 0) / n * 100) : 0;
    const share = Math.round(n / S.db.length * 100);
    const col  = SUBJ_COLOR[s];
    const icon = SUBJ_ICON[s] || 'subj-book';
    const tone = !st.total ? 'idle' : pct >= 70 ? 'good' : pct >= 50 ? 'mid' : 'low';
    return `<div class="ov-card" data-subj="${esc(s)}" role="button" tabindex="0"
              style="--ov-col:${col};--ov-mix-pct:${Math.round(6 + pct * 0.1)}%">
      <div class="ov-card-header">
        <div class="ov-card-icon">${_si(icon, 20)}</div>
        <div class="ov-card-titles">
          <div class="ov-card-subj" title="${esc(s)}">${esc(SUBJ_SHORT[s] || s)}</div>
          <div class="ov-card-full">${esc(s)}</div>
          <div class="ov-card-share">${share}\u202F% del database</div>
        </div>
      </div>
      <div class="ov-card-main">
        <div class="ov-card-pct" data-target="${pct}" data-suffix="\u202F%">0\u202F%</div>
        <div class="ov-card-correct">${st.total ? `${st.correct}/${st.total} corrette` : 'Non ancora affrontata'}</div>
      </div>
      <div class="ov-bar" title="Completamento ${done}\u202F%"><div class="ov-bar-fill" style="width:${done}%"></div></div>
      <div class="ov-badges">
        <span class="ov-badge">${_si('stack', 11)}${n} dom.</span>
        <span class="ov-badge">${_si('eye', 11)}${done}\u202F%</span>
        <span class="ov-badge ov-badge-${tone}">${_si('check-circle', 11)}${st.total ? pct + '\u202F%' : '—'}</span>
      </div>
    </div>`;
  };
  // Conteggio unico su tutto il piano di studi (tutti gli anni), non per anno
  const planTotal = CURRICULUM.reduce((n, y) => n + y.subjects.length, 0);
  const summary = `<div class="ov-summary">
      <span class="ov-summary-txt"><strong>${loaded.length}</strong> di ${planTotal} materie caricate</span>
      <span class="ov-summary-bar" role="img" aria-label="${loaded.length} materie caricate su ${planTotal}"><span style="width:${Math.round(loaded.length / planTotal * 100)}%"></span></span>
    </div>`;
  const html = summary + CURRICULUM.map(({ year, subjects }) => {
    const inYear = subjects.map(([name]) => name).filter(n => loaded.includes(n));
    if (!inYear.length) return '';
    return `<section class="year-group" aria-label="${year}° anno">
      <header class="year-head">
        <span class="year-num">${year}°</span>
        <span class="year-label">Anno</span>
      </header>
      <div class="year-grid">${inYear.map(card).join('')}</div>
    </section>`;
  }).join('');
  host.innerHTML = html;
  // Wire click handlers + animate counters after single DOM injection
  host.querySelectorAll('.ov-card').forEach(card => {
    const s = card.dataset.subj;
    const open = () => { applyQuickSubjectToSetup(s); navigateTo('setup'); };
    card.addEventListener('click', open);
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    const pctEl = card.querySelector('.ov-card-pct');
    if (pctEl) {
      const target = parseInt(pctEl.dataset.target, 10);
      setTimeout(() => animateCounter(pctEl, target), 60);
    }
  });
}
function renderSessions() {
  const host=el('sessionsList');
  if (!S.sessions.length){ host.innerHTML=emptyState('calendar-blank', 'Nessuna sessione ancora'); return; }
  host.innerHTML=[...S.sessions].reverse().slice(0,12).map(sess=>{
    const pct=sess.total>0?Math.round(sess.correct/sess.total*100):0;
    const cls=pct>=70?'s-good':pct>=50?'s-ok':'s-bad';
    const subjs=(sess.subjects||[]).map(s=>SUBJ_SHORT[s]||s).join(', ');
    const timeStr = sess.elapsed ? fmtTime(sess.elapsed) : '--:--';
    // Colore del tempo: verde fino a 25 min, poi verso ambra e rosso oltre 100 min
    const mins = sess.elapsed ? sess.elapsed / 60 : 0;
    const tCol = !mins ? 'var(--txt-2)'
      : mins <= 25 ? 'var(--green)'
      : mins <= 50 ? 'color-mix(in srgb, var(--green) 50%, var(--amber))'
      : mins <= 75 ? 'var(--amber)'
      : mins <= 100 ? 'color-mix(in srgb, var(--amber) 50%, var(--red))'
      : 'var(--red)';
    const score = sess.official ? fmtSessVoto(sess) : Number(sess.score).toFixed(1) + ' pt';
    return `<div class="session-row">
      <span class="sess-score ${cls}">${score}</span>
      <span class="sess-body">
        <span class="sess-top"><span class="sess-subj">${esc(subjs || 'Quiz')}</span><span class="sess-date">${fmtDate(sess.ts)}</span></span>
        <span class="sess-meta">${_si('check-circle', 12)}${sess.correct}/${sess.total}<span class="sess-time" style="--tc:${tCol}">${_si('clock', 12)}${timeStr}</span></span>
      </span>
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
  const days = new Set(S.sessions.map(s => new Date(s.ts).toDateString()));
  const d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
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
  const doneToday = answeredBetween(today, dayAt(today, 1));
  const todayLeft = Math.max(0, target - doneToday);

  // Settimana corrente (lunedì → domenica)
  const monday = dayAt(today, -((now.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const from = dayAt(monday, i), n = answeredBetween(from, dayAt(monday, i + 1));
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
    ? `<p class="g-text">Imposta la data dell'esame per calcolare il ritmo giusto di domande al giorno.</p>
       <button type="button" class="btn btn-primary g-cta" data-goal-action="exam-date">${_si('calendar-blank', 16)} Imposta data dell'esame</button>`
    : `<div class="g-big"><span class="g-big-num">${left > 0 ? left : left === 0 ? 'Oggi' : '—'}</span><span class="g-big-lbl">${left > 0 ? (left === 1 ? 'giorno all\'esame' : 'giorni all\'esame') : left === 0 ? 'esame oggi' : 'esame passato'}</span></div>
       <div class="g-bar"><span style="width:${seenPct}%"></span></div>
       <p class="g-text">${seenPct}\u202F% del database già visto${perDay ? ` · servono <strong>${perDay}</strong> domande nuove al giorno` : ''}.</p>`;

  top.innerHTML = `
    <article class="card g-card">
      <header class="g-head"><span class="g-head-icon">${_si('target', 15)}</span><h3>Oggi</h3><span class="g-tag">${todayLeft ? `ne mancano ${todayLeft}` : 'completato'}</span></header>
      <div class="g-ring-row">
        <div class="g-ring-wrap">${_ringSVG(doneToday / target)}<span class="g-ring-num">${Math.min(100, Math.round(doneToday / target * 100))}\u202F%</span></div>
        <div><span class="g-big-num g-sm">${doneToday}<small>/${target}</small></span><span class="g-big-lbl">domande oggi</span>
        <p class="g-text">${perDay ? 'Obiettivo calcolato sulla data d\'esame.' : 'Obiettivo standard: 30 domande al giorno.'}</p></div>
      </div>
      ${todayLeft ? `<button type="button" class="btn btn-soft g-cta" data-goal-action="quiz">${_si('play-circle', 16)}<span>Fai un quiz</span>${_si('chevron-right', 14)}</button>` : ''}
    </article>
    <article class="card g-card">
      <header class="g-head"><span class="g-head-icon">${_si('calendar-check', 15)}</span><h3>Questa settimana</h3><span class="g-tag">${activeDays}/${WEEK_DAYS_TARGET} giorni</span></header>
      <div class="g-week" role="list">${week.map((d, i) => `
        <span class="g-day${d.n ? ' is-on' : ''}${d.isToday ? ' is-today' : ''}${d.future ? ' is-future' : ''}" role="listitem" title="${new Date(d.from).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' })}: ${d.n} domande">
          <span class="g-day-dot">${d.n ? _si('check', 12) : ''}</span><span class="g-day-lbl">${DOW[i]}</span></span>`).join('')}
      </div>
      <div class="g-bar"><span style="width:${Math.min(100, weekDone / weekTarget * 100).toFixed(1)}%"></span></div>
      <p class="g-text"><strong>${weekDone}</strong> di ${weekTarget} domande (${WEEK_DAYS_TARGET} giorni × ${target}).</p>
    </article>
    <article class="card g-card">
      <header class="g-head"><span class="g-head-icon">${_si('calendar-blank', 15)}</span><h3>Esame</h3>${left !== null ? `<button type="button" class="btn btn-ghost btn-xs g-head-act" data-goal-action="exam-date" aria-label="Cambia la data dell'esame">${_si('edit', 12)} Cambia</button>` : ''}</header>
      ${examBody}
    </article>`;

  // Percorso complessivo
  const totQ = SUBJECTS.reduce((x, s) => x + (S.stats[s]?.total || 0), 0);
  const totC = SUBJECTS.reduce((x, s) => x + (S.stats[s]?.correct || 0), 0);
  const metric = (val, lbl) => `<div class="g-metric"><span class="g-metric-val">${val}</span><span class="g-metric-lbl">${lbl}</span></div>`;
  el('goalsPath').innerHTML = `
    <div class="card-head"><div class="card-head-icon" aria-hidden="true">${_si('chart-line-up', 16)}</div><h3>Il tuo percorso</h3></div>
    <div class="g-metrics">
      ${metric(totQ.toLocaleString('it-IT'), 'domande risposte')}
      ${metric(totQ ? Math.round(totC / totQ * 100) + '\u202F%' : '—', 'precisione complessiva')}
      ${metric(total ? seenPct + '\u202F%' : '—', 'database visto')}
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
      <div class="g-near-item" style="--c:${x.b.color}">
        <span class="g-badge-emoji">${x.b.emoji}</span>
        <span class="g-near-txt"><strong>${esc(x.b.name)}</strong><span>${esc(x.b.desc)}</span></span>
        <span class="g-near-val">${x.p[0]}/${x.p[1]}</span>
      </div>`).join('')}</div>` : ''}`;
  const visible = items.filter(x => _goalsFilter === 'all' || (_goalsFilter === 'earned' ? x.earned : !x.earned));
  el('goalsBadges').innerHTML = BADGE_GROUP_ORDER.map(g => {
    const list = visible.filter(x => x.b.group === g);
    if (!list.length) return '';
    const all = items.filter(x => x.b.group === g);
    return `<section class="g-group" aria-label="${g}">
      <header class="g-group-head"><h4>${g}</h4><span>${all.filter(x => x.earned).length}/${all.length}</span></header>
      <div class="g-badges">${list.map(x => `
        <div class="g-badge${x.earned ? ' is-earned' : ''}" style="--c:${x.b.color}">
          <span class="g-badge-emoji">${x.b.emoji}</span>
          <div class="g-badge-body">
            <strong>${esc(x.b.name)}</strong>
            <span class="g-badge-desc">${esc(x.b.desc)}</span>
            ${x.earned ? `<span class="g-badge-state">${_si('check-circle', 12)} Sbloccato</span>`
              : x.p ? `<span class="g-badge-prog"><span class="g-bar g-bar-sm"><span style="width:${Math.max(3, x.ratio * 100).toFixed(1)}%"></span></span><span>${x.p[0]}/${x.p[1]}</span></span>`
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

