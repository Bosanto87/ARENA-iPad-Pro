/* ARENA — 14-extra.js — Backup automatici, controllo dei JSON, statistiche per
   argomento e regole d'esame per materia.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine).
   Si aggancia a funzioni esistenti (mergeDb, recordAnswer, startExamSimulation)
   avvolgendole: la loro logica originale resta intatta. */
'use strict';

const BACKUPS_KEY   = 'sim_backups';     // [{ ts, data }] — copie interne, ultime 7
const BACKUP_DIR_KEY = 'sim_backup_dir'; // FileSystemDirectoryHandle scelto dall'utente
const TOPICS_KEY    = 'sim_topics';      // { argomento: { n, ok, subj } }
const RULES_KEY     = 'sim_examrules';   // { materia: { n, timer } }
const BACKUPS_MAX   = 7;

let _topicStats = {};
let _examRules = {};

const _todayKey = () => new Date().toISOString().slice(0, 10);

/* ── PROFILO: CAMPI AGGIUNTIVI ───────────────────────────────── */
function collectExtraProfile() {
  return {
    decks: typeof _decks !== 'undefined' ? _decks : [],
    topics: _topicStats,
    examRules: _examRules,
    examDate: typeof _examDate !== 'undefined' ? _examDate : null
  };
}
function applyExtraProfile(x) {
  if (Array.isArray(x.decks) && typeof _decks !== 'undefined') { _decks = x.decks; lsSet(DECKS_KEY, _decks); renderDecks(); }
  if (x.topics && typeof x.topics === 'object') { _topicStats = x.topics; lsSet(TOPICS_KEY, _topicStats); }
  if (x.examRules && typeof x.examRules === 'object') { _examRules = x.examRules; lsSet(RULES_KEY, _examRules); renderExamRules(); }
  if (typeof x.examDate === 'string' || x.examDate === null) { _examDate = x.examDate; lsSet(EXAM_DATE_KEY, x.examDate); }
  renderRails();
}

/* ── BACKUP ──────────────────────────────────────────────────────
   Due livelli. 1) Ogni giorno una copia completa (profilo + domande) dentro
   IndexedDB, ultime 7: protegge da «Reset tutto» e da import sbagliati.
   2) Se l'utente sceglie una cartella (Chrome/Edge, File System Access API),
   la stessa copia viene scritta anche come file .json: protegge anche se il
   browser cancella i dati del sito. */
const _fullBackup = () => ({ ...buildProfileData(), db: S.db, tipo: 'arena-backup' });

async function _writeBackupToDir(data, interactive) {
  const dir = await IDB.get(BACKUP_DIR_KEY);
  if (!dir || typeof dir.queryPermission !== 'function') return false;
  let perm = await dir.queryPermission({ mode: 'readwrite' });
  // Dopo un riavvio del browser il permesso va richiesto con un clic
  if (perm === 'prompt' && interactive) perm = await dir.requestPermission({ mode: 'readwrite' });
  if (perm !== 'granted') return false;
  const fh = await dir.getFileHandle(`arena_backup_${_todayKey()}.json`, { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify(data));
  await w.close();
  return true;
}

async function runBackup({ force = false, interactive = false } = {}) {
  if (!S.db.length && !S.sessions.length) return; // niente da salvare
  const list = (await IDB.get(BACKUPS_KEY)) || [];
  const today = _todayKey();
  const last = list[list.length - 1];
  if (!force && last && new Date(last.ts).toISOString().slice(0, 10) === today) return;
  const data = _fullBackup();
  const next = list.filter(b => new Date(b.ts).toISOString().slice(0, 10) !== today);
  next.push({ ts: Date.now(), data });
  await IDB.set(BACKUPS_KEY, next.slice(-BACKUPS_MAX));
  let onDisk = false;
  try { onDisk = await _writeBackupToDir(data, interactive); }
  catch (e) { console.warn('[backup] scrittura su cartella non riuscita:', e); }
  if (interactive) {
    if (onDisk) toast('💾 Backup salvato nella cartella scelta', 'success');
    else if (await IDB.get(BACKUP_DIR_KEY)) toast('💾 Backup interno salvato; cartella non accessibile', 'warning', 5000);
    else downloadJSON(data, `arena_backup_${today}.json`);
  }
}

async function chooseBackupDir() {
  if (!('showDirectoryPicker' in window)) {
    toast('Questo browser non può scrivere in una cartella: usa Chrome o Edge, oppure «Backup ora» per scaricare il file', 'warning', 7000);
    return;
  }
  try {
    const dir = await window.showDirectoryPicker({ id: 'arena-backup', mode: 'readwrite' });
    await IDB.set(BACKUP_DIR_KEY, dir);
    await runBackup({ force: true, interactive: true });
  } catch (e) { if (e.name !== 'AbortError') toast('Cartella non disponibile', 'error'); }
}

async function openRestoreDialog() {
  const list = ((await IDB.get(BACKUPS_KEY)) || []).slice().reverse();
  let modal = el('restoreModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'restoreModal';
    modal.className = 'modal-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'restoreTitle');
    document.body.appendChild(modal);
    modal.addEventListener('click', e => {
      if (e.target === modal || e.target.closest('[data-restore-close]')) { modal.classList.add('hidden'); return; }
      const b = e.target.closest('[data-restore-ts]');
      if (!b) return;
      const ts = Number(b.dataset.restoreTs);
      showConfirm({
        heading: 'Ripristinare questa copia?',
        body: `Dati e domande torneranno a com'erano il ${new Date(ts).toLocaleString('it-IT')}.\nQuello che hai fatto dopo andrà perso.`,
        okLabel: 'Ripristina', okIcon: 'arrow-counter-clockwise', danger: true,
        onOk: async () => {
          const all = (await IDB.get(BACKUPS_KEY)) || [];
          const hit = all.find(x => x.ts === ts);
          if (!hit) return;
          try { applyProfile(hit.data); saveState(); toast('Copia ripristinata', 'success'); modal.classList.add('hidden'); }
          catch { toast('Copia non valida', 'error'); }
        }
      });
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') modal.classList.add('hidden'); });
  }
  modal.innerHTML = `
    <div class="modal-box card restore-box">
      <div class="modal-box-head">
        <h3 id="restoreTitle">${_si('arrow-counter-clockwise', 14)} Copie di sicurezza</h3>
        <button type="button" class="icon-btn" data-restore-close aria-label="Chiudi">${_si('x', 12)}</button>
      </div>
      <p class="restore-hint">ARENA salva una copia completa al giorno e tiene le ultime ${BACKUPS_MAX}.</p>
      ${list.length ? `<ul class="restore-list">${list.map(b => `
        <li><span>${new Date(b.ts).toLocaleString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
          <small>${(b.data.db || []).length} domande · ${(b.data.sessions || []).length} sessioni</small></span>
          <button type="button" class="btn btn-ghost btn-sm" data-restore-ts="${b.ts}">Ripristina</button></li>`).join('')}</ul>`
        : '<p class="restore-hint">Nessuna copia ancora: la prima si crea all\'apertura successiva.</p>'}
    </div>`;
  modal.classList.remove('hidden');
  modal.querySelector('[data-restore-close]').focus();
}

/* ── CONTROLLO DEI JSON ──────────────────────────────────────────
   Segnala problemi che rendono una domanda sbagliata o incorreggibile,
   senza bloccare il caricamento: la decisione resta all'utente. */
function validateQuestionFiles(results) {
  const issues = [];
  results.forEach(({ name, data }) => {
    if (!Array.isArray(data)) return;
    const ids = new Map();
    data.forEach((q, i) => {
      const where = `${name} · domanda ${q && q.id_domanda != null ? q.id_domanda : '#' + (i + 1)}`;
      if (!q || typeof q !== 'object') { issues.push([where, 'non è un oggetto']); return; }
      if (!String(q.testo_domanda || '').trim()) issues.push([where, 'testo mancante']);
      const opts = Array.isArray(q.opzioni) ? q.opzioni.map(o => String(o).trim()) : [];
      if (opts.length < 2) issues.push([where, 'meno di 2 opzioni']);
      if (new Set(opts.map(o => o.toLowerCase())).size !== opts.length) issues.push([where, 'opzioni duplicate']);
      const ans = String(q.risposta_esatta || '').trim();
      if (!ans) issues.push([where, 'risposta esatta mancante']);
      else if (opts.length && !opts.includes(ans)) issues.push([where, 'la risposta esatta non è tra le opzioni']);
      if (!String(q.materia || '').trim()) issues.push([where, 'materia mancante']);
      if (q.id_domanda != null) {
        const k = String(q.id_domanda);
        if (ids.has(k)) issues.push([where, `ID ripetuto (già usato alla posizione ${ids.get(k) + 1})`]);
        else ids.set(k, i);
      }
    });
  });
  if (issues.length) {
    console.table(issues.map(([dove, problema]) => ({ dove, problema })));
    const [w, p] = issues[0];
    toast(`🔎 ${issues.length} problem${issues.length > 1 ? 'i' : 'a'} nei JSON — es. ${esc(w)}: ${esc(p)} (elenco completo nella console, F12)`, 'warning', 9000);
  }
  return issues;
}
const _mergeDbOrig = mergeDb;
mergeDb = function (results) { validateQuestionFiles(results); return _mergeDbOrig(results); };

/* ── STATISTICHE PER ARGOMENTO ─────────────────────────────────── */
const _topicOf = q => String(q.argomento_approfondimento || q.argomento || '').trim();
const _recordAnswerOrig = recordAnswer;
recordAnswer = function (q, ans) {
  const r = _recordAnswerOrig(q, ans);
  const t = _topicOf(q);
  if (t && !ans.omitted) {
    const e = (_topicStats[t] ||= { n: 0, ok: 0, subj: q.materia || '' });
    e.n++; if (ans.correct) e.ok++;
    lsSet(TOPICS_KEY, _topicStats);
  }
  return r;
};

// Risposte per argomento, compresi gli errori registrati prima di questa funzione
function topicRows() {
  const rows = new Map(Object.entries(_topicStats).map(([t, v]) => [t, { ...v }]));
  Object.values(S.wrong).forEach(w => {
    if (!w.topic || rows.has(w.topic)) return;
    rows.set(w.topic, { n: w.count || 1, ok: 0, subj: w.subject || '' });
  });
  return rows;
}
function renderTopicStats() {
  const host = el('topicStats');
  if (!host) return;
  // Le materie con capitoli.json si leggono per capitolo; le altre per argomento
  const chapters = chapterStatsHTML();
  el('topicTitle').textContent = chapters ? 'Capitoli da rivedere' : 'Argomenti da rivedere';
  el('topicHint').textContent = chapters ? 'I più deboli in alto. «Ripassa» avvia le domande del capitolo.' : 'Dal campo «argomento» delle domande: i più deboli in alto.';
  const list = [...topicRows().entries()]
    .map(([t, v]) => ({ t, ...v, pct: Math.round(v.ok / v.n * 100) }))
    .filter(r => r.pct < 100 && !hasChapters(r.subj))
    .sort((a, b) => a.pct - b.pct || b.n - a.n)
    .slice(0, 12);
  if (!list.length && chapters) { host.innerHTML = chapters; return; }
  if (!list.length) {
    host.innerHTML = emptyState('check-circle', 'Nessun argomento debole: rispondi a qualche domanda per vederli qui');
    return;
  }
  host.innerHTML = chapters + `<ul class="topic-list">${list.map(r => `
    <li class="topic-row">
      <div class="topic-main">
        <span class="topic-name">${esc(r.t)}</span>
        <span class="topic-meta">${esc(SUBJ_SHORT[r.subj] || r.subj)} · ${r.ok}/${r.n} giuste</span>
        <div class="topic-bar" aria-hidden="true"><span style="width:${r.pct}%"></span></div>
      </div>
      <span class="topic-pct" style="color:${r.pct >= 70 ? 'var(--green)' : r.pct >= 40 ? 'var(--amber)' : 'var(--red)'}">${r.pct} %</span>
      <button type="button" class="btn btn-ghost btn-sm" data-topic="${esc(r.t)}">Ripassa</button>
    </li>`).join('')}</ul>`;
}
function startTopicQuiz(topic) {
  const qs = S.db.filter(q => _topicOf(q) === topic);
  if (!qs.length) { toast('Nessuna domanda caricata per questo argomento', 'warning'); return; }
  launchQuiz(qs, true, true, false, false);
}
const _renderStatsOrig = renderStats;
renderStats = function (...a) { const r = _renderStatsOrig(...a); renderTopicStats(); return r; };

/* ── REGOLE D'ESAME PER MATERIA ────────────────────────────────
   Se in Avvia Quiz è selezionata una sola materia con regole salvate, la
   Simulazione d'esame usa quel numero di domande e quel timer; altrimenti
   resta la simulazione standard da 30. */
function renderExamRules() {
  const sel = el('ruleSubject'), host = el('ruleList');
  if (!sel || !host) return;
  const present = SUBJECTS.filter(s => S.db.some(q => q.materia === s));
  const keep = sel.value;
  sel.innerHTML = present.length
    ? present.map(s => `<option value="${esc(s)}">${esc(SUBJ_SHORT[s] || s)}</option>`).join('')
    : '<option value="">Carica prima delle domande</option>';
  if (present.includes(keep)) sel.value = keep;
  const r = _examRules[sel.value];
  el('ruleCount').value = r ? r.n : EXAM_SIZE;
  el('ruleTimer').checked = r ? r.timer : true;
  const entries = Object.entries(_examRules);
  host.innerHTML = entries.length
    ? entries.map(([s, v]) => `<li><strong>${esc(SUBJ_SHORT[s] || s)}</strong>: ${v.n} domande, ${v.timer ? 'con' : 'senza'} timer
        <button type="button" class="btn btn-ghost btn-sm" data-rule-del="${esc(s)}" aria-label="Elimina la regola di ${esc(SUBJ_SHORT[s] || s)}">Elimina</button></li>`).join('')
    : '<li class="rule-empty">Nessuna regola: vale la simulazione standard da 30 domande.</li>';
}
function saveExamRule() {
  const s = el('ruleSubject').value;
  if (!s) return;
  const n = Math.min(200, Math.max(5, parseInt(el('ruleCount').value, 10) || EXAM_SIZE));
  _examRules[s] = { n, timer: el('ruleTimer').checked };
  lsSet(RULES_KEY, _examRules); renderExamRules();
  toast(`Regola salvata per ${esc(SUBJ_SHORT[s] || s)}`, 'success');
}
const _startExamOrig = startExamSimulation;
startExamSimulation = function () {
  const subj = getSelectedSubjects();
  const rule = subj.length === 1 ? _examRules[subj[0]] : null;
  if (!rule) return _startExamOrig();
  const pool = S.db.filter(q => q.materia === subj[0]);
  if (!pool.length) { toast('Nessuna domanda per questa materia', 'error'); return; }
  const sample = weightedSample(pool, Math.min(rule.n, pool.length));
  if (sample.length < rule.n) toast(`⚠️ Solo ${sample.length} domande disponibili su ${rule.n}`, 'warning', 5000);
  launchQuiz(sample, true, true, rule.timer, true);
};

/* ── COLONNE SOTTO I 1600 PX ────────────────────────────────────
   Sopra i 1600 px le colonne stanno nella griglia di #contentHost; sotto,
   vengono spostate dentro la Dashboard prima dei crediti. Gli ID non cambiano,
   quindi renderRails() continua a funzionare ovunque si trovino. */
const _railsMQ = matchMedia('(max-width: 1599.98px)');
/* Esame e obiettivo del giorno sono la prima cosa da vedere: sotto i 1600 px
   salgono in cima alla Dashboard, il resto delle colonne resta in fondo. */
function _placeTodayCards(onTop) {
  const top = el('homeToday'), left = document.querySelector('.rail-left');
  const cards = [el('railExam'), el('railGoal')];
  if (!top || !left || cards.some(c => !c)) return;
  if (onTop) top.append(...cards); else left.prepend(...cards);
}
function placeRailsForWidth() {
  const host = el('contentHost'), dash = el('panel-dashboard');
  const rails = [...document.querySelectorAll('.side-rail')];
  if (!host || !dash || !rails.length) return;
  _placeTodayCards(_railsMQ.matches);
  if (_railsMQ.matches) {
    const credits = dash.querySelector('.app-credits');
    rails.forEach(r => dash.insertBefore(r, credits || null));
  } else {
    rails.reverse().forEach(r => host.insertBefore(r, host.firstChild));
  }
}

/* ── AVVIO ─────────────────────────────────────────────────────── */
/* Fino alla versione 5 le domande estratte diventavano «viste» all'avvio del quiz,
   anche se mai lette. Dove il conteggio per argomento copre tutte le risposte della
   materia si può sapere quali lo erano davvero: si correggono solo quelle materie,
   una volta sola, e l'elenco precedente resta salvato. */
async function repairSeenOnce() {
  const FLAG = 'sim_seen_riparato';
  if (await IDB.get(FLAG)) return;
  const before = [...S.seen];
  SUBJECTS.forEach(s => {
    const qs = S.db.filter(q => q.materia === s && S.seen.has(String(q.id_domanda)));
    const counted = Object.values(_topicStats).reduce((a, t) => a + (t.subj === s ? t.n : 0), 0)
      + qs.filter(q => S.omitted.has(String(q.id_domanda))).length;
    if (!qs.length || counted < (S.stats[s]?.total || 0)) return;
    qs.forEach(q => {
      const id = String(q.id_domanda);
      if (_topicStats[_topicOf(q)]?.n || S.wrong[id] || S.omitted.has(id) || S.spaced[id]) return;
      S.seen.delete(id); delete S.seenAt[id];
    });
  });
  if (S.seen.size !== before.length) {
    await IDB.set('sim_seen_prima', before);
    lsSet(LS.seen, [...S.seen]); lsSet(LS.seenAt, S.seenAt);
    refreshDashboard(); refreshSetupCounts();
  }
  lsSet(FLAG, true);
}

async function initExtra() {
  _topicStats = (await IDB.get(TOPICS_KEY)) || {};
  repairSeenOnce();
  _examRules = (await IDB.get(RULES_KEY)) || {};
  el('btnBackupNow')?.addEventListener('click', () => runBackup({ force: true, interactive: true }));
  el('btnBackupDir')?.addEventListener('click', chooseBackupDir);
  el('btnRestore')?.addEventListener('click', openRestoreDialog);
  el('topicStats')?.addEventListener('click', e => {
    const c = e.target.closest('[data-chapter]'); if (c) { startChapterQuiz(c.dataset.chapter); return; }
    const b = e.target.closest('[data-topic]'); if (b) startTopicQuiz(b.dataset.topic);
  });
  el('ruleSubject')?.addEventListener('change', renderExamRules);
  el('btnRuleSave')?.addEventListener('click', saveExamRule);
  el('ruleList')?.addEventListener('click', e => {
    const b = e.target.closest('[data-rule-del]');
    if (!b) return;
    delete _examRules[b.dataset.ruleDel]; lsSet(RULES_KEY, _examRules); renderExamRules();
  });
  renderExamRules();
  placeRailsForWidth();
  _railsMQ.addEventListener('change', placeRailsForWidth);
  // Il backup del giorno parte dopo il caricamento, senza rallentare l'avvio
  setTimeout(() => runBackup().catch(e => console.warn('[backup]', e)), 4000);
}
