/* ARENA — 03-dati.js — Caricamento file JSON, HUD, contatori animati.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine). */
'use strict';

/* ── FILE LOADING ────────────────────────────────────────────── */
function setupFileLoading() {
  const fi = el('fileInput');
  el('btnOpenFile').addEventListener('click',()=>fi.click());
  el('btnAddMore').addEventListener('click',()=>fi.click());
  fi.addEventListener('change',e=>handleFiles([...e.target.files]));
  el('btnClearDb').addEventListener('click',clearDb);
  const zone = el('uploadDropZone');
  if (zone) {
    zone.addEventListener('dragover',e=>{e.preventDefault();zone.classList.add('drag-over');});
    zone.addEventListener('dragleave',()=>zone.classList.remove('drag-over'));
    zone.addEventListener('drop',e=>{
      e.preventDefault(); zone.classList.remove('drag-over');
      handleFiles([...e.dataTransfer.files].filter(f=>f.name.endsWith('.json')));
    });
  }
}
function handleFiles(files) {
  if (!files.length) return;
  let done=0; const results=[];
  const onDone = () => { if (++done === files.length) mergeDb(results); };
  files.forEach(file=>{
    const fr=new FileReader();
    fr.onload=e=>{
      try {
        const json=JSON.parse(e.target.result);
        const arr=Array.isArray(json)?json:json.domande||json.questions||Object.values(json).find(v=>Array.isArray(v))||[];
        if (arr.length) results.push({name:file.name, stem:file.name.replace(/\.json$/i,''), data:arr});
        else toast(`⚠️ ${esc(file.name)}: formato non riconosciuto`,'warning');
      } catch { toast(`❌ ${esc(file.name)}: JSON non valido`,'error'); }
      onDone();
    };
    fr.onerror = () => {
      toast(`❌ ${esc(file.name)}: impossibile leggere il file`, 'error');
      onDone();
    };
    fr.readAsText(file,'utf-8');
  });
}
function mergeDb(results) {
  // Build set of existing composite IDs (stem__rawId)
  const existIds = new Set(S.db.map(q=>String(q.id_domanda)));
  // Indice id → posizione: serve ad aggiornare le domande corrette nel JSON
  const byId = new Map(S.db.map((q, i) => [String(q.id_domanda), i]));
  let added=0, skipped=0, updated=0;
  const ignored={}; // materia fuori piano -> n. domande scartate
  results.forEach(({stem, data})=>{
    if (!Array.isArray(data) || !data.length) {
      toast(`⚠️ ${esc(stem)}: nessuna domanda trovata nel file`, 'warning', 4000);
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
  const newSubj = SUBJECTS.length - before;
  if (newSubj > 0) toast(`📚 ${newSubj} nuov${newSubj > 1 ? 'e materie rilevate' : 'a materia rilevata'} — totale ${SUBJECTS.length}`, 'info', 4000);
  const msg = skipped>0
    ? `✅ Aggiunte ${added} domande (${skipped} già presenti) — Totale: ${S.db.length}`
    : `✅ Aggiunte ${added} domande — Totale: ${S.db.length}`;
  toast(msg, added || updated ? 'success' : 'warning', 4500);
  if (updated) toast(`✏️ ${updated} domand${updated > 1 ? 'e aggiornate' : 'a aggiornata'} con il nuovo testo del file`, 'info', 5000);
  const ign = Object.entries(ignored);
  if (ign.length) {
    const n = ign.reduce((a, [, c]) => a + c, 0);
    toast(`⚠️ ${n} domande ignorate: materia non nel piano di studi — ${ign.slice(0, 3).map(([s]) => esc(s)).join(', ')}${ign.length > 3 ? '…' : ''}`, 'warning', 7000);
  }
  updateUploadUI(); refreshDashboard(); updateHUD();
  buildSetupSubjectChecklist(); refreshSetupCounts();
}
function clearDb() {
  showConfirm({
    heading: 'Svuotare il database?',
    body: 'Tutte le domande caricate verranno rimosse.\nLe statistiche e i progressi rimarranno.',
    okLabel: 'Svuota', okIcon: 'ph-trash', danger: true,
    onOk: () => {
      S.db=[]; syncDynamicSubjects(); saveState(); updateUploadUI(); refreshDashboard(); updateHUD();
      buildSetupSubjectChecklist(); refreshSetupCounts();
      toast('Database svuotato.','info');
    }
  });
}
function updateUploadUI() {
  const isEmpty=S.db.length===0;
  el('uploadEmpty').classList.toggle('hidden',!isEmpty);
  el('uploadLoaded').classList.toggle('hidden',isEmpty);
  if (!isEmpty) {
    // Conteggio per materia: le materie sono quelle scritte nel JSON, senza rimappature
    const byS={};
    S.db.forEach(q=>{ byS[q.materia] = (byS[q.materia] || 0) + 1; });
    
    const total=S.db.length;
    const matCount=Object.keys(byS).length;
    
    // Calcoliamo la percentuale di domande viste rispetto al database attuale
    const seenCount = S.db.reduce((n, q) => n + (S.seen.has(String(q.id_domanda)) ? 1 : 0), 0);
    const completionPct = total > 0 ? Math.round((seenCount / total) * 100) : 0;

    // Aggiorna i valori nella colonna sinistra
    const numEl=el('dbMosaicNum'); if(numEl) numEl.textContent=total.toLocaleString('it-IT');
    const matEl=el('dbMosaicMat'); if(matEl) matEl.textContent=matCount;
    
    // Aggiorniamo il campo con la percentuale di completamento
    const compEl=el('dbMosaicAvg'); 
    if(compEl) {
      compEl.textContent = completionPct + '\u202F%';
      // Rinomina l'etichetta testuale sottostante
      if(compEl.nextElementSibling) compEl.nextElementSibling.textContent = 'viste';
    }

    // Costruisci il mosaico a 2 righe proporzionali
    // Ordina per conteggio decrescente
    const entries=Object.entries(byS).sort((a,b)=>b[1]-a[1]);

    // Riga 1: prime 3 materie (le più numerose) — Riga 2: successive 3.
    // Oltre 6 materie, l'ultima cella aggrega le rimanenti ("+N altre").
    let cells=entries;
    if (entries.length>6) {
      const rest=entries.slice(5);
      cells=[...entries.slice(0,5), [`+${rest.length} altre`, rest.reduce((a,[,c])=>a+c,0)]];
    }
    const row1=cells.slice(0,3);
    const row2=cells.slice(3,6);

    const makeCells=arr=>arr.map(([s,c])=>{
      const col=SUBJ_COLOR[s]||'#888';
      const r=hexRgba;
      const flex=c; // flex proporzionale
      const pct=(c/total*100).toFixed(1);
      return `<div class="db-mosaic-cell" style="flex:${flex};background:${r(col,.07)};color:${col};position:relative;overflow:hidden">
        <div style="position:absolute;top:0;left:0;right:0;height:2px;background:${col};opacity:.65"></div>
        <div class="db-cell-num">${c}</div>
        <div class="db-cell-name">${esc(SUBJ_SHORT[s]||s)}</div>
        <div class="db-cell-pct">${pct}\u202F%</div>
      </div>`;
    }).join('');

    const right=el('dbMosaicRight');
    // Con una sola materia il mosaico ripeterebbe il totale: la card si stringe
    right?.closest('.dash-grid')?.classList.toggle('is-single', entries.length===1);
    if(right) right.innerHTML=
      `<div class="db-mosaic-row">${makeCells(row1)}</div>`+
      (row2.length?`<div class="db-mosaic-row">${makeCells(row2)}</div>`:'');
  }
}

/* ── HUD ─────────────────────────────────────────────────────── */
function updateHUD() {
  const total = SUBJECTS.reduce((a,s) => a + (S.stats[s]?.total||0), 0);
  if (EL.metricTotal)  EL.metricTotal.textContent  = total;
  if (EL.metricStreak) EL.metricStreak.textContent = S.streak.cur;
  const pts = S.sessions.reduce((a,s) => a + (s.score||0), 0);
  if (EL.metricScore)  EL.metricScore.textContent  = pts.toFixed(1);
}


/* ── ANIMATED COUNTER ────────────────────────────────────────── */
function animateCounter(el, target, duration=600) {
  if (!el) return;
  // Cancella eventuale loop precedente sullo stesso elemento
  if (el._rafId) { cancelAnimationFrame(el._rafId); el._rafId = null; }
  const start   = parseInt(el.textContent.replace(/[^0-9-]/g,'')) || 0;
  const startTs = performance.now();
  const update  = now => {
    const elapsed = now - startTs;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(start + (target - start) * eased);
    el.textContent = current + (el.dataset.suffix || '');
    if (progress < 1) { el._rafId = requestAnimationFrame(update); }
    else { el._rafId = null; }
  };
  el._rafId = requestAnimationFrame(update);
}

let _dashRafId = null;
