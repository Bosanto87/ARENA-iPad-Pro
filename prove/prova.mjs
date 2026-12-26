/* Prove automatiche di ARENA. Aprono l'app in Chrome e la usano come farebbe lo studente.
   Uso: node prova.mjs [cartella dell'app]   (predefinita: la cartella superiore)
   Se una prova fallisce il programma termina con errore e il sito non viene pubblicato. */
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let guasto = null; // { file, volte }: file che il server finge di perdere
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (guasto?.volte > 0 && name.endsWith(guasto.file)) { guasto.volte--; res.writeHead(503); res.end(); return; }
  const file = path.join(root, name === '/' ? 'index.html' : name);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://localhost:${server.address().port}/index.html`;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });

const problems = [];
/* Ogni «dispositivo» è un profilo separato del browser; l'orologio si può spostare di giorni */
async function device({ touch = false } = {}) {
  const ctx = await browser.newContext({ viewport: touch ? { width: 1032, height: 1376 } : { width: 1440, height: 900 }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => {
    const Real = Date; window.__days = Number(sessionStorage.getItem('giorni') || 0);
    window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + window.__days * 864e5); } static now() { return Real.now() + window.__days * 864e5; } };
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
  const ready = () => page.waitForFunction(() => typeof S !== 'undefined' && S.db.length > 0 && _device.id && (Object.keys(_chapters).length || true));
  await page.goto(url); await ready(); await page.waitForTimeout(700);
  return { ctx, page, run: (f, a) => page.evaluate(f, a), reload: async () => { await page.reload(); await ready(); await page.waitForTimeout(700); },
    day: async d => { await page.evaluate(n => { window.__days = n; sessionStorage.setItem('giorni', n); }, d); } };
}
/* Risponde alle domande del quiz aperto: right(i) dice se rispondere giusto */
const answer = (d, n, right) => d.run(([count, pattern]) => {
  for (let k = 0; k < count; k++) {
    const q = S.quiz.questions[S.quiz.idx], ok = q._opts.findIndex(o => o.isCorrect);
    document.querySelectorAll('.option-btn')[pattern[k] ? ok : (ok + 1) % q._opts.length].click();
    if (k < count - 1) nextQuestion();
  }
}, [n, Array.from({ length: n }, (_, i) => right(i))]);
const totals = d => d.run(() => ({ stats: S.stats[S.db[0].materia], seen: S.seen.size, sessions: S.sessions.length, log: _log.length, wrong: Object.keys(S.wrong).sort() }));

let passed = 0;
async function prova(name, fn) {
  try { await fn(); passed++; console.log('OK   ' + name); }
  catch (e) { console.error('ERRORE  ' + name + '\n' + e.stack); process.exitCode = 1; }
}

const pc = await device(), pad = await device({ touch: true });
const total = await pc.run(() => S.db.length);

await prova('database: una sola risposta giusta e nessun capitolo mancante', async () => {
  const r = await pc.run(() => ({
    keys: S.db.filter(q => prepareQuestions([q], true, true)[0]._opts.filter(o => o.isCorrect).length !== 1).length,
    chapters: S.db.filter(q => hasChapters(q.materia) && !chapterOf(q.id_domanda, q.materia)).map(q => q.id_domanda),
  }));
  assert.equal(r.keys, 0); assert.deepEqual(r.chapters, []); assert.ok(total >= 600);
});
await prova('filtro per capitolo in Avvia Quiz', async () => {
  await pc.page.click('.bnav-btn[data-panel="setup"]');
  await pc.page.click('#setupChapters summary');
  await pc.page.locator('#setupChapters .chap-row').nth(8).click();
  await pc.page.locator('#setupChapters .chap-row').nth(9).click();
  await pc.run(() => { el('qtySlider').value = 10; el('qtySlider').dispatchEvent(new Event('input')); });
  await pc.page.click('#btnStartQuiz');
  const labels = await pc.run(() => [...new Set(S.quiz.questions.map(q => chapterOf(q._id, q.materia).label))].sort());
  assert.ok(labels.every(l => ['Cap. 9', 'Cap. 10'].includes(l)), labels.join());
});
await prova('quiz in sospeso: si riprende identico dopo la chiusura', async () => {
  await answer(pc, 4, i => i % 2);
  const state = () => pc.run(() => JSON.stringify([S.quiz.idx, S.quiz.questions.map(q => [q._id, q._opts.map(o => o.text)]), S.quiz.answers.map(a => a.chosen)]));
  const before = await state();
  await pc.page.waitForTimeout(300); await pc.reload();
  await pc.page.click('[data-resume="go"]');
  assert.equal(await state(), before);
});
await prova('solo le domande con risposta diventano «viste»', async () => {
  await pc.run(() => endQuiz());
  const r = await totals(pc);
  assert.equal(r.seen, 4); assert.equal(r.stats.total, 4); assert.equal(r.log, 4);
  assert.equal(await pc.run(() => Object.keys(S.spaced).length), 4);
});
await prova('risultati: capitoli da ripassare ed errori in cima', async () => {
  const r = await pc.run(() => ({ rows: document.querySelectorAll('#resSubjects [data-chapter]').length, first: document.querySelector('#reviewList .review-item').className }));
  assert.ok(r.rows >= 1); assert.match(r.first, /ri-wrong/);
});
await prova('un errore esce solo dopo due risposte giuste in giorni diversi', async () => {
  const id = await pc.run(() => Object.keys(S.wrong)[0]);
  const fix = () => pc.run(x => { launchQuiz(S.db.filter(q => String(q.id_domanda) === x), true, true, false, false); }, id).then(() => answer(pc, 1, () => 1)).then(() => pc.run(() => endQuiz()));
  const still = () => pc.run(x => !!S.wrong[x], id);
  await fix(); assert.equal(await still(), true, 'uscita dopo una sola risposta');
  await fix(); assert.equal(await still(), true, 'uscita dopo due risposte nello stesso giorno');
  await pc.day(1); await fix(); assert.equal(await still(), false, 'non è uscita il giorno dopo');
});
await prova('simulazione: domande divise tra i capitoli', async () => {
  await pc.run(() => { _chapSel.setup.clear(); startExamSimulation(); });
  const r = await pc.run(() => { const n = {}; S.quiz.questions.forEach(q => { const k = chapterOf(q._id, q.materia).key; n[k] = (n[k] || 0) + 1; }); return { len: S.quiz.questions.length, uniq: new Set(S.quiz.questions.map(q => q._id)).size, chapters: Object.keys(n).length, max: Math.max(...Object.values(n)) }; });
  assert.equal(r.len, 30); assert.equal(r.uniq, 30); assert.ok(r.chapters >= 14, `capitoli: ${r.chapters}`); assert.ok(r.max <= 5);
});
await prova('adattivo: punta sui capitoli deboli', async () => {
  // Prova d'esame: tutto giusto tranne il capitolo 16
  const plan = await pc.run(() => S.quiz.questions.map(q => chapterOf(q._id, q.materia).label !== 'Cap. 16'));
  await answer(pc, 30, i => plan[i]); await pc.run(() => endQuiz());
  const weak = await pc.run(() => { navigateTo('setup'); el('qtySlider').value = 20; startAdaptiveQuiz(); const c = {}; S.quiz.questions.forEach(q => { const l = chapterOf(q._id, q.materia).label; c[l] = (c[l] || 0) + 1; }); return { n: S.quiz.questions.length, top: Object.entries(c).sort((a, b) => b[1] - a[1])[0][0] }; });
  assert.equal(weak.n, 20); assert.equal(weak.top, 'Cap. 16');
  await pc.run(() => suspendQuiz());
});
await prova('proiezione: fascia larga con pochi dati, più stretta con molti', async () => {
  const p = await pc.run(() => { const r = calcExamScore30(), x = computeExamProjection(); return { v: r.voto, c: r.coverage, lo: x.p10, hi: x.p90, seen: S.seen.size / S.db.length }; });
  assert.ok(p.v > 0 && p.v <= 30); assert.ok(Math.abs(p.c - p.seen) < 1e-9); assert.ok(p.hi - p.lo >= 4);
});
await prova('registro e statistiche coincidono', async () => {
  const ok = await pc.run(() => { const r = rebuildFromRegistro(), s = S.db[0].materia; return JSON.stringify([r.stats[s].total, r.stats[s].correct, r.stats[s].wrong]) === JSON.stringify([S.stats[s].total, S.stats[s].correct, S.stats[s].wrong]); });
  assert.ok(ok);
});
await prova('unione dei progressi: somma esatta, ripetibile, uguale nei due versi', async () => {
  await pad.run(() => startExamSimulation()); await answer(pad, 30, i => i % 3); await pad.run(() => { saveNoteForQuestion(S.quiz.questions[0]._id, 'nota da iPad'); endQuiz(); });
  const a = await totals(pc), b = await totals(pad);
  const fromPc = await pc.run(() => JSON.stringify(buildProfileData())), fromPad = await pad.run(() => JSON.stringify(buildProfileData()));
  await pc.run(p => mergeProgress(JSON.parse(p)), fromPad);
  const m = await totals(pc);
  assert.equal(m.stats.total, a.stats.total + b.stats.total); assert.equal(m.stats.correct, a.stats.correct + b.stats.correct);
  assert.equal(m.log, a.log + b.log); assert.equal(m.sessions, a.sessions + b.sessions);
  await pc.run(p => mergeProgress(JSON.parse(p)), fromPad);
  assert.deepEqual(await totals(pc), m, 'la seconda unione ha cambiato i conteggi');
  await pad.run(p => mergeProgress(JSON.parse(p)), fromPc);
  assert.deepEqual(await totals(pad), m, 'i due dispositivi non coincidono');
  await pad.run(p => mergeProgress(JSON.parse(p)), await pc.run(() => JSON.stringify(buildProfileData())));
  assert.deepEqual(await totals(pad), m);
  assert.ok(await pc.run(() => Object.values(S.notes).some(n => n.includes('nota da iPad'))));
});
await prova('unione di tre dispositivi: stesso totale in qualsiasi ordine', async () => {
  const [a, b, c] = [await device(), await device(), await device()];
  for (const [d, n] of [[a, 30], [b, 20], [c, 10]]) { await d.run(() => startExamSimulation()); await answer(d, n, i => i % 2); await d.run(() => endQuiz()); }
  const file = d => d.run(() => JSON.stringify(buildProfileData()));
  const add = (d, f) => d.run(p => mergeProgress(JSON.parse(p)), f);
  const [fa, fb, fc] = [await file(a), await file(b), await file(c)];
  await add(b, fc);
  await add(a, await file(b)); await add(a, fc); // il telefono arriva due volte: dentro il file di b e da solo
  await add(c, fb); await add(c, fa); await add(b, await file(c));
  const t = await totals(a);
  assert.equal(t.stats.total, 60); assert.equal(t.sessions, 3);
  assert.deepEqual(await totals(b), t); assert.deepEqual(await totals(c), t);
  for (const d of [a, b, c]) await d.ctx.close();
});
await prova('unione dopo una copia: lo storico in comune non raddoppia', async () => {
  const one = await device(), two = await device();
  // Storico precedente al registro, poi copiato sull'altro dispositivo con «Importa»
  await one.run(() => startExamSimulation()); await answer(one, 30, i => i % 2); await one.run(() => endQuiz());
  const old = await one.run(() => { const p = buildProfileData(); delete p.registro; delete p.basi; delete p.dispositivo; return JSON.stringify(p); });
  for (const d of [one, two]) await d.run(p => { applyProfile(JSON.parse(p)); }, old);
  await two.day(1);
  await two.run(() => startExamSimulation()); await answer(two, 30, () => 1); await two.run(() => endQuiz());
  await one.run(p => mergeProgress(JSON.parse(p)), await two.run(() => JSON.stringify(buildProfileData())));
  const t = await totals(one);
  assert.equal(t.stats.total, 60); assert.equal(t.sessions, 2);
  await two.run(p => mergeProgress(JSON.parse(p)), await one.run(() => JSON.stringify(buildProfileData())));
  assert.equal((await totals(two)).stats.total, 60);
  await one.ctx.close(); await two.ctx.close();
});
await prova('quiz chiuso a metà: le domande mancanti contano come senza risposta', async () => {
  const d = await device();
  await d.run(() => startExamSimulation()); await answer(d, 12, () => 1); await d.run(() => endQuiz());
  const r = await d.run(() => ({ omitted: S.sessions.at(-1).omitted, perfect: S.badges.has('perfect'), listed: S.omitted.size, text: el('resSub').textContent }));
  assert.equal(r.omitted, 18); assert.equal(r.perfect, false); assert.equal(r.listed, 0, 'le domande mai lette non vanno tra le omesse');
  assert.match(r.text, /12 giuste, 0 sbagliate, 18 senza risposta/);
  // Obiettivo del giorno: 12 risposte, non 30; un quiz lasciato a metà conta per quelle date
  assert.equal(await d.run(() => answersByDay().get(_ymd(new Date()))), 12);
  await d.run(() => startExamSimulation()); await answer(d, 5, () => 1); await d.run(() => suspendQuiz());
  assert.equal(await d.run(() => answersByDay().get(_ymd(new Date()))), 17);
  // Chiuso senza rispondere: nessuna sessione vuota
  await d.run(() => { dropSuspendedQuiz(); startExamSimulation(); endQuiz(); });
  assert.equal(await d.run(() => S.sessions.length), 1);
  await d.ctx.close();
});
await prova('quiz sugli errori, traguardi e contatori', async () => {
  const d = await device();
  await d.run(() => startExamSimulation()); await answer(d, 30, i => i >= 12); await d.run(() => endQuiz());
  await d.page.click('.bnav-btn[data-panel="errors"]'); await d.page.click('#btnStartErrorsQuiz');
  assert.equal(await d.run(() => S.quiz.questions.length), 12);
  await d.run(() => { for (let i = 0; i < 10; i++) { goToQ(i); toggleFlag(); } goToQ(0); });
  await answer(d, 12, () => 1); await d.run(() => endQuiz());
  const r = await d.run(() => ({ type: S.sessions.at(-1).type, flags: S.sessions.at(-1).flagsCount, b: ['redemption', 'anxious'].map(x => S.badges.has(x)), wrong: Object.keys(S.wrong).length }));
  assert.deepEqual(r, { type: 'wrong', flags: 10, b: [true, true], wrong: 12 });
  // Stesso giorno: le conferme non valgono, il quiz non riparte. Il giorno dopo sì
  await d.page.click('.bnav-btn[data-panel="errors"]'); await d.page.click('#btnStartErrorsQuiz');
  assert.equal(await d.run(() => S.quiz.active), false);
  await d.day(1); await d.page.click('#btnStartErrorsQuiz'); await answer(d, 12, () => 1); await d.run(() => endQuiz());
  assert.deepEqual(await d.run(() => [Object.keys(S.wrong).length, S.stats.totalErrorsCleared]), [0, 12]);
  await d.ctx.close();
});
await prova('finestre: Esc le chiude e i tasti non toccano il quiz sotto', async () => {
  await pad.run(() => { startExamSimulation(); });
  await pad.page.click('#btnTerminate');
  assert.equal(await pad.run(() => el('modalConfirm').open), true);
  await pad.page.keyboard.press('a'); assert.equal(await pad.run(() => S.answered), false);
  await pad.page.keyboard.press('Escape');
  assert.deepEqual(await pad.run(() => [el('modalConfirm').open, S.quiz.active]), [false, true]);
  await pad.run(() => suspendQuiz());
});
await prova('Ripasso: ogni gesto gira la carta una volta', async () => {
  await pad.run(() => navigateTo('flashcard')); await pad.page.click('#btnStartFlash');
  const side = () => pad.run(() => [el('fcFlipWrap').classList.contains('flipped'), !el('fcFeedbackRow').classList.contains('hidden')]);
  await pad.page.click('#fcFlipWrap'); assert.deepEqual(await side(), [true, true]);
  await pad.page.keyboard.press('Space'); assert.deepEqual(await side(), [false, false]);
  await pad.page.keyboard.press('Space'); assert.deepEqual(await side(), [true, true]);
  assert.equal(await pad.run(() => S.stats.fcFlips), 2);
  await pad.page.click('#btnFcExit');
});
await prova('gesti: scorrimento, doppio tocco e nessuna risposta per sbaglio', async () => {
  await pad.run(() => { startExamSimulation(); });
  const swipe = (sel, dx) => pad.run(([q, d]) => {
    const n = document.querySelector(q), r = n.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const fire = (type, X) => { const t = new Touch({ identifier: 1, target: n, clientX: X, clientY: y }); const end = type === 'touchend';
      n.dispatchEvent(new PointerEvent(end ? 'pointerup' : 'pointerdown', { bubbles: true, pointerType: 'touch', clientX: X, clientY: y }));
      n.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: end ? [] : [t], changedTouches: [t] })); };
    fire('touchstart', x); fire('touchend', x + d);
  }, [sel, dx]);
  const idx = () => pad.run(() => S.quiz.idx);
  await swipe('.option-btn', -150); assert.equal(await idx(), 1); assert.equal(await pad.run(() => S.quiz.answers[0].chosen), null, 'lo scorrimento ha risposto');
  await swipe('#questionText', 150); assert.equal(await idx(), 0);
  await swipe('#questionText', 0); await swipe('#questionText', 0); assert.equal(await pad.run(() => S.quiz.answers[0].flagged), true);
  await pad.run(() => goToQ(29)); await swipe('#questionText', -150); assert.deepEqual(await pad.run(() => [S.quiz.idx, S.quiz.active]), [29, true]);
  await pad.page.locator('.option-btn').first().tap(); await pad.page.waitForTimeout(200); assert.equal(await pad.run(() => S.answered), true);
  await pad.run(() => { suspendQuiz(); dropSuspendedQuiz(); });
});
await prova('avvisi: uno alla volta, si chiudono con un tocco, traguardi a fine quiz', async () => {
  await pad.run(() => { _notices.length = 0; _closeNotice(); startExamSimulation(); });
  await pad.page.waitForTimeout(500);
  await pad.run(() => { _notices.length = 0; _closeNotice(); });
  await pad.page.waitForTimeout(400);
  await pad.run(() => { showBadgePopup(BADGES[0]); showBadgePopup(BADGES[1]); toast('uno', 'warning', 9000); toast('due'); toast('due'); });
  const shown = () => pad.run(() => [...document.querySelectorAll('.toast')].map(t => t.textContent.trim()));
  assert.deepEqual(await shown(), ['uno']);
  assert.ok(await pad.run(() => document.querySelector('.toast').getBoundingClientRect().bottom <= el('questionCard').getBoundingClientRect().top), 'avviso sopra la domanda');
  await pad.page.locator('.toast').tap(); await pad.page.waitForTimeout(400); assert.deepEqual(await shown(), ['due']);
  await pad.page.locator('.toast').tap(); await pad.page.waitForTimeout(400); assert.deepEqual(await shown(), []);
  await pad.run(() => { suspendQuiz(); dropSuspendedQuiz(); _doNavigate('dashboard'); });
  assert.match((await shown())[0], /^2 traguardi sbloccati/);
  await pad.page.locator('.toast').tap(); await pad.page.waitForTimeout(400); assert.deepEqual(await shown(), []);
});
await prova('toccare fuori dalla mappa la chiude senza rispondere', async () => {
  await pad.run(() => { startExamSimulation(); _notices.length = 0; _closeNotice(); toggleQuizMap(true); });
  await pad.page.waitForTimeout(500);
  const last = pad.page.locator('.option-btn').last();
  await last.tap({ force: true }); await pad.page.waitForTimeout(500);
  assert.deepEqual(await pad.run(() => [el('quizMap').hidden, S.answered]), [true, false]);
  await last.tap(); await pad.page.waitForTimeout(200); assert.equal(await pad.run(() => S.answered), true);
  await pad.run(() => { suspendQuiz(); dropSuspendedQuiz(); });
});
await prova('domande: arrivano solo dal server e tornano dopo «Cancella tutto»', async () => {
  const d = await device();
  assert.equal(await d.run(() => document.querySelectorAll('#fileInput, #btnAddMore, #btnClearDb').length), 0);
  await d.run(() => { resetAll(); el('btnConfirmOk').click(); });
  await d.page.waitForFunction(() => S.db.length === 600, null, { timeout: 8000 });
  assert.equal(await d.run(() => S.stats['BIOLOGIA APPLICATA E GENETICA']?.total || 0), 0);
  await d.run(() => { S.db = []; updateUploadUI(); refreshDashboard(); });
  await d.page.locator('#btnReloadQuestions').click();
  await d.page.waitForFunction(() => S.db.length === 600, null, { timeout: 8000 });
  await d.ctx.close();
});
await prova('dispensa: ogni domanda mostra il paragrafo, ovunque si riveda', async () => {
  const d = await device({ touch: true });
  const holes = await d.run(() => S.db.filter(q => !handoutRefHTML(q.id_domanda, q.materia)).map(q => q.id_domanda));
  assert.deepEqual(holes, []);
  await d.run(() => { launchQuiz(S.db.filter(q => /^BIOLOGIA.*__127$/.test(q.id_domanda)), false, false, false, false); });
  assert.equal(await d.page.locator('#ddRefBlock .hand-ref').count(), 0, 'il paragrafo compare prima della risposta');
  await answer(d, 1, () => 0); await d.run(() => toggleFlag());
  const want = /Par\. 8\.16.*ubiquitina-proteasoma[\s\S]*121/;
  assert.match(await d.page.locator('#ddRefBlock').innerText(), want);
  await d.run(() => endQuiz());
  assert.match(await d.run(() => el('resSubjects').textContent), /Par\. 8\.16 \(pag\. 121\)/);
  assert.match(await d.run(() => document.querySelector('#reviewList .hand-ref').textContent), want);
  for (const p of ['errors', 'flagged']) { await d.run(x => navigateTo(x), p); assert.match(await d.run(x => document.querySelector(`#panel-${x} .hand-ref`).textContent, p), want); }
  await d.ctx.close();
});
await prova('tastiera: «Salva nota» resta visibile e le barre si mettono via', async () => {
  const d = await device({ touch: true });
  await d.page.setViewportSize({ width: 390, height: 844 });
  // Come su iPhone: la tastiera restringe e sposta solo la parte visibile, non la pagina
  await d.run(() => {
    const vv = new EventTarget(); let open = false;
    Object.defineProperties(vv, { height: { get: () => open ? 454 : innerHeight }, offsetTop: { get: () => open ? 300 : 0 }, scale: { get: () => 1 } });
    window.__keyboard = v => { open = v; for (const n of ['resize', 'scroll']) window.visualViewport.dispatchEvent(new Event(n)); };
    for (const n of ['height', 'offsetTop']) Object.defineProperty(window.visualViewport, n, { get: () => vv[n], configurable: true });
    startExamSimulation();
  });
  await answer(d, 1, () => 0);
  await d.run(() => setNotesOpen(true)); await d.page.waitForTimeout(100);
  await d.run(() => __keyboard(true)); await d.page.waitForTimeout(150);
  await d.page.keyboard.type('prima riga'); for (let i = 0; i < 20; i++) { await d.page.keyboard.press('Enter'); await d.page.keyboard.type('riga ' + i); }
  const r = await d.run(() => { const b = el('btnSaveNote').getBoundingClientRect(), t = document.querySelector('#ddNotes .nc-tools').getBoundingClientRect();
    return { top: t.top, bottom: b.bottom, bar: getComputedStyle(document.querySelector('.quiz-nav')).display }; });
  assert.ok(r.top >= 300 && r.bottom <= 754, JSON.stringify(r)); assert.equal(r.bar, 'none');
  await d.page.locator('#btnSaveNote').tap(); await d.run(() => __keyboard(false)); await d.page.waitForTimeout(150);
  const after = await d.run(() => ({ open: document.documentElement.classList.contains('kb-open'), bar: getComputedStyle(document.querySelector('.quiz-nav')).display, note: Object.values(S.notes)[0] }));
  assert.equal(after.open, false); assert.equal(after.bar, 'flex');
  assert.match(await d.run(() => el('ddNotesPreview').textContent), /^prima riga riga 0 riga 1 /);
  assert.match(after.note, /prima riga<p>riga 0<\/p><p>riga 1<\/p>/, 'gli «a capo» della nota si perdono');
  await d.ctx.close();
});
await prova('nota lunga sul PC: testo e «Salva nota» restano sopra la barra', async () => {
  const d = await device({ touch: false });
  await d.run(() => { startExamSimulation(); }); await answer(d, 1, () => 0);
  await d.run(() => setNotesOpen(true)); await d.page.locator('#ddNotes .nc-editor').click();
  for (let i = 0; i < 40; i++) { await d.page.keyboard.type('riga ' + i); await d.page.keyboard.press('Enter'); }
  const r = await d.run(() => ({ save: el('btnSaveNote').getBoundingClientRect().bottom, bar: document.querySelector('.quiz-nav').getBoundingClientRect().top,
    caret: getSelection().getRangeAt(0).startContainer.getBoundingClientRect?.().bottom ?? 0 }));
  assert.ok(r.save <= r.bar && r.caret <= r.bar, JSON.stringify(r));
  await d.ctx.close();
});
await prova('nota salvata in Segnate: la scheda resta aperta anche se la domanda è tra gli Errori', async () => {
  const d = await device({ touch: true });
  await d.run(() => { startExamSimulation(); }); await answer(d, 1, () => 0);
  await d.run(() => { toggleFlag(); endQuiz(); navigateTo('errors'); navigateTo('flagged'); document.querySelector('#panel-flagged .flagged-card-head').click(); });
  await d.run(() => { const e = document.querySelector('#panel-flagged .nc-editor'); e.innerHTML = 'nota'; document.querySelector('#panel-flagged .note-save-btn').click(); });
  assert.equal(await d.run(() => document.querySelectorAll('#panel-flagged .fl-open').length), 1);
  await d.ctx.close();
});
await prova('dieci temi: testi e tessere leggibili', async () => {
  const bad = await pc.run(() => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const lum = v => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = v; ctx.fillRect(0, 0, 1, 1); const f = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
    const out = [], probe = document.body.appendChild(document.createElement('i'));
    for (const p of ['graphite', 'blue', 'ink', 'forest', 'terracotta']) for (const t of ['light', 'dark']) {
      applyTheme(t); setPalette(p);
      const v = n => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
      const need = (a, b, min) => { const r = ratio(a.startsWith('--') ? v(a) : a, v(b)); if (r < min) out.push(`${p} ${t}: ${a} su ${b} ${r.toFixed(2)}`); };
      for (const x of ['--txt-0', '--txt-1', '--txt-2', '--txt-3', '--accent', '--red', '--green', '--amber']) { need(x, '--bg-card', 4.5); need(x, '--bg-body', 4.5); }
      need('--on-primary', '--primary', 4.5);
      for (const x of ['blue', 'green', 'orange', 'red', 'purple', 'cyan', 'gold', 'pink', 'gray', 'ink']) need('#ffffff', `--tone-${x}`, 2.95);
    }
    probe.remove(); applyTheme('light'); setPalette('graphite');
    return out;
  });
  assert.deepEqual(bad, []);
});
await prova('sessione da 10 minuti', async () => {
  await pad.run(() => { navigateTo('dashboard'); startShortSession(); });
  const n = await pad.run(() => S.quiz.questions.length); assert.ok(n >= 8 && n <= 24);
  await pad.run(() => suspendQuiz());
});
await prova('tutte le schermate si aprono, chiaro e scuro', async () => {
  for (const d of [pc, pad]) for (const t of ['light', 'dark']) for (const p of ['dashboard', 'setup', 'stats', 'goals', 'errors', 'flagged', 'omitted', 'flashcard']) {
    const wide = await d.run(([theme, panel]) => { document.documentElement.setAttribute('data-theme', theme); S.quiz.active = false; navigateTo(panel); return el('contentHost').scrollWidth - el('contentHost').clientWidth; }, [t, p]);
    assert.ok(wide <= 1, `${p}: contenuto più largo dello schermo di ${wide} px`);
  }
});
await prova('funziona senza rete', async () => {
  await pad.page.waitForFunction(() => navigator.serviceWorker?.controller || navigator.serviceWorker?.ready.then(() => true));
  await pad.reload(); await pad.page.waitForTimeout(1500);
  await pad.ctx.setOffline(true); await pad.reload();
  assert.equal(await pad.run(() => S.db.length), total); assert.ok(await pad.run(() => Object.keys(_chapters).length > 0));
  await pad.ctx.setOffline(false);
});
await prova('un file perso dalla rete non blocca l’app', async () => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage();
  const url = `http://localhost:${server.address().port}/`;
  guasto = { file: '16-capitoli.js', volte: 1 };
  await page.goto(url);
  await page.waitForFunction(() => typeof S !== 'undefined' && S.db.length && typeof chapterOf === 'function' && Object.keys(_chapters).length);
  assert.equal(guasto.volte, 0);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('arenaRicarica')), null);
  // Se il file manca sempre, si ferma dopo due tentativi
  guasto = { file: '16-capitoli.js', volte: 99 };
  await page.reload(); await page.waitForTimeout(4500);
  assert.equal(99 - guasto.volte, 3); guasto = null;
  await ctx.close();
});
await prova('nessun errore nella console', async () => {
  const real = problems.filter(p => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(p));
  assert.deepEqual(real, []);
});

console.log(`\n${passed} prove superate`);
await browser.close(); server.close();
