/* ARENA — 07-motore-quiz.js — Focus, stampa, minimappa, registrazione risposte, ripasso, badge, fine quiz.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── FOCUS MODE ──────────────────────────────────────────────── */
let _focusActive = false;
let _focusExitBtn = null;

function _ensureFocusExitBtn() {
  if (_focusExitBtn) return;
  _focusExitBtn = document.createElement('button');
  _focusExitBtn.id = 'focusModeExitBtn';
  _focusExitBtn.setAttribute('aria-label', 'Esci dalla modalità Focus');
  _focusExitBtn.innerHTML = `${_si('corners-in', 16)} Esci da Focus`;
  _focusExitBtn.addEventListener('click', () => toggleFocusMode(false));
  document.body.appendChild(_focusExitBtn);
}

function toggleFocusMode(force) {
  _focusActive = (force !== undefined) ? force : !_focusActive;
  document.body.classList.toggle('focus-mode', _focusActive);
  const btn = el('btnFocusMode');
  if (btn) btn.innerHTML = _si(_focusActive ? 'corners-in' : 'corners-out', 18);

  // Floating exit pill — always reachable on mobile (no keyboard needed)
  _ensureFocusExitBtn();
  _focusExitBtn.classList.toggle('visible', _focusActive);
}

/* ── STAMPA RISULTATI ────────────────────────────────────────── */
function printResults() {
  // Espandi tutte le review
  const bodies = document.querySelectorAll('.review-body');
  const wasOpen = [...bodies].map(b => b.classList.contains('open'));
  bodies.forEach(b => b.classList.add('open'));
  document.body.dataset.printing = 'results';
  window.print();
  const restore = () => {
    bodies.forEach((b, i) => b.classList.toggle('open', wasOpen[i]));
    delete document.body.dataset.printing;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  setTimeout(restore, 5000);
}



/* ── MAPPA DELLE DOMANDE ─────────────────────────────────────── */
/* La striscia in alto mostra l'esito di ogni domanda; toccandola si apre la mappa
   numerata (#quizMap), da cui si salta a una domanda qualsiasi. */
const _ansState = a => a.correct ? 'correct' : a.omitted ? 'omitted' : a.chosen ? 'wrong' : '';
const _mapClass = i => [_ansState(S.quiz.answers[i]), i === S.quiz.idx ? 'current' : '', S.quiz.answers[i].flagged ? 'flagged' : ''].filter(Boolean).join(' ');
function renderMinimap() {
  const n = S.quiz.questions.length;
  el('qStrip').innerHTML = S.quiz.questions.map((_, i) => `<i class="${_mapClass(i)}"></i>`).join('');
  el('qStrip').classList.toggle('is-dense', n > 60);
  // Pulsanti in un gruppo, non voci di lista: il ruolo listitem su un <button> non è valido
  el('qMinimap').innerHTML = S.quiz.questions.map((_, i) =>
    `<button type="button" class="map-dot ${_mapClass(i)}" data-q="${i}" aria-label="Domanda ${i + 1}"${i === S.quiz.idx ? ' aria-current="step"' : ''}>${i + 1}</button>`).join('');
}
function updateMapDot(idx) {
  const dot = el('qMinimap').children[idx], bar = el('qStrip').children[idx];
  if (!dot || !bar) return;
  dot.className = `map-dot ${_mapClass(idx)}`;
  bar.className = `${_mapClass(idx)}${_ansState(S.quiz.answers[idx]) ? ' just-now' : ''}`;
}
function toggleQuizMap(open = el('quizMap').hidden) {
  el('quizMap').hidden = !open;
  el('qStrip').setAttribute('aria-expanded', String(open));
}
function initQuizMap() {
  el('qStrip').addEventListener('click', () => toggleQuizMap());
  el('qMinimap').addEventListener('click', e => {
    const b = e.target.closest('[data-q]');
    if (b) { toggleQuizMap(false); goToQ(Number(b.dataset.q)); }
  });
  document.addEventListener('pointerdown', e => { if (!el('quizMap').hidden && !e.target.closest('.quiz-strip-wrap')) toggleQuizMap(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el('quizMap').hidden) { toggleQuizMap(false); el('qStrip').focus(); } });
}
const fmtPoints = n => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });
const calcLiveScore=()=>S.quiz.answers.reduce((acc,a)=>acc+(a.correct?SCORE.correct:(a.chosen&&!a.correct&&!a.omitted?SCORE.wrong:0)),0);

/* Distingue una MISCONCEZIONE (risposta rapida, data con sicurezza, sbagliata
   — un modello mentale sbagliato in cui si crede) da una LACUNA vera (risposta
   lenta, data con incertezza, sbagliata — si sapeva di non sapere). "Rapido"
   e "lento" sono relativi alla velocità media personale per quella materia
   (S.speed), non una soglia fissa uguale per tutti. Richiede che il gesto di
   fiducia sia stato usato per quella risposta; altrimenti nessuna classificazione. */
function classifyError(ans, subject) {
  if (ans.confident === undefined || !ans.elapsedMs) return null;
  const sp = S.speed[subject];
  if (!sp || sp.count < 3) return null; // troppo pochi dati per una media personale affidabile
  const avgMs = (sp.totalMs - ans.elapsedMs) / Math.max(1, sp.count - 1);
  if (!avgMs) return null;
  if (ans.confident === true  && ans.elapsedMs < avgMs * 0.7) return 'misconception';
  if (ans.confident === false && ans.elapsedMs > avgMs * 1.3) return 'gap';
  return 'unclear';
}

/* ── RECORD ANSWER ───────────────────────────────────────────── */
function recordAnswer(q, ans) {
  const id = String(q.id_domanda), s = q.materia || '';
  const st = S.stats[s]; 
  if (!st) return;
  
  markSeen(id); 
  updateSpaced(id, !!ans.correct); // senza questa chiamata i quiz non alimentavano i ripassi
  logAnswer(id, ans);
  st.total++;

  if (ans.correct) {
    st.correct++;
    
    // --- LOGICA CACCIATORE DI TESCHI ---
    if (S.wrong[id] && S.wrong[id].count >= 5 && (S.wrong[id].ok || []).some(d => d !== _dayKey(Date.now()))) {
      S.stats.recoveredChronic = (S.stats.recoveredChronic || 0) + 1;
      checkBadge('skullHunter', S.stats.recoveredChronic >= 10);
    }
    
    // Esce dagli errori solo dopo due risposte giuste in giorni diversi (19-registro.js)
    ans.recovery = confirmError(id);
    if (ans.recovery === 'done') S.stats.totalErrorsCleared = (S.stats.totalErrorsCleared || 0) + 1;
    S.omitted.delete(id);
  } 
  else if (ans.omitted) {
    S.omitted.add(id);
    lsSet(LS.omitted,[...S.omitted]);
    updateOmitCount();
  } 
  else {
    st.wrong = (st.wrong || 0) + 1;
    if (!S.wrong[id]) S.wrong[id] = { 
        count: 0, 
        text: q.testo_domanda || q.domanda || '', 
        subject: s, 
        correct: resolveCorrectText(q), 
        explanation: q.spiegazione_esatta || q.spiegazione || '', 
        trick: q.suggerimenti_trucchi || '', 
        topic: q.argomento_approfondimento || '', 
        chosen: '', 
        lastSeen: 0 
    };
    
    // --- LOGICA AMNESIA ---
    S.wrong[id].count++;
    S.wrong[id].ok = []; // un nuovo sbaglio azzera le conferme
    if (S.wrong[id].count === 5) {
      S.stats.amnesiaCount = (S.stats.amnesiaCount || 0) + 1;
      checkBadge('amnesia', S.stats.amnesiaCount >= 5);
    }
    
    S.wrong[id].lastSeen = Date.now();
    S.wrong[id].chosen = stripLetter(ans.chosen || '');
    S.wrong[id].type = classifyError(ans, s); // 'misconception' | 'gap' | 'unclear' | null
  }

  lsSet(LS.stats, S.stats); 
  lsSet(LS.wrong, S.wrong);
  updateErrorCount();

  if (el('panel-errors')?.classList.contains('active')) {
    clearTimeout(recordAnswer._debounce);
    recordAnswer._debounce = setTimeout(() => filterErrors(0), 400);
  }
}
function markSeen(id) {
  S.seen.add(String(id));
  S.seenAt[String(id)] = Date.now();
  // Rimosso il limite: il sistema ricorderà ora tutto il database.
  
  // Scrittura immediata: su iPad l'app può chiudersi subito dopo la risposta
  lsSet(LS.seen, [...S.seen]); lsSet(LS.seenAt, S.seenAt);
}

/* ── SPACED REPETITION (Ebbinghaus) ─────────────────────────── */
// Stima la "stabilità" S (giorni) della tua curva di dimenticanza personale:
// P(ricordo) ≈ exp(-gap/S), fittata per massima verosimiglianza sui gap/esiti
// reali già raccolti in S.reviewLog. Ricerca ternaria: un solo parametro,
// non serve altro. Richiede un minimo di dati per essere affidabile.
const MIN_REVIEWS_FOR_MODEL = 30;
function fitPersonalStability() {
  const log = S.reviewLog.filter(r => r.gap > 0);
  if (log.length < MIN_REVIEWS_FOR_MODEL) return null;
  const negLogLik = S_days => {
    let nll = 0;
    for (const r of log) {
      const p = Math.min(0.999, Math.max(0.001, Math.exp(-r.gap / S_days)));
      nll -= r.correct ? Math.log(p) : Math.log(1 - p);
    }
    return nll;
  };
  let lo = 0.5, hi = 90;
  for (let i = 0; i < 40; i++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    if (negLogLik(m1) < negLogLik(m2)) hi = m2; else lo = m1;
  }
  return { stability: (lo + hi) / 2, n: log.length };
}

// Algoritmo SM-2 semplificato (fallback finché non ci sono abbastanza dati
// per il modello personale sopra): interval in giorni, easeFactor default 2.5
function updateSpaced(id, correct) {
  const DAY = 86400000; // millisecondi in un giorno
  const now  = Date.now();
  if (!S.spaced[id]) S.spaced[id] = { interval:1, nextReview: now + DAY, easeFactor:2.5, reviews:0 };
  const card = S.spaced[id];
  if (correct && card.reviews > 0 && card.nextReview <= now) {
    S.stats.spacedRecovered = (S.stats.spacedRecovered || 0) + 1;
    checkBadge('memoryVault', S.stats.spacedRecovered >= 15);
  }
  // Logga la revisione (gap dall'ultima volta che l'hai vista) per il fit del modello
  if (card.reviews > 0 && card.lastSeenTs) {
    S.reviewLog.push({ gap: (now - card.lastSeenTs) / DAY, correct: !!correct });
    if (S.reviewLog.length > 3000) S.reviewLog = S.reviewLog.slice(-3000);
  }
  card.lastSeenTs = now;
  card.reviews++;
  if (correct) {
    const model = fitPersonalStability();
    if (model) {
      // Intervallo dal modello personale: tempo per scendere all'85% di richiamo stimato
      card.interval = Math.round(Math.max(1, Math.min(90, model.stability * Math.log(1 / 0.85))));
    } else if (card.reviews === 1) card.interval = 1;
    else if (card.reviews === 2)   card.interval = 3;
    else                           card.interval = Math.round(card.interval * card.easeFactor);
    card.interval = Math.min(card.interval, 90); // massimo 90 giorni
    card.easeFactor = Math.max(1.3, card.easeFactor + 0.1);
  } else {
    // Risposta sbagliata: reset
    card.interval   = 1;
    card.reviews    = 0;
    card.easeFactor = Math.max(1.3, card.easeFactor - 0.2);
  }
  card.nextReview = now + card.interval * DAY;
  contagionToClusterSiblings(id, correct, now, DAY);
  lsSet(LS.spaced, S.spaced);
}

/* Collega la ripetizione spaziata ai Gruppi di Debolezza: se rispondi a una
   domanda che in passato hai sbagliato spesso insieme ad altre (co-occorrenza
   in S.errorCooc), il risultato "contagia" leggermente anche le domande
   collegate — solo quelle che hai già in ripetizione spaziata, mai creando
   nuove schede dal nulla. Un rinforzo debole (15%), non una riscrittura della
   loro programmazione individuale. */
function contagionToClusterSiblings(id, correct, now, DAY) {
  const siblings = [];
  for (const key in S.errorCooc) {
    if (S.errorCooc[key] < 2) continue;
    const [a, b] = key.split('|');
    if (a === id && S.spaced[b]) siblings.push(b);
    else if (b === id && S.spaced[a]) siblings.push(a);
  }
  for (const sibId of siblings) {
    const sibCard = S.spaced[sibId];
    if (correct) {
      const remaining = Math.max(0, sibCard.nextReview - now);
      sibCard.nextReview = now + remaining * 1.15;
    } else {
      sibCard.nextReview = Math.min(sibCard.nextReview, now + DAY * 2);
    }
  }
}

function getSpacedDueCount() {
  const now = Date.now();
  return Object.values(S.spaced).filter(c => c.nextReview <= now).length;
}

function getSpacedDueIds() {
  const now = Date.now();
  return Object.entries(S.spaced)
    .filter(([,c]) => c.nextReview <= now)
    .map(([id]) => id);
}

/* ── STREAK & BADGES ─────────────────────────────────────────── */
function updateStreakAndBadges(correct) {
  if(correct){
    S.streak.cur++;
    if(S.streak.cur>S.streak.best) S.streak.best=S.streak.cur;
    if(S.streak.cur===5)  showStreakPopup(5);
    if(S.streak.cur===10) showStreakPopup(10);
    if(S.streak.cur===20) showStreakPopup(20);
    if(S.streak.cur===30) showStreakPopup(30);
    if(S.streak.cur===50) showStreakPopup(50);
    checkBadge('streak5',  S.streak.cur>=5);
    checkBadge('streak10', S.streak.cur>=10);
    checkBadge('streak20', S.streak.cur>=20);
    checkBadge('streak30', S.streak.cur>=30);
    checkBadge('streak50', S.streak.cur>=50);
  } else S.streak.cur=0;
  lsSet(LS.streak,S.streak);
}
function checkBadge(id,cond) {
  if(cond&&!S.badges.has(id)){
    S.badges.add(id); lsSet(LS.badges,[...S.badges]);
    const def=BADGES.find(b=>b.id===id); if(def) showBadgePopup(def);
  }
}
function checkEndBadges(sess) {
  const tot = SUBJECTS.reduce((a,s)=>a+(S.stats[s]?.total||0),0);
  const sessCount = S.sessions.length;
  const now = Date.now();

  checkBadge('first', sessCount >= 1);
  checkBadge('sessions5', sessCount >= 5);
  checkBadge('sessions20', sessCount >= 20);
  checkBadge('sessions50', sessCount >= 50);

  const last7Days = new Set();
  for (let s of S.sessions) {
    const d = Math.floor((now - s.ts) / 86400000);
    if (d >= 0 && d < 7) last7Days.add(new Date(s.ts).toDateString());
  }
  checkBadge('weekFire', last7Days.size >= 7);

  const sundayDates = {};
  S.sessions.filter(s => new Date(s.ts).getDay() === 0).forEach(s => {
     const d = new Date(s.ts).toDateString();
     sundayDates[d] = (sundayDates[d] || 0) + 1;
  });
  checkBadge('sundayNerd', Object.values(sundayDates).some(c => c >= 3));

  checkBadge('q100', tot >= 100);
  checkBadge('q500', tot >= 500);
  checkBadge('q1000', tot >= 1000);
  checkBadge('q2500', tot >= 2500);
  checkBadge('q5000', tot >= 5000);
  checkBadge('q10000', tot >= 10000);
  checkBadge('marathon100', sessFaced(sess) >= 100);
  checkBadge('seen500', S.seen.size >= 500);
  checkBadge('seen2000', S.seen.size >= 2000);
  checkBadge('halfway', S.seen.size >= (S.db.length / 2) && S.db.length > 100);
  checkBadge('completionist', S.seen.size >= S.db.length && S.db.length > 100);

  checkBadge('dayMarathon', answersByDay().get(_ymd(new Date())) >= 100);

  checkBadge('streak5',  S.streak.best >= 5);
  checkBadge('streak10', S.streak.best >= 10);
  checkBadge('streak20', S.streak.best >= 20);
  checkBadge('streak30', S.streak.best >= 30);
  checkBadge('streak50', S.streak.best >= 50);

  if (sess.wrong === 0 && sess.total >= 10 && sess.omitted === 0) checkBadge('perfect', true);
  const perfectCount = S.sessions.filter(s => s.wrong === 0 && s.total >= 10 && s.omitted === 0).length;
  checkBadge('perfect3', perfectCount >= 3);
  checkBadge('perfect10', perfectCount >= 10);
  if (sess.correct / sess.total >= 0.9 && sess.total >= 20) checkBadge('bestScore', true);
  if (sess.omitted === 0 && sess.total >= 20) checkBadge('noOmit', true);
  const noOmit3Count = S.sessions.filter(s => s.omitted === 0 && s.total >= 20).length;
  checkBadge('noOmit3', noOmit3Count >= 3);
  
  if (sess.type === 'wrong' && sess.correct === sess.total && sess.total >= 10) checkBadge('redemption', true);
  checkBadge('cleaner', Object.keys(S.wrong).length === 0 && (S.stats.totalErrorsCleared || 0) >= 20);

  if (sessCount >= 2) {
    const prevSess = S.sessions[sessCount - 2];
    const prevPct = prevSess.total > 0 ? prevSess.correct / prevSess.total : 0;
    const curPct = sess.total > 0 ? sess.correct / sess.total : 0;
    if (prevPct < 0.3 && curPct >= 0.7 && sess.total >= 10 && prevSess.total >= 10) checkBadge('resilient', true);
  }

  if (sess.wrong === 0 && sess.omitted > 0 && sess.correct > 0 && sess.total >= 20) checkBadge('sniper', true);
  checkBadge('amnesia', (S.stats.amnesiaCount || 0) >= 5);

  checkBadge('flagmaster', S.flagged.size >= 30);
  if (sess.flagsCount >= 10) checkBadge('anxious', true);
  
  S.stats.adaptiveCount = (S.stats.adaptiveCount || 0) + (S.quiz.adaptive ? 1 : 0);
  checkBadge('adaptive', S.stats.adaptiveCount >= 5);
  if (sess.type === 'spaced' && sess.total >= 10) checkBadge('spacedHero', true);
  if (sess.type === 'custom' && sess.subjects.length >= 3 && sess.total >= 15) checkBadge('chameleon', true);

  const notesCount = Object.keys(S.notes).length;
  checkBadge('scholar', notesCount >= 5);
  checkBadge('archivist', notesCount >= 20);
  checkBadge('fcMaster', (S.stats.fcFlips || 0) >= 50);

  const faced = sessFaced(sess);
  if (faced >= 20 && sess.elapsed <= 480) checkBadge('speed', true);
  if (faced >= 20 && sess.elapsed > 0 && sess.elapsed / faced < 15) checkBadge('speedster', true);
  
  const h = new Date(sess.ts).getHours();
  if (h < 8) checkBadge('earlybird', true);
  if (h >= 23) checkBadge('nightowl', true);
  if (h >= 2 && h <= 4) checkBadge('nightCreature', true);

  const multi = SUBJECTS.length >= 2;
  checkBadge('allSubjects', multi && SUBJECTS.every(s=>(S.stats[s]?.total||0)>=10));
  checkBadge('tuttologo', multi && SUBJECTS.every(s => (S.stats[s]?.total ?? 0) >= 10 && S.stats[s].correct / S.stats[s].total >= 0.9));

  // Obiettivi universitari
  if (sess.official && sess.total > 0) {
    checkBadge('lode30', sess.correct === sess.total && sess.total >= 10);
    checkBadge('passExam', sessVoto30(sess) >= PASS_GRADE);
  }
  const passed = S.sessions.filter(s => s.official && s.total > 0 && sessVoto30(s) >= PASS_GRADE).length;
  checkBadge('official3', passed >= 3);
  checkBadge('official5', passed >= 5);
  checkBadge('moduleMastery', bestModuleMastery() >= 85);
  checkBadge('studySystematic', consecutiveStudyDays() >= 5);
  checkBadge('memoryVault', (S.stats.spacedRecovered || 0) >= 15);

  // FINAL BOSS
  const matWithNotes = new Set();
  Object.keys(S.notes).forEach(id => {
    const q = S.db.find(x => String(x.id_domanda) === id);
    if (q && q.materia) matWithNotes.add(q.materia);
  });
  checkBadge('librarian', multi && SUBJECTS.every(s => matWithNotes.has(s)));
  checkBadge('allHourHero', new Set(S.sessions.map(s => new Date(s.ts).getHours())).size >= 24);
  checkBadge('ironLegion', S.streak.best >= 100);
  checkBadge('skullHunter', (S.stats.recoveredChronic || 0) >= 10);
  checkBadge('founder', Object.keys(S.wrong).length === 0 && S.sessions.filter(s => (now - s.ts) < 5 * 86400000).length >= 5 && sessCount >= 10);
}
function showBadgePopup(def) {
  el('badgePopupIcon').innerHTML = badgeMedal(def);
  el('badgePopupName').textContent  = def.name;
  const descEl = el('badgePopupDesc');
  if (descEl) descEl.textContent = def.desc || '';
  const p = el('badgePopup');
  p.classList.remove('hidden');
  const inner = p.querySelector('.badge-popup-inner');
  if (inner) { inner.style.animation='none'; requestAnimationFrame(()=>{ inner.style.animation=''; }); }
  setTimeout(() => p.classList.add('hidden'), 4800);
}
function showStreakPopup(n) {
  const numEl = el('streakNumber');
  if (numEl) numEl.textContent = n;
  const p = el('streakPopup');
  // Restart animation by re-cloning
  p.classList.remove('hidden');
  p.style.animation = 'none';
  requestAnimationFrame(() => { p.style.animation = ''; });
  setTimeout(() => p.classList.add('hidden'), 1900);
}

/* ── END QUIZ ────────────────────────────────────────────────── */
const SESSIONS_MAX = 5000;
function endQuiz() {
  S.quiz.active=false; timerStop();
  const answers=S.quiz.answers;
  // Nessuna risposta: non c'è una sessione da salvare né un risultato da mostrare
  if (!answers.some(a=>a.chosen!==null || a.omitted)) { navigateTo('dashboard'); toast('Quiz chiuso senza risposte','info'); return; }
  const correct=answers.filter(a=>a.correct).length;
  const wrong=answers.filter(a=>a.chosen&&!a.correct&&!a.omitted).length;
  // Chi termina prima lascia domande senza risposta: valgono zero come le omesse. Contarle a parte
  // faceva scattare «Perfezione» con metà quiz ancora da fare.
  const omitted=answers.length-correct-wrong;
  const blank=answers.filter(a=>a.chosen===null && !a.omitted).length; // mai raggiunte
  const total=answers.length;
  const score=correct*SCORE.correct+wrong*SCORE.wrong;
  const elapsed=Math.round((Date.now()-S.quiz.startTs)/1000);
  const subjects=[...new Set(answers.map(a=>a.subject).filter(Boolean))];
  // Breakdown per materia (serve a renderResults per il radar senza dipendere da S.quiz)
  const bySubjSess = {};
  S.quiz.answers.forEach(a => {
    if (!a.subject) return;
    if (!bySubjSess[a.subject]) bySubjSess[a.subject] = { total:0, correct:0 };
    bySubjSess[a.subject].total++;
    if (a.correct) bySubjSess[a.subject].correct++;
  });
  const voto30 = total > 0 ? Math.round(correct / total * 300) / 10 : 0;
  const sess = { ts:Date.now(), score, correct, wrong, omitted, total, elapsed, subjects, official:S.quiz.official, bySubj:bySubjSess, voto30,
    blank, type:S.quiz.kind || '', flagsCount:answers.filter(a=>a.flagged && !a.wasFlagged).length };
  S.sessions.push(sess);
  // Storico praticamente illimitato: ogni sessione pesa ~200 byte, 5000 sessioni ≈ 1 MB.
  // Il vecchio tetto (100) faceva perdere giorni al calendario e alla serie.
  if(S.sessions.length>SESSIONS_MAX) S.sessions=S.sessions.slice(-SESSIONS_MAX);
  updateErrorCooc(answers);
  checkEndBadges(sess); saveState();
  renderResults(sess); navigateTo('results');
}

/* Mappa di co-occorrenza errori: quante volte due domande vengono sbagliate
   nella stessa sessione, più spesso di quanto ci si aspetterebbe dal caso.
   Persistente e incrementale: non dipende dal tetto di sessioni salvate
   in S.sessions, cresce ad ogni quiz anche quando le sessioni vecchie vengono
   scartate. Serve a far emergere sotto-argomenti deboli mai etichettati
   manualmente (vedi computeWeaknessClusters più sotto). */
function updateErrorCooc(answers) {
  const wrongIds = answers.filter(a => a.chosen && !a.correct && !a.omitted).map(a => String(a.id));
  if (wrongIds.length < 2) return;
  wrongIds.sort();
  for (let i = 0; i < wrongIds.length; i++) {
    for (let j = i + 1; j < wrongIds.length; j++) {
      const key = `${wrongIds[i]}|${wrongIds[j]}`;
      S.errorCooc[key] = (S.errorCooc[key] || 0) + 1;
    }
  }
}

/* Cluster di debolezza: componenti connesse (union-find) del grafo di
   co-occorrenza, filtrato per un numero minimo di sbagli-insieme (evita
   coppie coincidenze isolate). Nessun tag manuale sui sotto-argomenti:
   emerge dal comportamento reale degli errori. */
function computeWeaknessClusters(minCooc = 2, minSize = 3) {
  const parent = {};
  const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
  for (const key in S.errorCooc) {
    if (S.errorCooc[key] < minCooc) continue;
    const [a, b] = key.split('|');
    if (!(a in parent)) parent[a] = a;
    if (!(b in parent)) parent[b] = b;
    union(a, b);
  }
  const groups = {};
  for (const id in parent) {
    const root = find(id);
    (groups[root] = groups[root] || []).push(id);
  }
  return Object.values(groups)
    .filter(g => g.length >= minSize)
    .map(ids => ({
      ids,
      size: ids.length,
      questions: ids.slice(0, 3).map(id => S.db.find(q => String(q.id_domanda) === id)).filter(Boolean)
    }))
    .sort((a, b) => b.size - a.size);
}

function renderWeaknessClusters() {
  const host = el('weaknessClusters');
  if (!host) return;
  const clusters = computeWeaknessClusters();
  if (!clusters.length) {
    host.innerHTML = `<p class="weakness-cluster-empty">
      Ancora nessun gruppo: serve qualche altra sessione con più di un errore.
    </p>`;
    return;
  }
  host.innerHTML = clusters.slice(0, 6).map((c, i) => {
    const preview = q => { const t = q.testo_domanda || q.domanda || ''; return esc(t.slice(0,110)) + (t.length>110?'…':''); };
    return `<div class="weakness-cluster">
      <div class="weakness-cluster-head">
        <span class="weakness-cluster-badge">Gruppo ${i + 1}</span>
        <span class="weakness-cluster-size">${c.size} domande collegate</span>
      </div>
      <ul class="weakness-cluster-sample">
        ${c.questions.map(q => `<li>${preview(q)}</li>`).join('')}
      </ul>
    </div>`;
  }).join('');
}

function renderCalibration() {
  const host = el('calibrationStats');
  if (!host) return;
  const c = computeCalibration();
  if (!c) {
    const n = S.calibrationLog.length;
    const pct = Math.min(100, Math.round((n / 10) * 100));
    host.innerHTML = `
      <p class="weakness-cluster-empty" style="margin-bottom:.5rem">
        Servono almeno dieci risposte con il livello di sicurezza dichiarato.
      </p>
      <p class="next-badge-prog"><span class="bar"><span style="width:${Math.max(4,pct)}%"></span></span>${n} di 10</p>`;
    return;
  }
  const overconfidentNote = c.overconfident > 0
    ? `<li>Sicuro ma sbagliato: <strong>${c.overconfident}</strong> volte. Sono le domande da rivedere per prime.</li>`
    : `<li>Finora nessun errore quando ti dicevi sicuro</li>`;
  host.innerHTML = `
    <div class="calibration-row">
      <div class="calibration-stat">
        <span class="calibration-stat-val" style="color:var(--green)">${c.surePct != null ? c.surePct + '\u202F%' : '—'}</span>
        <span class="calibration-stat-lbl">giuste su ${c.sureCount} con «Ero sicuro»</span>
      </div>
      <div class="calibration-stat">
        <span class="calibration-stat-val" style="color:var(--amber)">${c.unsurePct != null ? c.unsurePct + '\u202F%' : '—'}</span>
        <span class="calibration-stat-lbl">giuste su ${c.unsureCount} con «Tiravo a indovinare»</span>
      </div>
      <div class="calibration-stat">
        <span class="calibration-stat-val">${Number(c.brier).toFixed(2).replace('.', ',')}</span>
        <span class="calibration-stat-lbl">indice di calibrazione: 0 è perfetto, 0,25 vale come tirare a caso</span>
      </div>
    </div>
    <ul class="weakness-cluster-sample">${overconfidentNote}</ul>
  `;
}

