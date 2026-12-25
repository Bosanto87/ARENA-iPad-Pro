/* ARENA — 19-registro.js — Registro delle risposte, stima della preparazione e
   unione dei progressi tra dispositivi.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine).

   Ogni risposta è una riga [istante, id, esito, millisecondi], con esito 1 giusta,
   0 sbagliata, -1 omessa. I conteggi fatti prima del registro restano in una «base»
   per dispositivo. Unire due dispositivi vuol dire sommare le basi e fondere i
   registri: la stessa riga non conta mai due volte, neanche unendo più volte. */
'use strict';

const LOG_KEY    = 'sim_registro';
const DEVICE_KEY = 'sim_dispositivo'; // { id, basi: { idDispositivo: { at, stats, topics, speed, seen } } }
let _log = [];
let _device = { id: '', basi: {} };

const _newDeviceId = () => crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const _clone = o => JSON.parse(JSON.stringify(o));
const _emptyBase = () => ({ at: Date.now(), stats: {}, topics: {}, speed: {}, seen: [] });
const _currentBase = () => ({ at: Date.now(), stats: _clone(S.stats), topics: _clone(_topicStats), speed: _clone(S.speed), seen: [...S.seen] });

function _saveRegistro() { lsSet(LOG_KEY, _log); lsSet(DEVICE_KEY, _device); }
async function initRegistro() {
  _log = (await IDB.get(LOG_KEY)) || [];
  const dev = await IDB.get(DEVICE_KEY);
  if (dev?.id) _device = dev;
  else {
    if (!Object.keys(_topicStats).length) _topicStats = (await IDB.get(TOPICS_KEY)) || {};
    const id = _newDeviceId();
    _device = { id, basi: { [id]: _currentBase() } };
    _saveRegistro();
  }
  // Il registro è la fonte più sicura: rimette tra le «viste» ciò che una chiusura improvvisa avesse perso
  _log.forEach(([ts, id]) => { S.seen.add(id); S.seenAt[id] = Math.max(S.seenAt[id] || 0, ts); });
  refreshDashboard(); refreshSetupCounts();
}
function logAnswer(id, ans) {
  const last = _log.length ? _log[_log.length - 1][0] : 0;
  // Istanti sempre crescenti: due risposte dello stesso dispositivo non coincidono mai
  _log.push([Math.max(Date.now(), last + 1), String(id), ans.correct ? 1 : ans.omitted ? -1 : 0, ans.elapsedMs || 0]);
  lsSet(LOG_KEY, _log);
}
function resetRegistro() {
  _log = [];
  _device.basi = { [_device.id]: _emptyBase() };
  _saveRegistro();
}
/* Dopo «Importa» o «Ripristina» i dati sono quelli del file, il dispositivo resta questo */
function adoptRegistro(p) {
  if (!_device.id) _device.id = _newDeviceId();
  if (Array.isArray(p.registro) && p.basi && typeof p.basi === 'object') {
    _log = p.registro.filter(_validRow);
    _device.basi = { [_device.id]: _emptyBase(), ...p.basi };
  } else {
    _log = [];
    _device.basi = { [_device.id]: _currentBase() };
  }
  _saveRegistro();
}

/* ── STIMA DELLA PREPARAZIONE ────────────────────────────────── */
/* Per ogni domanda conta l'ultimo esito, con peso che si dimezza ogni 21 giorni.
   Un capitolo con pochi dati si avvicina a quanto rendi sulle domande che vedi per
   la prima volta: è la situazione più simile all'esame. */
const HALF_LIFE_DAYS = 21, PRIOR_WEIGHT = 6;
let _modelCache = { key: '', value: null };

function lastResults() {
  const out = new Map();
  S.seen.forEach(id => out.set(id, { r: 1, ts: S.seenAt[id] || 0 }));
  S.omitted.forEach(id => out.set(id, { r: 0, ts: S.seenAt[id] || 0 }));
  Object.entries(S.wrong).forEach(([id, w]) => out.set(id, { r: 0, ts: w.lastSeen || S.seenAt[id] || 0 }));
  _log.forEach(([ts, id, r]) => out.set(id, { r: r === 1 ? 1 : 0, ts }));
  return out;
}
function knowledgeModel() {
  const key = [_log.length, _log.at(-1)?.[0], S.seen.size, S.db.length, Object.keys(S.wrong).length, Object.keys(_chapters).length, new Date().toDateString()].join('|');
  if (_modelCache.key === key) return _modelCache.value;
  const now = Date.now();
  const decay = ts => ts ? 0.5 ** (Math.max(0, now - ts) / 86400000 / HALF_LIFE_DAYS) : 0.25;

  // Rendimento al primo incontro, con lo storico complessivo a fare da partenza
  let hist = { n: 0, ok: 0 };
  SUBJECTS.forEach(s => { hist.n += S.stats[s]?.total || 0; hist.ok += S.stats[s]?.correct || 0; });
  const met = new Set(Object.values(_device.basi).flatMap(b => b.seen || []));
  let num = 0, den = 0;
  _log.forEach(([ts, id, r]) => {
    if (met.has(id)) return;
    met.add(id);
    const d = decay(ts); den += d; if (r === 1) num += d;
  });
  const first = (num + 10 * (hist.n ? hist.ok / hist.n : 0.5)) / (den + 10);

  const last = lastResults(), units = new Map();
  S.db.forEach(q => {
    const id = String(q.id_domanda), chap = chapterOf(id, q.materia);
    const k = chap ? chap.key : q.materia;
    if (!units.has(k)) units.set(k, { key: k, subj: q.materia, chap, n: 0, seen: 0, ok: 0, w: 0 });
    const u = units.get(k), res = last.get(id);
    u.n++;
    if (!res) return;
    const d = decay(res.ts);
    u.seen++; u.w += d; u.ok += d * res.r;
  });
  const value = { first, seen: 0, total: S.db.length, units: [...units.values()].map(u => {
    const a = u.ok + PRIOR_WEIGHT * first, b = u.w + PRIOR_WEIGHT, p = a / b;
    return { ...u, p, sd: Math.sqrt(p * (1 - p) / (b + 1)) }; // deviazione della Beta: pochi dati, fascia larga
  }) };
  value.seen = value.units.reduce((s, u) => s + u.seen, 0);
  _modelCache = { key, value };
  return value;
}
/* Media pesata sul numero di domande; con subj, solo quella materia */
function modelRate(subj) {
  const list = knowledgeModel().units.filter(u => !subj || u.subj === subj);
  const n = list.reduce((s, u) => s + u.n, 0);
  return n ? list.reduce((s, u) => s + u.p * u.n, 0) / n : 0;
}
/* Dove c'è più da recuperare: quota della prova per margine di miglioramento */
function weakUnits(filter = () => true) {
  return knowledgeModel().units.filter(filter)
    .map(u => ({ ...u, gain: (1 - u.p) ** 2 * Math.sqrt(u.n) }))
    .sort((a, b) => b.gain - a.gain);
}

/* Estrazione in proporzione ai capitoli: nessuno resta fuori per caso e nessuno domina */
function sampleAcrossChapters(pool, n) {
  const groups = new Map();
  pool.forEach(q => {
    const k = chapterOf(q.id_domanda, q.materia)?.key || q.materia;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(q);
  });
  const target = Math.min(n, pool.length);
  if (groups.size < 2) return weightedSample(pool, target);
  const quotas = allocateProportional(target, [...groups].map(([k, g]) => [k, g.length / pool.length]));
  const out = Object.entries(quotas).flatMap(([k, c]) => weightedSample(groups.get(k), c));
  if (out.length < target) {
    const have = new Set(out.map(q => String(q.id_domanda)));
    out.push(...weightedSample(pool.filter(q => !have.has(String(q.id_domanda))), target - out.length));
  }
  return shuffle(out);
}

/* ── ERRORI DA CONFERMARE ────────────────────────────────────── */
/* Una risposta giusta può essere fortuna: ne servono due, in giorni diversi */
const CONFIRM_DAYS = 2;
const _dayKey = ts => new Date(ts).toDateString();
/* Restituisce «done» se la domanda esce dagli errori, «half» se manca una conferma */
function confirmError(id, ts = Date.now()) {
  const w = S.wrong[id];
  if (!w) return null;
  w.type = null; // la misconcezione riguarda solo l'ultimo tentativo
  const days = new Set(w.ok || []); days.add(_dayKey(ts));
  w.ok = [...days];
  if (days.size < CONFIRM_DAYS) return 'half';
  delete S.wrong[id];
  return 'done';
}

/* ── UNIONE ──────────────────────────────────────────────────── */
const _isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const _validRow = e => Array.isArray(e) && Number.isFinite(e[0]) && typeof e[1] === 'string' && [1, 0, -1].includes(e[2]);
const _rowKey = e => `${e[0]}|${e[1]}`;

function _addCounts(into, from) {
  Object.entries(from || {}).forEach(([k, v]) => {
    if (typeof v === 'number') into[k] = (into[k] || 0) + v;
    else if (_isObj(v)) _addCounts(into[k] ||= {}, v);
    else into[k] ??= v; // es. nome della materia
  });
  return into;
}
/* Storico in comune (un dispositivo era partito da una copia dell'altro): le sessioni
   identiche nei due file si tolgono una volta dalla base in arrivo */
function _withoutShared(base, mine, theirSessions) {
  const mineTs = new Set(S.sessions.filter(s => s.ts < mine.at).map(s => s.ts));
  const shared = theirSessions.filter(s => s.ts < base.at && mineTs.has(s.ts));
  if (!shared.length) return base;
  const out = _clone(base);
  shared.forEach(s => Object.entries(s.bySubj || {}).forEach(([subj, d]) => {
    const st = out.stats[subj]; if (!st) return;
    st.total = Math.max(0, st.total - d.total);
    st.correct = Math.max(0, st.correct - d.correct);
    st.wrong = Math.max(0, (st.wrong || 0) - (d.total - d.correct));
  }));
  Object.entries(out.topics || {}).forEach(([t, v]) => {
    const m = mine.topics?.[t]; if (!m) return;
    v.n = Math.max(0, v.n - m.n); v.ok = Math.min(v.n, Math.max(0, v.ok - m.ok));
  });
  out.speed = {};
  return out;
}
/* Statistiche ricostruite da zero: basi di tutti i dispositivi più il registro */
function rebuildFromRegistro() {
  const stats = blankStats(), topics = {}, speed = {};
  Object.values(_device.basi).forEach(b => { _addCounts(stats, b.stats); _addCounts(topics, b.topics); _addCounts(speed, b.speed); });
  const byId = new Map(S.db.map(q => [String(q.id_domanda), q]));
  _log.forEach(([, id, r, ms]) => {
    const q = byId.get(id); if (!q) return;
    const st = stats[q.materia] ||= { total: 0, correct: 0, wrong: 0 };
    st.total++;
    if (r === 1) st.correct++; else if (r === 0) st.wrong = (st.wrong || 0) + 1;
    const t = _topicOf(q);
    if (t && r !== -1) { const e = topics[t] ||= { n: 0, ok: 0, subj: q.materia }; e.n++; if (r === 1) e.ok++; }
    if (ms > 500 && ms < 300000) { const v = speed[q.materia] ||= { totalMs: 0, count: 0 }; v.totalMs += ms; v.count++; }
  });
  return { stats, topics, speed };
}
const _unionBy = (a, b, key) => [...new Map([...a, ...b].map(x => [key(x), x])).values()];

function mergeProgress(p) {
  if (!Array.isArray(p?.registro) || !_isObj(p.basi) || !p.dispositivo) throw new Error('versione');
  const sessions = (p.sessions || []).filter(s => Number.isFinite(s?.ts));
  const have = new Set(_log.map(_rowKey));
  const added = p.registro.filter(e => _validRow(e) && !have.has(_rowKey(e)));

  // Se l'altro ci aveva già uniti, le sue basi hanno già risolto lo storico comune
  const mine = _device.basi[_device.id];
  if (p.basi[_device.id]) _device.basi = { ..._device.basi, ...p.basi };
  else Object.entries(p.basi).forEach(([id, b]) => { _device.basi[id] ||= _withoutShared(b, mine, sessions); });
  _log = [..._log, ...added].sort((a, b) => a[0] - b[0]);

  const lastRow = new Map(), lastWrong = new Map(), okDays = new Map();
  _log.forEach(([ts, id, r]) => { lastRow.set(id, { ts, r }); if (r === 0) lastWrong.set(id, ts); });

  // Errori: vale l'ultimo sbaglio, poi si ricontano le conferme di entrambi i dispositivi
  const theirWrong = _isObj(p.wrong) ? p.wrong : {};
  const wrong = {};
  new Set([...Object.keys(S.wrong), ...Object.keys(theirWrong)]).forEach(id => {
    const a = S.wrong[id], b = theirWrong[id];
    const w = { ...((a?.lastSeen || 0) >= (b?.lastSeen || 0) ? a || b : b || a) };
    const since = Math.max(w.lastSeen || 0, lastWrong.get(id) || 0);
    w.count = Math.max(a?.count || 0, b?.count || 0, 1);
    okDays.set(id, new Set((w.lastSeen || 0) >= since ? w.ok || [] : []));
    _log.forEach(([ts, x, r]) => { if (x === id && r === 1 && ts > since) okDays.get(id).add(_dayKey(ts)); });
    w.ok = [...okDays.get(id)];
    if (w.ok.length < CONFIRM_DAYS) wrong[id] = w;
  });
  S.wrong = wrong;

  (p.seen || []).forEach(id => S.seen.add(String(id)));
  Object.entries(p.seenAt || {}).forEach(([id, ts]) => { S.seenAt[id] = Math.max(S.seenAt[id] || 0, Number(ts) || 0); });
  added.forEach(([ts, id]) => { S.seen.add(id); S.seenAt[id] = Math.max(S.seenAt[id] || 0, ts); });
  S.omitted = new Set([...S.omitted, ...(p.omitted || []).map(String)].filter(id => (lastRow.get(id)?.r ?? -1) === -1));

  Object.entries(p.spaced || {}).forEach(([id, c]) => {
    if (_isObj(c) && (c.lastSeenTs || 0) > (S.spaced[id]?.lastSeenTs || 0)) S.spaced[id] = c;
  });
  S.sessions = _unionBy(S.sessions, sessions, s => s.ts).sort((a, b) => a.ts - b.ts);
  S.reviewLog = _unionBy(S.reviewLog, p.reviewLog || [], r => `${r.gap}|${r.correct}`).slice(-3000);
  S.calibrationLog = _unionBy(S.calibrationLog, p.calibrationLog || [], r => r.ts).sort((a, b) => a.ts - b.ts).slice(-2000);
  Object.entries(p.errorCooc || {}).forEach(([k, n]) => { S.errorCooc[k] = Math.max(S.errorCooc[k] || 0, Number(n) || 0); });
  (p.flagged || []).forEach(id => S.flagged.add(String(id)));
  (p.badges || []).forEach(id => S.badges.add(id));
  // Note diverse sulla stessa domanda: si tengono entrambe, non si sceglie al posto dello studente
  Object.entries(p.notes || {}).forEach(([id, html]) => {
    const theirs = sanitizeNoteHTML(String(html || '')), ours = S.notes[id] || '';
    if (!theirs || ours.includes(theirs)) return;
    S.notes[id] = !ours || theirs.includes(ours) ? theirs : `${ours}<br><br>${theirs}`;
  });
  if (p.dailyShown?.date === S.dailyShown.date) S.dailyShown.texts = [...new Set([...S.dailyShown.texts, ...(p.dailyShown.texts || [])])];

  const x = p.extra || {};
  if (Array.isArray(x.decks) && typeof _decks !== 'undefined') { _decks = _unionBy(x.decks, _decks, d => d.id || d.nome || d.name); lsSet(DECKS_KEY, _decks); renderDecks(); }
  _examRules = { ...(x.examRules || {}), ..._examRules }; lsSet(RULES_KEY, _examRules);
  if (!_examDate && typeof x.examDate === 'string') { _examDate = x.examDate; lsSet(EXAM_DATE_KEY, _examDate); }

  // Contatori dei traguardi: non sono nel registro, vale il più alto
  const keep = {};
  [S.stats, p.stats || {}].forEach(st => Object.entries(st).forEach(([k, v]) => { if (typeof v === 'number') keep[k] = Math.max(keep[k] || 0, v); }));
  const r = rebuildFromRegistro();
  S.stats = { ...r.stats, ...keep };
  _topicStats = r.topics; lsSet(TOPICS_KEY, _topicStats);
  S.speed = r.speed;
  let cur = 0;
  for (let i = _log.length - 1; i >= 0 && _log[i][2] === 1; i--) cur++;
  S.streak = { cur, best: Math.max(S.streak.best || 0, p.streak?.best || 0, cur) };

  _saveRegistro(); saveState();
  updateHUD(); updateErrorCount(); updateFlagCount(); updateOmitCount();
  refreshDashboard(); refreshSetupCounts(); renderExamRules();
  if (el('panel-stats')?.classList.contains('active')) renderStats();
  return added.length;
}
async function mergeFile(file) {
  if (!file) return;
  let p;
  try { p = JSON.parse(await file.text()); }
  catch { toast('File non valido', 'error'); return; }
  if (!Array.isArray(p?.registro) || !p.dispositivo) {
    toast('Questo file viene da una versione precedente. Apri ARENA aggiornata sull\'altro dispositivo ed esporta di nuovo.', 'warning', 8000);
    return;
  }
  if (p.dispositivo === _device.id) {
    toast('Questo file viene da questo stesso dispositivo: scegli quello esportato dall\'altro.', 'warning', 6000);
    return;
  }
  const have = new Set(_log.map(_rowKey));
  const fresh = p.registro.filter(e => _validRow(e) && !have.has(_rowKey(e))).length;
  const firstTime = !_device.basi[p.dispositivo];
  showConfirm({
    heading: 'Unire i progressi?',
    body: `${firstTime ? 'È la prima unione con questo dispositivo: si aggiunge anche il suo storico.' : 'I due dispositivi sono già stati uniti.'}\nRisposte nuove in arrivo: ${fresh}.\nPrima salvo una copia: puoi tornare indietro con «Ripristina».`,
    okLabel: 'Unisci', okIcon: 'check-circle', danger: false,
    onOk: async () => {
      try {
        await runBackup({ force: true });
        const n = mergeProgress(p);
        toast(`Progressi uniti: ${n} ${n === 1 ? 'risposta aggiunta' : 'risposte aggiunte'}`, 'success', 4500);
      } catch (e) { console.error('[unione]', e); toast('Unione non riuscita: i dati di prima sono in «Ripristina»', 'error', 7000); }
    }
  });
}
