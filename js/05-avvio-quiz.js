/* ARENA — 05-avvio-quiz.js — Impostazione, selezione domande, avvio quiz.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── SETUP ───────────────────────────────────────────────────── */
function buildSetupSubjectChecklist() {
  const host=el('subjChecklist');
  const pillsHost=el('quickSubjPills');

  // Quick pills — rebuild keeping "Tutte"
  pillsHost.innerHTML=`<button class="qspill" data-subj="all">${_si('infinity', 13)} Tutte</button>`;
  SUBJECTS.forEach(s=>{
    const cnt=S.db.filter(q=>q.materia===s).length;
    if (!cnt) return;
    const col=SUBJ_COLOR[s];
    const btn=document.createElement('button');
    btn.className='qspill'; btn.dataset.subj=s;
    btn.dataset.col=col;
    btn.textContent=SUBJ_SHORT[s];
    btn.style.setProperty('--qspill-col', col);
    pillsHost.appendChild(btn);
  });
  pillsHost.querySelectorAll('.qspill').forEach(btn=>{
    btn.addEventListener('click',()=>applyQuickSubjectToSetup(btn.dataset.subj));
  });

  // Checklist
  host.innerHTML=SUBJECTS.map(s=>{
    const cnt=S.db.filter(q=>q.materia===s).length;
    const col=SUBJ_COLOR[s];
    return `<label class="subj-check-row${cnt?'':' subj-check-disabled'}" style="color:${col}">
      <input type="checkbox" value="${esc(s)}" ${cnt?'checked':''} ${!cnt?'disabled':''}>
      <span class="subj-check-box"><span class="subj-check-mark">✓</span></span>
      <span class="subj-check-name">${esc(s)}</span>
      <span class="subj-check-cnt" id="cnt_${esc(s.replace(/\s/g,'_'))}">${cnt}</span>
    </label>`;
  }).join('');
  // Inizializza is-checked su righe già spuntate
  host.querySelectorAll('input:checked').forEach(inp => inp.closest('.subj-check-row')?.classList.add('is-checked'));
  host.addEventListener('change', e => {
    const row = e.target.closest('.subj-check-row');
    if (row) row.classList.toggle('is-checked', e.target.checked);
    refreshSetupCounts();
  });

  // Sel all/none
  // btnSelAll/btnSelNone handled by initStaticDelegation()

  // Flashcard checklist
  const fc=el('fcSubjectChecks');
  if (fc) {
    fc.innerHTML=SUBJECTS.map(s=>{
      const cnt=S.db.filter(q=>q.materia===s).length;
      const col=SUBJ_COLOR[s];
      return `<label class="subj-check-row" style="color:${col}">
        <input type="checkbox" class="fc-subj-cb" value="${esc(s)}" ${cnt?'checked':''} ${!cnt?'disabled':''}>
        <span class="subj-check-box"><span class="subj-check-mark">✓</span></span>
        <span class="subj-check-name" style="font-size:.8rem">${esc(s)}</span>
      </label>`;
    }).join('');
    fc.addEventListener('change',()=>{ renderChapterBox('fc'); checkFcReady(); });
    renderChapterBox('fc');
    checkFcReady();
  }
}

function applyQuickSubjectToSetup(subj) {
  const checks=document.querySelectorAll('#subjChecklist input');
  if (subj==='all') checks.forEach(i=>{
    if(!i.disabled){ i.checked=true; i.closest('.subj-check-row')?.classList.add('is-checked'); }
  });
  else checks.forEach(i=>{
    i.checked=(i.value===subj);
    i.closest('.subj-check-row')?.classList.toggle('is-checked',i.checked);
  });
  syncPillsActive(subj);
  refreshSetupCounts();
}
function syncPillsActive(subj) {
  document.querySelectorAll('.qspill').forEach(p=>{
    if (subj==='all') p.classList.toggle('active',p.dataset.subj==='all');
    else p.classList.toggle('active',p.dataset.subj===subj);
  });
}
function getSelectedSubjects() {
  return [...document.querySelectorAll('#subjChecklist input:checked')].map(i=>i.value);
}
function getStatusFilter() {
  return document.querySelector('[name="qStatus"]:checked')?.value||'all';
}
/* scope ('setup' | 'fc') applica anche i capitoli scelti in quella schermata */
function buildPool(subjects, status, scope) {
  let pool=S.db.filter(q=>subjects.includes(q.materia)&&(!scope||passChapters(q,scope)));
  if (status==='never') {
    pool=pool.filter(q=>!S.seen.has(String(q.id_domanda)));
  } else if (status==='wrong') {
    pool=pool.filter(q=>S.wrong[String(q.id_domanda)]);
  } else if (status==='correct') {
    pool=pool.filter(q=>{ const id=String(q.id_domanda); return S.seen.has(id)&&!S.wrong[id]&&!S.omitted.has(id); });
  } else if (status==='flagged') {
    pool=pool.filter(q=>S.flagged.has(String(q.id_domanda)));
  } else if (status==='omitted') {
    pool=pool.filter(q=>S.omitted.has(String(q.id_domanda)));
  } else if (status==='spaced') {
    const due=new Set(getSpacedDueIds());
    pool=pool.filter(q=>due.has(String(q.id_domanda)));
  }
  return pool;
}
function refreshSetupCounts() {
  renderChapterBox('setup'); // dipende dalle materie spuntate e dal tipo di domande
  const sels   = getSelectedSubjects();
  const status = getStatusFilter();

  // Calcola tutto in un solo passaggio sul DB
  const seenSet    = S.seen;
  const wrongSet   = new Set(Object.keys(S.wrong));

  // Classificazione per ogni domanda — O(n) singolo
  const counts = { all:0, never:0, wrong:0, correct:0, flagged:0 };
  const bySel  = {}; // per materia selezionata con status
  SUBJECTS.forEach(s => { bySel[s] = 0; });

  S.db.forEach(q => {
    const id  = String(q.id_domanda);
    const mat = q.materia;
    const inChap = passChapters(q, 'setup');
    const inSel = sels.includes(mat) && inChap;

    // Status flags
    const isNever   = !seenSet.has(id);
    const isWrong   = wrongSet.has(id);
    const isOmitted = S.omitted.has(id);
    const isCorrect = seenSet.has(id) && !isWrong && !isOmitted;
    const isFlagged = S.flagged.has(id);

    // Contatori status (su tutto il DB, per i badge radio)
    if (inSel) {
      counts.all++;
      if (isNever)   counts.never++;
      if (isWrong)   counts.wrong++;
      if (isCorrect) counts.correct++;
      if (isFlagged) counts.flagged++;
      if (isOmitted) { counts.omitted = (counts.omitted||0)+1; }
    }

    // Contatore per materia con status corrente
    if (inChap && SUBJECTS.includes(mat)) {
      const passStatus = status === 'all'     ? true
                       : status === 'never'   ? isNever
                       : status === 'wrong'   ? isWrong
                       : status === 'correct' ? isCorrect
                       : status === 'flagged' ? isFlagged
                       : status === 'omitted' ? isOmitted
                       : true;
      if (passStatus) bySel[mat] = (bySel[mat] || 0) + 1;
    }
  });

  // Pool per materie selezionate + status corrente
  const poolSize = sels.reduce((a, s) => a + (bySel[s] || 0), 0);
  const qty = Math.min(parseInt(el('qtySlider').value), poolSize);
  el('availInfo').innerHTML = `Disponibili: <strong>${poolSize}</strong> · Estratte: <strong>${qty}</strong>`;
  el('btnStartQuiz').disabled = poolSize < 1;

  // Aggiorna badge contatori radio status
  ['all','never','wrong','correct','flagged','omitted'].forEach(st => {
    const b = el(`rb_${st}`);
    if (b) b.textContent = counts[st] || 0;
  });

  // Aggiorna contatori per materia
  SUBJECTS.forEach(s => {
    const cntEl = el(`cnt_${s.replace(/\s/g,'_')}`);
    if (cntEl) cntEl.textContent = bySel[s] || 0;
  });
  // Abilita bottone adattivo se ci sono dati sufficienti
  const btnAdapt = el('btnAdaptiveQuiz');
  if (btnAdapt) {
    const hasData = SUBJECTS.some(s => (S.stats[s]?.total||0) >= 3);
    btnAdapt.disabled = !hasData || poolSize < 1;
  }
}

/* ── QUESTION SELECTION ──────────────────────────────────────── */
function weightedSample(pool, n) {
  const prioritizeStale = el('optPrioritizeStale')?.checked ?? true;
  const avoidDailyRepeat = el('optAvoidDailyRepeat')?.checked ?? true;

  // Chiave di dedup per testo: normalizza, ma se il risultato è vuoto o troppo
  // corto (campo testo mancante/malformato) usa l'id come chiave. Senza questo
  // fallback, TUTTE le domande con testo mancante finirebbero nello stesso
  // "gruppo duplicato" e, una volta che una sola di esse viene vista, tutte le
  // altre resterebbero bloccate per sempre — mai più pescabili.
  const textKey = q => {
    const t = (q.testo_domanda || q.domanda || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return t.length >= 15 ? t : `__id_${q.id_domanda}`;
  };

  // Domande già uscite OGGI (in qualunque sessione): si azzera ad ogni nuovo
  // giorno solare. Vengono escluse dalla pescata finché non è strettamente
  // necessario ripescarle per raggiungere la quantità richiesta.
  const todayKey = new Date().toDateString();
  if (S.dailyShown.date !== todayKey) S.dailyShown = { date: todayKey, texts: [] };
  const shownToday = avoidDailyRepeat ? new Set(S.dailyShown.texts) : new Set();

  // 1. MAPPATURA TESTI VISTI (Risolve il problema dei doppioni con ID diversi)
  const seenTexts = new Set();
  for (const q of pool) {
    if (S.seen.has(String(q.id_domanda))) seenTexts.add(textKey(q));
  }

  // 2. DEDUPLICAZIONE ASSOLUTA DEL MAZZO (per chiave di testo/id)
  const uniquePool = [];
  const seenKeys = new Set();
  for (const q of pool) {
    const k = textKey(q);
    if (!seenKeys.has(k)) { seenKeys.add(k); uniquePool.push(q); }
  }

  // 3. SEPARAZIONE: mai viste / già viste / già uscite oggi
  const unseen = [], seen = [], todayExcluded = [];
  for (const q of uniquePool) {
    const k = textKey(q);
    if (shownToday.has(k))       todayExcluded.push(q);
    else if (!seenTexts.has(k))  unseen.push(q);
    else                         seen.push(q);
  }

  const result = [];

  // 4. ESTRAZIONE ESCLUSIVA DALLE "MAI VISTE" (esclusa la pescata di oggi)
  const shuffledUnseen = shuffle(unseen);
  while (result.length < n && shuffledUnseen.length > 0) result.push(shuffledUnseen.pop());

  // 5. FALLBACK: completamento con domande già viste (mai un filtro rigido —
  // sempre e solo un criterio di ordinamento, non fallisce mai la sessione)
  if (result.length < n) {
    const now = Date.now();
    const DAY_MS = 86400000;
    const sortedSeen = seen.map(q => {
      const id = String(q.id_domanda);
      const wc = S.wrong[id]?.count || 0;
      const lastAny = S.seenAt[id] || 0;
      const ageDays = lastAny > 0 ? (now - lastAny) / DAY_MS : 60;
      const weight = prioritizeStale
        ? ageDays * 10 + wc + Math.random()          // priorità assoluta a chi non rivedi da più tempo
        : (wc * 15) + ageDays + Math.random();       // priorità agli errori frequenti (comportamento storico)
      return { q, weight };
    }).sort((a, b) => b.weight - a.weight);
    let i = 0;
    while (result.length < n && i < sortedSeen.length) { result.push(sortedSeen[i].q); i++; }
  }

  // 6. ULTIMA RISORSA: se il pool "pulito" non basta, ripesca anche tra quelle
  // già uscite oggi (mai lasciare una sessione con meno domande del richiesto
  // solo per rispettare il vincolo "non ripetere nello stesso giorno").
  if (result.length < n && todayExcluded.length) {
    const extra = shuffle(todayExcluded);
    while (result.length < n && extra.length) result.push(extra.pop());
  }

  // Registra le domande di questa pescata come "uscite oggi"
  for (const q of result) shownToday.add(textKey(q));
  S.dailyShown.texts = [...shownToday];

  return shuffle(result);
}
function prepareQuestions(raw, doShQ, doShO) {
  const qs=doShQ?shuffle(raw):[...raw];
  return qs.map(q=>{
    // Solo le alternative reali: voci vuote o nulle (es. "E) " in domande a 4
    // opzioni) vengono scartate, così il DOM non riceve mai slot fantasma.
    const rawOpts=(q.opzioni||[]).map(o=>stripLetter(String(o ?? '')).trim()).filter(Boolean);
    // La lettera si toglie una volta sola: «a) E. coli…» deve restare «E. coli…»
    const correctText=stripLetter(q.risposta_esatta||'');
    const opts=doShO?shuffle(rawOpts):[...rawOpts];
    return {
      ...q, _id:String(q.id_domanda),
      _opts:opts.map((text,i)=>({letter:String.fromCharCode(65+i),text,isCorrect:text===correctText}))
    };
  });
}

/* ── START QUIZ ──────────────────────────────────────────────── */
function startCustomQuiz() {
  const sels=getSelectedSubjects();
  if (!sels.length){ toast('Seleziona almeno una materia','warning'); return; }
  const status=getStatusFilter();
  const qty=parseInt(el('qtySlider').value);
  const pool=buildPool(sels,status,'setup');
  if (!pool.length){ toast('Nessuna domanda disponibile','warning'); return; }
  launchQuiz(weightedSample(pool,qty),
    el('optShuffle').checked, el('optShuffleOpts').checked,
    el('optTimer').checked, false);
}
/* Prova d'esame da EXAM_SIZE domande, estratte in proporzione al peso di
   ciascuna materia nel database caricato. */
function startExamSimulation() {
  if (!S.db.length) { toast('Carica prima un database di domande','error'); return; }
  const target = Math.min(EXAM_SIZE, S.db.length);
  if (target < EXAM_SIZE) toast(`⚠️ Database ridotto: simulazione da ${target} domande`,'warning',5000);
  const quotas = allocateProportional(target, getDbComposition());
  const sample = [];
  Object.entries(quotas).forEach(([s, n]) => {
    sample.push(...weightedSample(S.db.filter(q => q.materia === s), n));
  });
  // La deduplica per testo di weightedSample può restituire meno domande: completa dal resto del DB
  if (sample.length < target) {
    const picked = new Set(sample.map(q => String(q.id_domanda)));
    sample.push(...weightedSample(S.db.filter(q => !picked.has(String(q.id_domanda))), target - sample.length));
  }
  if (!sample.length){ toast('Database insufficiente','error'); return; }
  launchQuiz(sample,true,true,true,true);
}
function retryWrongFromSession(wrongIds) {
  const pool=S.db.filter(q=>wrongIds.includes(String(q.id_domanda)));
  if (!pool.length){ toast('Nessun errore da ripetere','info'); return; }
  S.sessionGoal = null; // nessun obiettivo % su retry
  S._isRetrySession = true; // flag per banner in results
  launchQuiz(pool,true,true,true,false);
}

function startAdaptiveQuiz() {
  const selectedSubs = getSelectedSubjects();
  const activeSubs   = selectedSubs.length ? selectedSubs : SUBJECTS;
  const targetTotal  = parseInt(el('qtySlider')?.value || '20');

  // Calcola pesi inversi (materie deboli pesano di più)
  const entries = [];
  let totalWeight = 0;
  activeSubs.forEach(s => {
    const st  = S.stats[s];
    const pct = (st && st.total >= 5) ? st.correct / st.total : 0.5;
    const pool = buildPool([s], 'all', 'setup');
    if (!pool.length) return;
    const w = (1 - pct) + 0.1; // +0.1 per non azzerare mai
    entries.push({ s, w, pool });
    totalWeight += w;
  });
  if (!entries.length) { toast('Nessuna domanda disponibile','warning'); return; }

  // Ordina per peso decrescente (peggiori prima)
  entries.sort((a, b) => b.w - a.w);

  // Distribuzione proporzionale in due passate:
  // Pass 1 — assegna quote proporzionali (floor, mai 0)
  const quotas = entries.map(e => Math.max(1, Math.floor(targetTotal * e.w / totalWeight)));
  let assigned = quotas.reduce((a, b) => a + b, 0);

  // Pass 2 — distribuisci il resto (targetTotal - assigned) sulle materie
  // con più "spazio" rispetto alla loro quota proporzionale ideale,
  // partendo dalla più debole (già ordinate per peso desc)
  let leftover = targetTotal - assigned;
  for (let i = 0; leftover > 0 && i < entries.length; i++) {
    const ideal = targetTotal * entries[i].w / totalWeight;
    const extra = Math.min(leftover, Math.round(ideal - quotas[i]));
    if (extra > 0) { quotas[i] += extra; leftover -= extra; }
  }
  // Se rimane ancora (rounding) aggiungi agli indici iniziali
  for (let i = 0; leftover > 0; i = (i + 1) % entries.length) {
    quotas[i]++; leftover--;
  }

  // Campiona rispettando quota e disponibilità pool
  const sample = [];
  let remaining = targetTotal;
  entries.forEach(({ pool }, i) => {
    if (remaining <= 0) return;
    const take = Math.min(quotas[i], pool.length, remaining);
    const picked = weightedSample(pool, take);
    sample.push(...picked);
    remaining -= picked.length;
  });
  // Ricicla eventuale avanzo sulle materie con pool rimasto
  if (remaining > 0) {
    entries.forEach(({ pool }) => {
      if (remaining <= 0) return;
      const alreadyPicked = new Set(sample.map(q => String(q.id_domanda)));
      const leftPool = pool.filter(q => !alreadyPicked.has(String(q.id_domanda)));
      const extra = weightedSample(leftPool, Math.min(remaining, leftPool.length));
      sample.push(...extra);
      remaining -= extra.length;
    });
  }

  if (!sample.length) { toast('Nessuna domanda disponibile','warning'); return; }
  const breakdown = entries.map(e => `${SUBJ_SHORT[e.s]||e.s}`).join(', ');
  toast(`🧠 Adattivo — ${sample.length} domande · focus su: ${breakdown}`, 'success', 3500);
  launchQuiz(sample, true, true, el('optTimer')?.checked ?? true, false);
}

/* Sessione Ottimale: un click, zero configurazione. Unisce tre cose che
   l'app già sa ma che oggi restano informazioni da consultare separatamente:
   ripetizioni in scadenza (getSpacedDueIds), misconcezioni da disinnescare
   (getMisconceptions) e un lotto dalla materia dove studiare oggi conviene
   di più (computeStudyPriority). Dedup per id, tetto a 30 domande. */
function startOptimalSession() {
  const dueIds  = getSpacedDueIds();
  const duePool = S.db.filter(q => dueIds.includes(String(q.id_domanda)));

  const miscIds  = getMisconceptions().map(m => m.id);
  const miscPool = S.db.filter(q => miscIds.includes(String(q.id_domanda)));

  let priorityPool = [];
  const priority = computeStudyPriority();
  if (priority && priority.length) {
    const topSubj  = priority[0].subj;
    const excluded = new Set([...dueIds, ...miscIds]);
    const subjPool = S.db.filter(q => q.materia === topSubj && !excluded.has(String(q.id_domanda)));
    priorityPool   = weightedSample(subjPool, Math.min(10, subjPool.length));
  }

  // Pianificatore verso l'esame: con una data impostata entra anche la quota
  // giornaliera di domande mai viste (examPace, 11-colonne-calendario.js),
  // così entro l'esame si vede tutto il database almeno una volta.
  let newPool = [];
  const pace = typeof examPace === 'function' ? examPace() : null;
  if (pace && pace.perDay) {
    const unseen = S.db.filter(q => !S.seen.has(String(q.id_domanda)));
    newPool = weightedSample(unseen, Math.min(pace.perDay, 20, unseen.length));
  }

  const seenIds  = new Set();
  const combined = [];
  for (const q of [...duePool, ...miscPool, ...newPool, ...priorityPool]) {
    const id = String(q.id_domanda);
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    combined.push(q);
  }
  if (!combined.length) {
    toast('Nessuna priorità rilevata al momento — tutto in ordine! 🎉', 'success', 3000);
    return;
  }
  const cap = newPool.length ? 40 : 30;
  // Le domande nuove del giorno hanno la precedenza sul taglio casuale
  const capped = combined.length > cap
    ? [...newPool, ...shuffle(combined.filter(q => !newPool.includes(q)))].slice(0, cap)
    : combined;
  const parts = newPool.length ? `ripetizioni + ${newPool.length} nuove verso l'esame + priorità` : 'ripetizioni + priorità + misconcezioni';
  toast(`✨ Sessione Ottimale — ${capped.length} domande (${parts})`, 'info', 3400);
  launchQuiz(capped, true, true, false, false);
}

const SPACED_SESSION_MAX = 30;
function startSpacedReview() {
  const dueIds = getSpacedDueIds();
  const all = S.db.filter(q => dueIds.includes(String(q.id_domanda)));
  if (!all.length) {
    toast('Nessuna domanda da ripassare oggi', 'success', 3000);
    return;
  }
  // Al massimo una sessione normale per volta, a partire dalle più in ritardo
  const pool = all
    .sort((a, b) => S.spaced[String(a.id_domanda)].nextReview - S.spaced[String(b.id_domanda)].nextReview)
    .slice(0, SPACED_SESSION_MAX);
  toast(`Ripetizione spaziata: ${pool.length} domande${all.length > pool.length ? ` su ${all.length} da ripassare` : ''}`, 'info', 3000);
  launchQuiz(pool, true, true, false, false);
}
function launchQuiz(rawQ, doShQ, doShO, useTimer, official) {
  S.quiz.active=true; S.quiz.official=official;
  // Leggi obiettivo sessione dal campo HTML (se presente e non è un retry)
  if (!S._isRetrySession) {
    const goalEl = el('sessionGoalInput');
    if (goalEl && goalEl.value.trim()) {
      const raw = parseInt(goalEl.value, 10);
      S.sessionGoal = isNaN(raw) ? null : Math.min(100, Math.max(10, raw));
    } else {
      S.sessionGoal = null;
    }
  }
  S.quiz.questions=prepareQuestions(rawQ,doShQ,doShO);
  S.quiz.idx=0; S.quiz.startTs=Date.now();
  
  // Una domanda diventa «vista» solo quando si risponde o si omette (markSeen):
  // segnarle tutte all'avvio faceva sparire da «Mai viste» quelle mai lette.
  S.quiz.answers=S.quiz.questions.map(q=>({id:q._id,chosen:null,correct:false,omitted:false,flagged:S.flagged.has(q._id),subject:q.materia||''}));
  S.answered=false; S.timer.enabled=useTimer;
  S.quiz.pauseMs = 0; // accumulatore ms in pausa (per speed tracking accurato)
  S.quiz.pauseTs = 0; // timestamp inizio pausa corrente
  timerStop();
  el('timerCardBig').style.display=useTimer?'':'none';
  navigateTo('quiz');
  renderQuestion();
  toast(official?`🎓 Simulazione d'esame — ${S.quiz.questions.length} domande, in bocca al lupo!`:`🚀 Quiz avviato — ${S.quiz.questions.length} domande`,'success',3200);
}

