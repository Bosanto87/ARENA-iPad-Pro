/* ARENA — 03-dati.js — Caricamento file JSON, HUD, contatori animati.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

function mergeDb(results) {
  // Build set of existing composite IDs (stem__rawId)
  const existIds = new Set(S.db.map(q=>String(q.id_domanda)));
  // Indice id → posizione: serve ad aggiornare le domande corrette nel JSON
  const byId = new Map(S.db.map((q, i) => [String(q.id_domanda), i]));
  let added=0, skipped=0, updated=0;
  const ignored={}; // materia fuori piano -> n. domande scartate
  results.forEach(({stem, data})=>{
    if (!Array.isArray(data) || !data.length) {
      toast(`${stem}: nessuna domanda trovata nel file`, 'warning', 4000);
      return;
    }
    data.forEach((q, idx)=>{
      // Build a unique ID: filename_stem + double-underscore + original id (or index)
      const rawId = q.id_domanda != null ? String(q.id_domanda) : String(idx);
      const compositeId = `${stem}__${rawId}`;
      const materia = normSubject(q.materia);
      if (!isCurriculumSubject(materia)) { ignored[materia] = (ignored[materia] || 0) + 1; return; }
      if (!existIds.has(compositeId)){
        // Clone question and stamp the composite id
        // Nota: {...q} copia tutti i campi, inclusi eventuali brani lunghi
        const qq = {...q, id_domanda: compositeId, materia};
        S.db.push(qq);
        existIds.add(compositeId);
        added++;
      } else {
        // Stesso ID ma contenuto cambiato (domanda corretta nel file): si aggiorna
        // il testo e si conservano ID, statistiche, note e ripetizione spaziata.
        const i = byId.get(compositeId);
        const qq = {...q, id_domanda: compositeId, materia};
        if (i !== undefined && JSON.stringify(S.db[i]) !== JSON.stringify(qq)) { S.db[i] = qq; updated++; }
        else skipped++;
      }
    });
  });
  const before = SUBJECTS.length;
  syncDynamicSubjects();
  saveState();
  // Un avviso solo; il totale serve quando c'erano già altre domande
  const newSubj = SUBJECTS.length - before;
  const msg = `${added ? _plural(added, 'domanda aggiunta', 'domande aggiunte') : 'Nessuna domanda nuova'}${before && newSubj > 0 ? `, ${_plural(newSubj, 'nuova materia', 'nuove materie')}` : ''}${skipped ? `, ${skipped} già presenti` : ''}`;
  toast(added < S.db.length ? `${msg}. In tutto sono ${fmtN(S.db.length)}` : msg, added || updated ? 'success' : 'warning', 4500);
  if (updated) toast(`${updated} domand${updated > 1 ? 'e aggiornate' : 'a aggiornata'} con il nuovo testo del file`, 'info', 5000);
  const ign = Object.entries(ignored);
  if (ign.length) {
    const n = ign.reduce((a, [, c]) => a + c, 0);
    toast(`${_plural(n, 'domanda ignorata', 'domande ignorate')}, materia fuori dal piano di studi: ${ign.slice(0, 3).map(([s]) => s).join(', ')}${ign.length > 3 ? '…' : ''}`, 'warning', 7000);
  }
  updateUploadUI(); refreshDashboard();
  buildSetupSubjectChecklist(); refreshSetupCounts();
}
function updateUploadUI() {
  const empty = !S.db.length;
  el('uploadEmpty').classList.toggle('hidden', !empty);
  if (location.protocol === 'file:') el('loadEmptyText').textContent = 'Apri ARENA dal sito o con «Avvia ARENA.bat»: da qui le domande non si possono leggere.';
  el('subjectsCard').classList.toggle('hidden', empty);
}

let _dashRafId = null;
