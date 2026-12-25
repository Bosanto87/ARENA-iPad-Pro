/* ARENA — 08-risultati.js — Risultati, timer, ricerca, statistiche, radar.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── RESULTS ─────────────────────────────────────────────────── */
function renderResults(sess) {
  el('resultDateSub').textContent = fmtDateFull(sess.ts);
  const answered = sess.correct + sess.wrong;
  const pct = sess.total > 0 ? Math.round(sess.correct / sess.total * 100) : 0;
  const precision = answered > 0 ? Math.round(sess.correct / answered * 100) : null;
  let grade = 'D', verdict = 'Continua a studiare';
  if (pct >= 90)      { grade = 'A'; verdict = 'Eccellente, preparazione solida'; }
  else if (pct >= 70) { grade = 'B'; verdict = 'Molto bene, sei sulla strada giusta'; }
  else if (pct >= 50) { grade = 'C'; verdict = 'Discreto: ripassa le lacune'; }
  const retry = !!S._isRetrySession;
  S._isRetrySession = false; // il banner di recupero vale una sola volta

  // Intestazione: tipo di sessione, verdetto, riepilogo in una riga
  const kind = sess.official ? "Simulazione d'esame" : retry ? 'Sessione di recupero' : 'Quiz';
  el('resEyebrow').textContent = `${kind} · ${sess.total} domande`;
  if (sess.official) {
    const v = sessVoto30(sess);
    verdict = pct >= 98 ? '30 e lode' : v >= PASS_GRADE ? 'Esame superato' : 'Esame non superato';
  }
  el('scoreVerdict').textContent = verdict;
  el('resSub').textContent = `${sess.correct} corrette, ${sess.wrong} errate, ${sess.omitted} omesse`;
  el('gradeLetter').textContent = grade;
  el('gradeLetter').className = `res-grade g${grade}`;

  // Punteggio principale: voto in trentesimi per la simulazione, punti per il quiz libero
  const unit = el('resScoreUnit');
  const target = sess.official ? sessVoto30(sess) : sess.score;
  const isLode = sess.official && voto30Label(target, sess.total ? sess.correct / sess.total : 0) === '30L';
  unit.textContent = sess.official ? (isLode ? 'e lode' : '/ 30') : 'punti';
  // Valori finali scritti subito: il conteggio animato è solo un abbellimento
  // e, se il frame non arriva (scheda in background, motion ridotto), restano corretti.
  const big = el('scoreBig');
  const fmtScore = v => sess.official ? Math.round(v) : (Number.isInteger(target) ? Math.round(v) : v.toFixed(1));
  big.textContent = fmtScore(target);
  el('resPct').textContent = `${pct}\u202F%`;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let t0 = null;
    const step = now => {
      t0 ??= now;
      const p = Math.min((now - t0) / 700, 1), e = 1 - Math.pow(1 - p, 3);
      big.textContent = fmtScore(target * e);
      el('resPct').textContent = `${Math.round(pct * e)}\u202F%`;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Anello: arco verde = corrette, arco rosso = errate, il resto (omesse) resta vuoto.
  // La transizione CSS su stroke-dasharray anima l'arco dal valore precedente.
  const C = 2 * Math.PI * 52, tot = Math.max(1, sess.total);
  const okLen = C * sess.correct / tot, koLen = C * sess.wrong / tot;
  el('resRingOk').style.strokeDasharray = `${okLen} ${C}`;
  el('resRingKo').style.strokeDasharray = `${koLen} ${C}`;
  el('resRingKo').style.strokeDashoffset = `${-okLen}`;

  // Obiettivo % impostato prima di iniziare (o contesto di recupero)
  const goal = el('resGoal');
  if (retry) {
    goal.hidden = false;
    goal.className = 'res-goal is-info';
    goal.innerHTML = `${_si('arrow-counter-clockwise', 14)}<span>Hai rifatto gli errori: <strong>${sess.correct} su ${sess.total}</strong> ora sono corrette.</span>`;
  } else if (S.sessionGoal !== null) {
    const reached = pct >= S.sessionGoal;
    goal.hidden = false;
    goal.className = `res-goal ${reached ? 'is-ok' : 'is-ko'}`;
    goal.innerHTML = `
      <div class="res-goal-head"><span>Obiettivo ${S.sessionGoal}\u202F%</span><strong>${reached ? 'Raggiunto' : `Mancano ${S.sessionGoal - pct} punti`}</strong></div>
      <div class="res-goal-bar" role="img" aria-label="${pct}\u202F% su un obiettivo del ${S.sessionGoal}\u202F%">
        <span class="res-goal-fill" style="width:${pct}%"></span><span class="res-goal-mark" style="left:${S.sessionGoal}%"></span>
      </div>`;
  } else {
    goal.hidden = true;
  }

  // Numeri della sessione (tutti calcolati dalle risposte reali)
  const times = S.quiz.answers.map(a => a.elapsedMs).filter(Boolean);
  const avgS = times.length ? Math.round(times.reduce((x, y) => x + y, 0) / times.length / 1000) : null;
  const recovered = S.quiz.answers.filter(a => a.recovery === 'done').length;
  const tile = (cls, icon, val, lbl) =>
    `<div class="res-stat ${cls}"><span class="res-stat-icon">${_si(icon, 16)}</span><span class="res-stat-val">${val}</span><span class="res-stat-lbl">${lbl}</span></div>`;
  el('scoreTiles').innerHTML = [
    // Corrette, errate e omesse sono già nel riepilogo in alto
    answered < sess.total && tile('', 'chart-bar', precision === null ? '—' : precision + '\u202F%', 'Precisione sulle risposte date'),
    recovered > 0 && tile('is-ok', 'check-circle', recovered, recovered === 1 ? 'Domanda uscita dagli errori' : 'Domande uscite dagli errori'),
    tile('',        'clock',        fmtTime(sess.elapsed), 'Tempo totale'),
    tile('',        'timer-fill',   avgS === null ? '—' : avgS + ' s', 'Tempo medio per risposta'),
  ].filter(Boolean).join('');

  renderResultAreas();

  renderReviewList('all');
  // Review chips — delegated to stable #reviewChips container
  const chipsHost = el('reviewChips');
  if (chipsHost && !chipsHost._rfBound) {
    chipsHost._rfBound = true;
    chipsHost.addEventListener('click', e => {
      const chip = e.target.closest('[data-rf]');
      if (!chip) return;
      chipsHost.querySelectorAll('.chip').forEach(x => x.classList.remove('active'));
      chip.classList.add('active');
      renderReviewList(chip.dataset.rf);
    });
  }
}
/* Dove hai sbagliato: capitoli (o materie senza capitoli), dal peggiore. Quelli senza
   errori stanno in una riga sola, perché non richiedono nulla. */
function renderResultAreas() {
  const areas = new Map();
  S.quiz.answers.forEach((a, i) => {
    const q = S.quiz.questions[i], c = chapterOf(q._id, q.materia);
    const key = c ? c.key : q.materia;
    if (!areas.has(key)) areas.set(key, { key, c, subj: q.materia, total: 0, ok: 0 });
    const r = areas.get(key); r.total++; if (a.correct) r.ok++;
  });
  const all = [...areas.values()];
  const short = r => r.c ? r.c.label : SUBJ_SHORT[r.subj] || r.subj;
  const bad = all.filter(r => r.ok < r.total).sort((x, y) => (y.total - y.ok) - (x.total - x.ok) || x.ok / x.total - y.ok / y.total);
  const order = new Map(Object.values(_chapters).flat().map((c, i) => [c.key, i]));
  const good = all.filter(r => r.ok === r.total).sort((x, y) => (order.get(x.key) ?? 99) - (order.get(y.key) ?? 99));
  el('resAreasTitle').textContent = bad.length ? 'Dove ripassare' : 'Nessun errore';
  el('resSubjects').innerHTML = bad.map(r => {
    const p = Math.round(r.ok / r.total * 100), name = r.c ? chapterName(r.c) : r.subj;
    return `<div class="res-subj" style="--c:${SUBJ_COLOR[r.subj] || 'var(--accent)'}">
      <span class="res-subj-name">${esc(name)}</span>
      <span class="res-subj-bar"><span style="width:${p}%"></span></span>
      <span class="res-subj-val">${r.ok}/${r.total}</span>
      ${r.c ? `<button type="button" class="btn btn-ghost btn-sm" data-chapter="${esc(r.key)}" aria-label="Ripassa ${esc(name)}">Ripassa</button>` : `<span class="res-subj-pct">${p}\u202F%</span>`}
    </div>`;
  }).join('') + (good.length ? `<p class="res-areas-ok">${_si('check-circle', 16)}<span>Senza errori: ${good.map(r => esc(short(r))).join(', ')}</span></p>` : '');
  const host = el('resSubjects');
  if (!host._bound) {
    host._bound = true;
    host.addEventListener('click', e => { const b = e.target.closest('[data-chapter]'); if (b) startChapterQuiz(b.dataset.chapter); });
  }
}
function renderReviewList(filter) {
  const list = el('reviewList');
  // Prima gli errori, poi le omesse: sono le domande da rileggere
  const rank = a => a.correct ? 2 : a.chosen ? 0 : 1;
  let items = S.quiz.answers.map((a,i) => ({a, q:S.quiz.questions[i]})).sort((x, y) => rank(x.a) - rank(y.a));
  if (filter==='wrong')   items = items.filter(x => x.a.chosen&&!x.a.correct&&!x.a.omitted);
  if (filter==='correct') items = items.filter(x => x.a.correct);
  if (filter==='omitted') items = items.filter(x => x.a.omitted);
  if (!items.length) { list.innerHTML=emptyState('list-dashes', 'Nessuna domanda in questa categoria'); return; }
  list.innerHTML = items.map(({a, q}) => {
    const cls = a.correct ? 'ri-correct' : a.omitted ? 'ri-omitted' : 'ri-wrong';
    const txt = q.testo_domanda || q.domanda || '';
    return `<div class="review-item ${cls}">
      <div class="review-item-head">
        <span class="review-status-dot"></span>
        <span class="review-q-text">${esc(txt)}</span>
        <span class="review-expand">▼</span>
      </div>
      <div class="review-body">
        <p class="review-correct-ans"><span class="no-print">✅ </span>Risposta: ${esc(q._opts ? resolveCorrectFormatted(q) : stripLetter(q.risposta_esatta||'—'))}</p>
        ${a.chosen&&!a.correct?`<p class="review-your-ans"><span class="no-print">❌ </span>Tua risposta: ${esc(a.chosen||'—')}</p>`:''}
        ${a.omitted?`<p class="review-your-ans"><span class="no-print">⊘ </span>Omessa</p>`:''}
        <p class="review-exp">${esc(q.spiegazione_esatta||q.spiegazione||'')}</p>
        ${q.spiegazione_integrativa ? `<p class="review-extra">${esc(q.spiegazione_integrativa)}</p>` : ''}
      </div>
    </div>`;
  }).join('');

  // Event delegation — nessun onclick inline
  list.onclick = e => {
    const head = e.target.closest('.review-item-head');
    if (head) head.nextElementSibling.classList.toggle('open');
  };
}

/* ── TIMER: 60 secondi per ogni domanda ──────────────────────── */
/* Un solo intervallo alla volta (timerStop lo cancella sempre prima di
   ripartire). Si riavvia a ogni domanda non ancora risposta, si ferma alla
   risposta, e allo scadere la domanda viene registrata come omessa. */
function timerStop() {
  if(S.timer.iv){ clearInterval(S.timer.iv); S.timer.iv=null; }
  S.timer.running=false;
  delete S.timer.target;
}
function timerStartQuestion() {
  timerStop();
  S.timer.remaining = QUESTION_TIME_S;
  S.timer.warned = false;
  el('timerCardBig')?.classList.remove('timer-warn', 'is-done');
  // Non parte da solo: è l'utente ad avviarlo con il pulsante play (timerToggle)
  el('timerCardBig')?.classList.toggle('is-done', S.answered);
  setTimerIcons(false);
  updateGauge();
}
function _timerRun() {
  timerStop();
  S.timer.running = true; setTimerIcons(true);
  S.timer.target = Date.now() + S.timer.remaining * 1000;
  S.timer.iv = setInterval(_timerTick, 250);
}
function _timerTick() {
  S.timer.remaining = Math.max(0, Math.ceil((S.timer.target - Date.now()) / 1000));
  updateGauge();
  if (S.timer.remaining <= 10 && !S.timer.warned) {
    S.timer.warned = true;
    el('timerCardBig').classList.add('timer-warn');
  }
  if (S.timer.remaining <= 0) {
    timerStop(); setTimerIcons(false);
    if (S.quiz.active && !S.answered) {
      S.quiz.answers[S.quiz.idx].timedOut = true;
      omitQuestion();
      toast('⏱ Tempo scaduto: domanda registrata come omessa', 'warning', 2600);
    }
  }
}
function timerToggle() {
  if (!S.quiz.active || S.answered || !S.timer.enabled) return;
  if (S.timer.running) {
    timerStop(); setTimerIcons(false);
    S.quiz.pauseTs = Date.now(); // inizio pausa (speed tracking)
  } else {
    if (S.quiz.pauseTs) {
      S.quiz.pauseMs = (S.quiz.pauseMs || 0) + (Date.now() - S.quiz.pauseTs);
      S.quiz.pauseTs = 0;
    }
    _timerRun();
  }
}
function setTimerIcons(playing) {
  const pauseSVG='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/></svg>';
  const playSVG='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4.6v14.8a1 1 0 0 0 1.5.86l12.4-7.4a1 1 0 0 0 0-1.72L7.5 3.74A1 1 0 0 0 6 4.6"/></svg>';
  el('btnTimerPlay2').innerHTML=playing?pauseSVG:playSVG;
}
function updateGauge() {
  const pct=S.timer.remaining/QUESTION_TIME_S;
  (EL.gaugeFill||el('gaugeFill')).style.strokeDashoffset=GAUGE_C*(1-pct);
  (EL.gaugeTimeText||el('gaugeTimeText')).textContent=fmtTime(S.timer.remaining);
}



/* ── RICERCA GLOBALE ─────────────────────────────────────────── */
let _searchTimeout = null;
function openGlobalSearch() {
  const modal = el('modalGlobalSearch');
  if (!modal) return;
  modal.classList.remove('hidden');
  setTimeout(() => el('globalSearchInput')?.focus(), 80);
  el('globalSearchInput').value = '';
  el('globalSearchResults').innerHTML = '<p class="empty-state" style="padding:2rem">Inizia a digitare per cercare...</p>';
}
function runGlobalSearch(query) {
  const host = el('globalSearchResults');
  if (!query.trim()) {
    host.innerHTML = '<p class="empty-state" style="padding:2rem">Inizia a digitare per cercare...</p>';
    return;
  }
  const q = query.toLowerCase();
  const results = S.db.filter(d =>
    (d.testo_domanda||d.domanda||'').toLowerCase().includes(q) ||
    (d.risposta_esatta||'').toLowerCase().includes(q) ||
    (d.materia||'').toLowerCase().includes(q)
  ).slice(0, 40);

  if (!results.length) {
    host.innerHTML = `<p class="empty-state" style="padding:2rem">Nessun risultato per "<strong>${esc(query)}</strong>"</p>`;
    return;
  }
  host.innerHTML = results.map(d => {
    const col = SUBJ_COLOR[d.materia] || '#888';
    const rawTxt = d.testo_domanda || d.domanda || '';
    // SICUREZZA: escape HTML del testo PRIMA di applicare il markup highlight.
    // Senza questo, testo contenente < > & potrebbe rompere il DOM o iniettare tag.
    const safeRgx = new RegExp('(' + query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + ')', 'gi');
    const hi = rawTxt.split(safeRgx).map((part, i) => i % 2 === 0 ? esc(part) : `<mark>${esc(part)}</mark>`).join('');
    const hasNote   = !!S.notes[String(d.id_domanda)];
    const hasError  = !!S.wrong[String(d.id_domanda)];
    const isFlagged = S.flagged.has(String(d.id_domanda));
    return `<div class="search-result-item">
      <div class="search-result-head">
        <span class="err-subj-pill" style="background:${hexRgba(col,.12)};border:1px solid ${hexRgba(col,.28)};color:${col}">${esc(d.materia||'')}</span>
        ${hasError  ? '<span class="search-tag tag-err">✗ Errore</span>' : ''}
        ${isFlagged ? '<span class="search-tag tag-flag">🚩</span>' : ''}
        ${hasNote   ? '<span class="search-tag tag-note">📝</span>' : ''}
      </div>
      <p class="search-result-text">${hi}</p>
      <p class="search-result-ans">✅ ${esc(stripLetter(d.risposta_esatta||''))}</p>
    </div>`;
  }).join('');
}

/* ── STATISTICS ──────────────────────────────────────────────── */
function renderStats() {
  const radarData={};
  SUBJECTS.forEach(s=>{ const st=S.stats[s]; radarData[s]=st&&st.total>0?Math.round(st.correct/st.total*100):null; });
  el('globalRadarHost').innerHTML='';
  el('globalRadarHost').appendChild(buildRadarSVG(radarData,270));

  const totalQ=SUBJECTS.reduce((a,s)=>a+(S.stats[s]?.total||0),0);
  const totalC=SUBJECTS.reduce((a,s)=>a+(S.stats[s]?.correct||0),0);
  const avgPct=totalQ>0?Math.round(totalC/totalQ*100):0;
  const memModel = fitPersonalStability();
  const memLoggedCount = S.reviewLog.filter(r => r.gap > 0).length;
  const memCard = memModel
    ? [`~${memModel.stability.toFixed(1)}gg`, 'Memoria personale', 'brain']
    : [`${memLoggedCount}/${MIN_REVIEWS_FOR_MODEL}`, 'Memoria in apprendimento', 'brain'];
  el('globalMetricsGrid').innerHTML=[
    [totalQ,            'Domande fatte',    'books'         ],
    [`${avgPct}\u202F%`,      'Media globale',    'chart-bar'     ],
    [S.sessions.length, 'Sessioni totali',  'calendar-check'],
    [S.streak.best,     'Serie record',    'fire'          ],
    memCard,
  ].map(([v,l,icon])=>`<div class="stat-metric-card"><div class="stat-metric-icon">${_si(icon, 20)}</div><div class="stat-metric-val">${v}</div><div class="stat-metric-lbl">${l}</div></div>`).join('');

  renderTrendChart();
  renderSubjectBreakdown();
  renderWeaknessClusters();
  renderCalibration();

  // Guard: attach listeners only once (prevents zombie listeners on re-open)
  const statsBtns = el('btnExportProfile');
  if (statsBtns && !statsBtns._statsBound) {
    statsBtns._statsBound = true;
    el('btnExportProfile').addEventListener('click', exportProfile);
    el('btnImportProfile').addEventListener('click', () => el('importInput').click());
    el('importInput').addEventListener('change', e => { confirmImport(e.target.files[0]); e.target.value = ''; });
    el('btnMergeProfile').addEventListener('click', () => el('mergeInput').click());
    el('mergeInput').addEventListener('change', e => { mergeFile(e.target.files[0]); e.target.value = ''; });
    el('btnResetStats').addEventListener('click', resetStats);
    el('btnResetAll').addEventListener('click', resetAll);
  }
}
function renderTrendChart() {
  const canvas=el('trendCanvas');
  const sessions=S.sessions.slice(-20);
  if(!sessions.length) return;
  const ctx=canvas.getContext('2d');
  const W=canvas.offsetWidth||600, H=150;
  canvas.width=W; canvas.height=H;
  ctx.clearRect(0,0,W,H);
  const pcts=sessions.map(s=>s.total>0?s.correct/s.total*100:0);
  const padX=30, padY=14, iW=W-padX*2, iH=H-padY*2;
  const pts=pcts.map((p,i)=>[padX+i/(pcts.length-1||1)*iW, padY+(1-p/100)*iH]);
  // Colori dalla palette attiva (il canvas non legge le variabili CSS da solo)
  const cv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const cAcc = cv('--accent'), cGrid = cv('--border-1'), cTxt = cv('--txt-3');
  const cOk = cv('--green'), cMid = cv('--amber'), cKo = cv('--red'), cRim = cv('--bg-card');

  // Grid
  [0,25,50,75,100].forEach(v=>{
    const y=padY+(1-v/100)*iH;
    ctx.beginPath(); ctx.strokeStyle=cGrid; ctx.lineWidth=1;
    ctx.moveTo(padX,y); ctx.lineTo(padX+iW,y); ctx.stroke();
    ctx.fillStyle=cTxt; ctx.font=`9px ${cv('--mono')}`;
    ctx.fillText(v+'\u202F%',0,y+4);
  });

  if(pts.length<2){
    ctx.beginPath(); ctx.arc(pts[0][0],pts[0][1],5,0,Math.PI*2);
    ctx.fillStyle=cAcc; ctx.fill(); return;
  }
  // Area
  const grad=ctx.createLinearGradient(0,padY,0,padY+iH);
  grad.addColorStop(0, cAcc + '38'); grad.addColorStop(1, cAcc + '00'); // token esadecimali #rrggbb + alfa
  ctx.beginPath(); ctx.moveTo(pts[0][0],padY+iH);
  pts.forEach(([x,y])=>ctx.lineTo(x,y));
  ctx.lineTo(pts[pts.length-1][0],padY+iH);
  ctx.closePath(); ctx.fillStyle=grad; ctx.fill();
  // Line
  ctx.beginPath(); ctx.strokeStyle=cAcc; ctx.lineWidth=2.2; ctx.lineJoin='round';
  pts.forEach(([x,y],i)=>i===0?ctx.moveTo(x,y):ctx.lineTo(x,y)); ctx.stroke();
  // Dots
  pts.forEach(([x,y],i)=>{
    ctx.beginPath(); ctx.arc(x,y,4,0,Math.PI*2);
    const p=pcts[i];
    ctx.fillStyle=p>=70?cOk:p>=50?cMid:cKo; ctx.fill();
    ctx.strokeStyle=cRim; ctx.lineWidth=1.5; ctx.stroke();
  });
}
function renderSubjectBreakdown() {
  el('subjectBreakdown').innerHTML=SUBJECTS.map(s=>{
    const st=S.stats[s]||{total:0,correct:0,wrong:0};
    const pct=st.total>0?Math.round(st.correct/st.total*100):0;
    const col=SUBJ_COLOR[s];
    const spd = S.speed[s];
    const avgSec = spd && spd.count > 0 ? Math.round(spd.totalMs / spd.count / 1000) : null;
    const spdTxt = avgSec !== null ? `${avgSec}s` : '—';
    return `<div class="sbr-row">
      <span class="sbr-name" style="color:${col}">${esc(s)}</span>
      <div class="sbr-bar-track"><div class="sbr-bar-fill" style="width:${pct}%;background:${col}"></div></div>
      <div class="sbr-stat-group">
        <span class="sbr-stat" style="color:var(--txt-3)">${spdTxt}<span class="sbr-stat-lbl">⏱</span></span>
        <span class="sbr-stat" style="color:${col}">${pct}\u202F%<span class="sbr-stat-lbl">corr.</span></span>
        <span class="sbr-stat" style="color:var(--green)">${st.correct}<span class="sbr-stat-lbl">ok</span></span>
        <span class="sbr-stat" style="color:var(--red)">${st.wrong||0}<span class="sbr-stat-lbl">err</span></span>
        <span class="sbr-stat" style="color:var(--txt-3)">${st.total}<span class="sbr-stat-lbl">tot</span></span>
      </div>
    </div>`;
  }).join('');
}

/* ── RADAR SVG ───────────────────────────────────────────────── */
function buildRadarSVG(dataMap, size=270) {
  const N=SUBJECTS.length, cx=size/2, cy=size/2, R=size*0.35;
  // Il radar ha senso solo da 3 assi in su: con 1-2 materie si mostra un messaggio
  if (N < 3) {
    const box=document.createElement('div');
    box.innerHTML=emptyState('chart-bar', N ? 'Il radar si attiva con almeno 3 materie nel database' : 'Nessuna materia caricata');
    return box;
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox',`0 0 ${size} ${size}`);
  svg.setAttribute('width',size); svg.setAttribute('height',size);
  svg.style.overflow='visible';
  const angle=i=>(i/N)*Math.PI*2-Math.PI/2;
  const pt=(r,i)=>[cx+r*Math.cos(angle(i)),cy+r*Math.sin(angle(i))];
  // Colori via classi CSS — permettono override dark mode
  const gridStroke = 'rgba(0,0,0,0.08)'; // fallback inline, la classe prevalerà
  const axisStroke = 'rgba(0,0,0,0.12)';

  [0.25,0.5,0.75,1].forEach(frac=>{
    const r=R*frac;
    const pg=document.createElementNS('http://www.w3.org/2000/svg','polygon');
    pg.setAttribute('points',SUBJECTS.map((_,i)=>pt(r,i).join(',')).join(' '));
    pg.setAttribute('fill','none');
    pg.setAttribute('stroke', gridStroke);
    pg.setAttribute('stroke-width','1');
    pg.setAttribute('class','radar-grid-line');
    svg.appendChild(pg);
    const lbl=document.createElementNS('http://www.w3.org/2000/svg','text');
    lbl.setAttribute('x',cx+3); lbl.setAttribute('y',cy-r+3);
    lbl.setAttribute('class','radar-ring-lbl'); lbl.textContent=Math.round(frac*100)+'\u202F%';
    svg.appendChild(lbl);
  });
  SUBJECTS.forEach((_,i)=>{
    const [x,y]=pt(R,i);
    const line=document.createElementNS('http://www.w3.org/2000/svg','line');
    line.setAttribute('x1',cx); line.setAttribute('y1',cy);
    line.setAttribute('x2',x); line.setAttribute('y2',y);
    line.setAttribute('stroke', axisStroke);
    line.setAttribute('stroke-width','1');
    line.setAttribute('class','radar-axis-line');
    svg.appendChild(line);
  });
  const dataPoints=SUBJECTS.map((s,i)=>pt(R*((dataMap[s]??0)/100),i));
  const hasData=SUBJECTS.some(s=>dataMap[s]!=null&&dataMap[s]>0);
  if(hasData){
    const poly=document.createElementNS('http://www.w3.org/2000/svg','polygon');
    poly.setAttribute('points',dataPoints.map(p=>p.join(',')).join(' '));
    poly.setAttribute('class','radar-data-area'); svg.appendChild(poly);
    dataPoints.forEach(([x,y],i)=>{
      if(dataMap[SUBJECTS[i]]==null) return;
      const c=document.createElementNS('http://www.w3.org/2000/svg','circle');
      c.setAttribute('cx',x); c.setAttribute('cy',y); c.setAttribute('r','4');
      c.setAttribute('class','radar-data-dot'); svg.appendChild(c);
    });
  }
  SUBJECTS.forEach((s,i)=>{
    const [bx,by]=pt(R+26,i);
    const col=SUBJ_COLOR[s];
    const lbl=document.createElementNS('http://www.w3.org/2000/svg','text');
    lbl.setAttribute('x',bx); lbl.setAttribute('y',by);
    lbl.setAttribute('text-anchor',bx<cx-4?'end':bx>cx+4?'start':'middle');
    lbl.setAttribute('dominant-baseline','middle');
    lbl.setAttribute('class','radar-subj-lbl'); lbl.setAttribute('fill',col);
    lbl.textContent=SUBJ_SHORT[s]; svg.appendChild(lbl);
    const pct=dataMap[s];
    if(pct!=null){
      const [px,py]=pt(R*(pct/100)+14,i);
      const ptxt=document.createElementNS('http://www.w3.org/2000/svg','text');
      ptxt.setAttribute('x',px); ptxt.setAttribute('y',py);
      ptxt.setAttribute('text-anchor','middle'); ptxt.setAttribute('dominant-baseline','middle');
      ptxt.setAttribute('class','radar-pct-lbl'); ptxt.textContent=pct+'\u202F%';
      svg.appendChild(ptxt);
    }
  });
  return svg;
}

