/* ARENA — 13-mazzi.js — Mazzi tematici: insiemi di domande creati dall'utente
   per parole chiave, con progressi propri, avvio diretto ed export/import.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

const DECKS_KEY = 'sim_decks';
let _decks = []; // [{ id, nome, parole, materie, ids:[id_domanda], creato }]

const _normTxt = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* Parole separate da virgola = OR; dentro una voce tutte le parole devono
   comparire (AND). «mitosi, meiosi» prende entrambe; «codice genetico» solo
   le domande che contengono le due parole. Si cerca in testo, argomento e
   spiegazioni, senza distinguere maiuscole e accenti. */
function deckMatchIds(parole, materie) {
  const voci = String(parole).split(',').map(v => _normTxt(v).split(/\s+/).filter(Boolean)).filter(v => v.length);
  if (!voci.length) return [];
  const subj = materie && materie.length ? new Set(materie) : null;
  return S.db.filter(q => {
    if (subj && !subj.has(q.materia)) return false;
    const hay = _normTxt([q.testo_domanda, q.argomento_approfondimento, q.argomento, q.spiegazione_esatta, q.spiegazione_integrativa].join(' '));
    return voci.some(v => v.every(w => hay.includes(w)));
  }).map(q => String(q.id_domanda));
}

/* Progressi: vista = già estratta almeno una volta; padroneggiata = ultima
   risposta corretta nella ripetizione spaziata (reviews > 0, azzerato
   dall'errore) e non presente nella banca errori. */
function deckProgress(deck) {
  const present = deck.ids.filter(id => S.db.some(q => String(q.id_domanda) === id));
  let seen = 0, mastered = 0, due = 0;
  const now = Date.now();
  present.forEach(id => {
    if (S.seen.has(id)) seen++;
    if (S.spaced[id] && S.spaced[id].nextReview <= now) due++;
    if (S.spaced[id]?.reviews > 0 && !S.wrong[id]) mastered++;
  });
  const n = present.length;
  return { n, seen, mastered, due, pctSeen: n ? Math.round(seen / n * 100) : 0, pctMastered: n ? Math.round(mastered / n * 100) : 0 };
}

const _saveDecks = () => lsSet(DECKS_KEY, _decks);

function renderDecks() {
  const host = el('deckList');
  if (!host) return;
  if (!_decks.length) {
    host.innerHTML = `<p class="deck-empty">Nessun mazzo. Scrivi un nome e una o più parole chiave per crearne uno.</p>`;
    return;
  }
  host.innerHTML = _decks.map(d => {
    const p = deckProgress(d);
    return `
      <article class="deck-item" data-deck="${esc(d.id)}">
        <div class="deck-main">
          <h4 class="deck-name">${esc(d.nome)}</h4>
          <p class="deck-meta">${p.n} domand${p.n === 1 ? 'a' : 'e'} · parole: ${esc(d.parole)}</p>
          <div class="deck-bars" aria-label="Progressi del mazzo">
            <div class="deck-bar" title="Domande viste"><span style="width:${p.pctSeen}%"></span></div>
            <div class="deck-bar deck-bar-ok" title="Domande padroneggiate"><span style="width:${p.pctMastered}%"></span></div>
          </div>
          <p class="deck-stats">Viste ${p.pctSeen} % · padroneggiate ${p.pctMastered} %</p>
        </div>
        <div class="deck-actions">
          <button type="button" class="btn btn-primary btn-sm" data-deck-act="start" ${p.n ? '' : 'disabled'}>Avvia</button>
          <button type="button" class="btn btn-accent btn-sm" data-deck-act="review" ${p.due ? '' : 'disabled'} title="Solo le domande del mazzo in scadenza nella ripetizione spaziata">Ripasso${p.due ? ` (${p.due})` : ''}</button>
          <button type="button" class="btn btn-ghost btn-sm" data-deck-act="refresh" title="Ricalcola con le domande caricate ora">Aggiorna</button>
          <button type="button" class="btn btn-ghost btn-sm" data-deck-act="export">Esporta</button>
          <button type="button" class="btn btn-ghost btn-sm deck-del" data-deck-act="delete" aria-label="Elimina il mazzo ${esc(d.nome)}">Elimina</button>
        </div>
      </article>`;
  }).join('');
}

function createDeck() {
  const nome = el('deckName').value.trim();
  const parole = el('deckWords').value.trim();
  if (!nome || !parole) { toast('Scrivi un nome e almeno una parola chiave', 'warning'); return; }
  const materie = getSelectedSubjects(); // rispetta le materie scelte nella card a fianco
  const ids = deckMatchIds(parole, materie);
  if (!ids.length) { toast('Nessuna domanda corrisponde a queste parole', 'warning'); return; }
  _decks.push({ id: 'm' + Date.now().toString(36), nome, parole, materie, ids, creato: Date.now() });
  _saveDecks(); renderDecks();
  el('deckName').value = ''; el('deckWords').value = '';
  toast(`Mazzo «${esc(nome)}» creato con ${ids.length} domande`, 'success');
}

function _deckAction(act, deck) {
  if (act === 'start') {
    const set = new Set(deck.ids);
    const qs = S.db.filter(q => set.has(String(q.id_domanda)));
    if (!qs.length) { toast('Le domande di questo mazzo non sono caricate', 'warning'); return; }
    // Ordine e opzioni mescolati, senza timer, non ufficiale (come il quiz libero)
    launchQuiz(qs, true, true, false, false);
  } else if (act === 'review') {
    const now = Date.now();
    const set = new Set(deck.ids.filter(id => S.spaced[id] && S.spaced[id].nextReview <= now));
    const qs = S.db.filter(q => set.has(String(q.id_domanda)));
    if (!qs.length) { toast('Nessuna domanda del mazzo in scadenza', 'success'); return; }
    launchQuiz(qs, true, true, false, false);
  } else if (act === 'refresh') {
    deck.ids = deckMatchIds(deck.parole, deck.materie);
    _saveDecks(); renderDecks();
    toast(`Mazzo aggiornato: ${deck.ids.length} domande`, 'info');
  } else if (act === 'export') {
    const safe = deck.nome.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'mazzo';
    downloadJSON({ tipo: 'arena-mazzo', versione: 1, ...deck }, `mazzo_${safe}.json`);
  } else if (act === 'delete') {
    showConfirm({
      heading: `Eliminare il mazzo «${esc(deck.nome)}»?`,
      body: 'Le domande e i tuoi progressi restano: si cancella solo il raggruppamento.',
      okLabel: 'Elimina', okIcon: 'ph-trash', danger: true,
      onOk: () => { _decks = _decks.filter(d => d !== deck); _saveDecks(); renderDecks(); }
    });
  }
}

function importDeckFile(file) {
  const fr = new FileReader();
  fr.onload = e => {
    try {
      const d = JSON.parse(e.target.result);
      if (d.tipo !== 'arena-mazzo' || !Array.isArray(d.ids) || !d.nome) throw new Error('formato');
      _decks.push({
        id: 'm' + Date.now().toString(36),
        nome: String(d.nome).slice(0, 80), parole: String(d.parole || ''),
        materie: Array.isArray(d.materie) ? d.materie.map(String) : [],
        ids: d.ids.map(String), creato: Date.now()
      });
      _saveDecks(); renderDecks();
      toast(`Mazzo «${esc(d.nome)}» importato`, 'success');
    } catch { toast(`❌ ${esc(file.name)}: non è un mazzo ARENA valido`, 'error'); }
  };
  fr.readAsText(file);
}

async function initDecks() {
  _decks = (await IDB.get(DECKS_KEY)) || [];
  el('btnDeckCreate')?.addEventListener('click', createDeck);
  el('deckWords')?.addEventListener('keydown', e => { if (e.key === 'Enter') createDeck(); });
  const fi = el('deckFileInput');
  el('btnDeckImport')?.addEventListener('click', () => fi.click());
  fi?.addEventListener('change', e => { [...e.target.files].forEach(importDeckFile); fi.value = ''; });
  el('deckList')?.addEventListener('click', e => {
    const b = e.target.closest('[data-deck-act]');
    if (!b) return;
    const deck = _decks.find(d => d.id === b.closest('[data-deck]').dataset.deck);
    if (deck) _deckAction(b.dataset.deckAct, deck);
  });
  renderDecks();
}
