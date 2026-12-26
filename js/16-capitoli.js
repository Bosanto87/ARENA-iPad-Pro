/* ARENA — 16-capitoli.js — Capitoli delle materie: filtro, etichette e statistiche.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine).
   I capitoli stanno in capitoli.json, separati dalle domande: lo schema dei database
   non cambia e una materia assente dal file funziona come prima. */
'use strict';

const CHAPTERS_URL = 'capitoli.json';
const CHAPTERS_KEY = 'sim_capitoli'; // ultima copia valida, per l'uso senza rete
const HANDOUT_URL = 'dispense.json'; // paragrafo e pagina della dispensa per ogni domanda
const HANDOUT_KEY = 'sim_dispense';

let _chapters = {};                                   // materia -> [{ key, label, title, ids:Set }]
let _handouts = {};                                   // materia -> { paragrafi, domande, affini:Set, assenti:Set }
const _chapSel = { setup: new Set(), fc: new Set() }; // vuoto = tutti i capitoli

/* ── DATI ────────────────────────────────────────────────────── */
// "1, 10-12" → Set("1","10","11","12"): gli intervalli tengono il file leggibile
function _parseIdRanges(text) {
  const ids = new Set();
  String(text || '').split(',').forEach(part => {
    const [from, to = from] = part.split('-').map(n => parseInt(n, 10));
    if (Number.isNaN(from) || Number.isNaN(to)) return;
    for (let i = from; i <= to; i++) ids.add(String(i));
  });
  return ids;
}
function _buildChapters(raw) {
  const out = {};
  Object.entries(raw || {}).forEach(([name, list]) => {
    const subj = CURRICULUM_BY_KEY[subjKey(name)];
    if (!subj || !Array.isArray(list)) return;
    out[subj] = list.map((c, i) => ({
      key: `${subj}|${i}`,
      label: c.numero ? `Cap. ${c.numero}` : 'Extra',
      title: String(c.titolo || ''),
      ids: _parseIdRanges(c.domande),
    }));
  });
  return out;
}
async function _loadJson(url, key) {
  if (/^https?:$/.test(location.protocol)) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok) { const raw = await r.json(); lsSet(key, raw); return raw; }
    } catch { /* senza rete vale la copia salvata */ }
  }
  return IDB.get(key);
}
function _buildHandouts(raw) {
  const out = {};
  Object.entries(raw || {}).forEach(([name, h]) => {
    const subj = CURRICULUM_BY_KEY[subjKey(name)];
    if (subj && h?.paragrafi && h?.domande) out[subj] = { ...h, affini: _parseIdRanges(h.affini), assenti: _parseIdRanges(h.assenti) };
  });
  return out;
}
async function initChapters() {
  const [chapters, handouts] = await Promise.all([_loadJson(CHAPTERS_URL, CHAPTERS_KEY), _loadJson(HANDOUT_URL, HANDOUT_KEY)]);
  _chapters = _buildChapters(chapters);
  _handouts = _buildHandouts(handouts);
  renderChapterBox('setup');
  renderChapterBox('fc');
  refreshSetupCounts();
  refreshDashboard();
}

const hasChapters = subj => !!_chapters[subj]?.length;
const _rawId = id => String(id).split('__').pop();
function chapterOf(id, subj) {
  const raw = _rawId(id);
  return _chapters[subj]?.find(c => c.ids.has(raw)) || null;
}
const chapterName = c => `${c.label} · ${c.title}`;

/* ── PARAGRAFO DELLA DISPENSA ────────────────────────────────── */
/* "5.2@70, 1.10@11" → il paragrafo da rileggere, poi gli eventuali collegati. La pagina
   è quella del passo, non l'inizio del paragrafo. */
function handoutRefs(id, subj) {
  const h = _handouts[subj];
  return String(h?.domande[_rawId(id)] || '').split(',').map(x => x.trim().split('@')).filter(([n]) => h?.paragrafi[n])
    .map(([n, page]) => ({ n, page: Number(page), title: h.paragrafi[n][0] }));
}
function handoutRefHTML(id, subj) {
  const h = _handouts[subj];
  if (!h) return '';
  const wrap = (cls, body) => `<div class="hand-ref${cls}"><span class="hand-ref-icon">${_si('book-open', 20)}</span>${body}</div>`;
  if (h.assenti.has(_rawId(id))) return wrap(' is-none', '<span class="hand-ref-main"><span class="hand-ref-lbl">Argomento non trattato nella dispensa</span></span>');
  const [main, ...also] = handoutRefs(id, subj);
  if (!main) return '';
  const near = h.affini.has(_rawId(id));
  return wrap(near ? ' is-near' : '', `<span class="hand-ref-main">
      <span class="hand-ref-lbl">${near ? 'Non trattato nella dispensa. Il paragrafo più vicino:' : 'Da rileggere nella dispensa'}</span>
      <span class="hand-ref-title"><b>Par. ${main.n}</b> ${esc(main.title)}</span>
      ${also.map(r => `<span class="hand-ref-also">Vedi anche Par. ${r.n}, pag. ${r.page}: ${esc(r.title)}</span>`).join('')}
    </span><span class="hand-ref-page"><small>pag.</small> ${main.page}</span>`);
}

/* Il filtro agisce materia per materia: scegliere un capitolo di Biologia
   non esclude le altre materie selezionate. */
function passChapters(q, scope) {
  const sel = _chapSel[scope];
  if (!sel?.size || !hasChapters(q.materia)) return true;
  if (!_chapters[q.materia].some(c => sel.has(c.key))) return true;
  const c = chapterOf(q.id_domanda, q.materia);
  return !!c && sel.has(c.key);
}

/* ── FILTRO IN «AVVIA QUIZ» E «RIPASSO» ──────────────────────── */
const _CHAP_SCOPES = {
  setup: { box: 'setupChapters', subjects: () => getSelectedSubjects(),  status: () => getStatusFilter(),   changed: () => refreshSetupCounts() },
  fc:    { box: 'fcChapters',    subjects: () => getFcParams().sels,     status: () => getFcParams().type,  changed: () => checkFcReady() },
};
function _presentSubjects() {
  const inDb = new Set(S.db.map(q => q.materia));
  return SUBJECTS.filter(s => inDb.has(s) && hasChapters(s));
}
function renderChapterBox(scope) {
  const cfg = _CHAP_SCOPES[scope], box = el(cfg.box);
  if (!box) return;
  const picked = new Set(cfg.subjects());
  const subjects = _presentSubjects().filter(s => picked.has(s));
  // Una materia deselezionata non deve lasciare capitoli attivi ma invisibili
  [..._chapSel[scope]].forEach(k => { if (!subjects.includes(k.split('|')[0])) _chapSel[scope].delete(k); });
  box.hidden = !subjects.length;
  if (!subjects.length) return;

  box.querySelector('.chap-list').innerHTML = subjects.map(s => `
    ${subjects.length > 1 ? `<p class="chap-subj">${esc(SUBJ_SHORT[s] || s)}</p>` : ''}
    ${_chapters[s].map(c => `<label class="chap-row">
      <input type="checkbox" class="check ic-check" value="${esc(c.key)}" ${_chapSel[scope].has(c.key) ? 'checked' : ''}>
      <span class="chap-num">${esc(c.label)}</span>
      <span class="chap-title">${esc(c.title)}</span>
      <span class="chap-cnt" data-chap-cnt="${esc(c.key)}"></span>
    </label>`).join('')}`).join('');

  if (!box._chapBound) {
    box._chapBound = true;
    box.addEventListener('change', e => {
      if (!e.target.matches('input[type="checkbox"]')) return;
      _chapSel[scope][e.target.checked ? 'add' : 'delete'](e.target.value);
      cfg.changed();
    });
    box.querySelector('.chap-reset').addEventListener('click', () => {
      _chapSel[scope].clear();
      box.querySelectorAll('input:checked').forEach(i => { i.checked = false; });
      cfg.changed();
    });
  }
  updateChapterBox(scope);
}
/* Riepilogo e conteggi: quante domande ha ogni capitolo con il tipo scelto */
function updateChapterBox(scope) {
  const cfg = _CHAP_SCOPES[scope], box = el(cfg.box);
  if (!box || box.hidden) return;
  const n = {};
  buildPool(cfg.subjects(), cfg.status()).forEach(q => {
    const c = chapterOf(q.id_domanda, q.materia);
    if (c) n[c.key] = (n[c.key] || 0) + 1;
  });
  box.querySelectorAll('[data-chap-cnt]').forEach(s => {
    const v = n[s.dataset.chapCnt] || 0;
    s.textContent = v;
    s.closest('.chap-row').classList.toggle('is-empty', !v);
  });
  const sel = [..._chapSel[scope]];
  const one = sel.length === 1 ? Object.values(_chapters).flat().find(c => c.key === sel[0]) : null;
  box.querySelector('.chap-value').textContent = !sel.length ? 'Tutti' : one ? one.label : `${sel.length} scelti`;
  box.classList.toggle('is-filtered', sel.length > 0);
  box.querySelector('.chap-reset').hidden = !sel.length;
}

/* ── FILTRO IN ERRORI, SEGNATE E OMESSE ──────────────────────── */
/* Con «Tutte le materie» il menu compare solo se la materia con capitoli è una:
   con più materie si sceglie prima quale. */
function syncChapterSelect(selId, subj, onChange) {
  const sel = el(selId), wrap = sel?.closest('.select-wrap');
  if (!sel || !wrap) return 'all';
  const present = _presentSubjects();
  const target = subj !== 'all' ? subj : present.length === 1 ? present[0] : null;
  wrap.hidden = !target || !hasChapters(target);
  if (wrap.hidden) { sel.value = 'all'; return 'all'; }
  if (sel.dataset.subj !== target) {
    sel.dataset.subj = target;
    sel.innerHTML = '<option value="all">Tutti i capitoli</option>' +
      _chapters[target].map(c => `<option value="${esc(c.key)}">${esc(chapterName(c))}</option>`).join('');
    enhanceSelect(sel);
  }
  if (!sel._chapBound) { sel._chapBound = true; sel.addEventListener('change', onChange); }
  return sel.value || 'all';
}
const inChapter = (id, subj, key) => key === 'all' || chapterOf(id, subj)?.key === key;

/* ── STATISTICHE PER CAPITOLO ────────────────────────────────── */
/* Le risposte sono già contate per argomento (14-extra.js): qui si sommano per
   capitolo, così valgono anche quelle date prima di questa funzione. */
function chapterStats() {
  const stats = new Map();
  Object.values(_chapters).flat().forEach(c => stats.set(c.key, { c, n: 0, ok: 0, seen: 0, total: 0 }));
  const byTopic = new Map();
  S.db.forEach(q => {
    const c = chapterOf(q.id_domanda, q.materia);
    if (!c) return;
    const st = stats.get(c.key);
    st.total++;
    if (S.seen.has(String(q.id_domanda))) st.seen++;
    const t = _topicOf(q);
    if (t && !byTopic.has(t)) byTopic.set(t, c.key);
  });
  topicRows().forEach((v, t) => {
    const st = stats.get(byTopic.get(t));
    if (st) { st.n += v.n; st.ok += v.ok; }
  });
  return [...stats.values()].filter(s => s.total).map(s => ({ ...s, pct: s.n ? Math.round(s.ok / s.n * 100) : null }));
}
/* Sotto le 5 risposte la percentuale dice poco: non basta a chiamare debole un capitolo */
const MIN_CHAPTER_ANSWERS = 5;
const weakestChapters = () => chapterStats()
  .filter(s => s.n >= MIN_CHAPTER_ANSWERS && s.pct < 100)
  .sort((a, b) => a.pct - b.pct || b.n - a.n);

function chapterStatsHTML() {
  const rank = s => s.n >= MIN_CHAPTER_ANSWERS ? 0 : s.n ? 1 : 2;
  const list = chapterStats().sort((a, b) => rank(a) - rank(b) || (rank(a) < 2 ? a.pct - b.pct : 0));
  if (!list.length) return '';
  return `<ul class="topic-list">${list.map(({ c, n, ok, seen, total, pct }) => {
    const col = pct === null ? 'var(--txt-3)' : pct >= 70 ? 'var(--tone-green)' : pct >= 40 ? 'var(--tone-orange)' : 'var(--tone-red)';
    return `<li class="topic-row">
      <div class="topic-main">
        <span class="topic-name">${esc(chapterName(c))}</span>
        <span class="topic-meta">${seen} di ${total} viste · ${n ? `${ok}/${n} giuste${n < MIN_CHAPTER_ANSWERS ? ' (pochi dati)' : ''}` : 'da iniziare'}</span>
        <div class="topic-bar" aria-hidden="true"><span style="width:${pct ?? 0}%;background:${col}"></span></div>
      </div>
      <span class="topic-pct">${pct === null ? '—' : `${pct}\u202F%`}</span>
      <button type="button" class="btn btn-tint btn-sm" data-chapter="${esc(c.key)}" aria-label="${n ? 'Ripassa' : 'Inizia'}: ${esc(chapterName(c))}">${n ? 'Ripassa' : 'Inizia'}</button>
    </li>`;
  }).join('')}</ul>`;
}
function startChapterQuiz(key) {
  const subj = key.split('|')[0];
  const qs = S.db.filter(q => q.materia === subj && chapterOf(q.id_domanda, subj)?.key === key);
  if (!qs.length) { toast('Nessuna domanda caricata per questo capitolo', 'warning'); return; }
  launchQuiz(qs, true, true, false, false);
}
