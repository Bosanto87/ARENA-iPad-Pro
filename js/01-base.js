/* ══════════════════════════════════════════════════════════════
   ARENA — Piattaforma quiz e simulazioni d'esame — script.js v3.0
   Offline-First | No dependencies
══════════════════════════════════════════════════════════════ */
'use strict';

/* ── Libreria icone SVG inline (nessuna dipendenza esterna) ── */
/* Icone Phosphor (MIT), disegnate da icone.css: il nome è quello di Phosphor, con «-fill»
   per la versione piena. Per aggiungerne una: usarla nel codice, poi strumenti/icone.mjs. */
const _si = (name, size = 14) =>
  `<svg class="ic ic-${name}" width="${size}" height="${size}" aria-hidden="true"></svg>`;

/* ── CONSTANTS ───────────────────────────────────────────────── */
/* Materie dinamiche: estratte dal campo "materia" delle domande caricate
   (syncDynamicSubjects). Sono mutate in place, mai riassegnate, così ogni
   riferimento esistente nel codice resta valido dopo un nuovo caricamento. */
const SUBJECTS   = [];
const SUBJ_COLOR = {};
const SUBJ_SHORT = {};
const SUBJ_ICON  = {};
const DEFAULT_SUBJECT = 'Generale';
/* Tinte delle materie: definite in style.css per ogni palette, in chiaro e in scuro.
   Verde, rosso e ambra restano riservati a giusto, sbagliato e attenzione. */
const PALETTE_COLORS = Array.from({ length: 8 }, (_, i) => `var(--s${i + 1})`);
/* Piano di studi supportato: SOLO queste materie hanno una card in dashboard,
   e solo quando il loro database JSON è stato caricato. [nome ufficiale, etichetta breve, icona] */
const CURRICULUM = [
  { year: 1, subjects: [
    ['ANATOMIA UMANA CON ELEMENTI DI ISTOLOGIA',      'Anatomia',             'bone'],
    ['BIOLOGIA APPLICATA E GENETICA',                 'Biologia',             'dna'],
    ['FISIOLOGIA UMANA E BIOCHIMICA',                 'Fisiologia',           'heartbeat'],
    ['INFERMIERISTICA GENERALE E CLINICA',            'Inf. generale',        'stethoscope'],
    ['MICROBIOLOGIA CLINICA E PATOLOGIA GENERALE',    'Microbiologia',        'microscope'],
    ['PSICOLOGIA GENERALE',                           'Psicologia',           'chat-circle-dots'],
    ['INFORMATIZZAZIONE DELLA DOCUMENTAZIONE SANITARIA', 'Informatizzazione',  'laptop'],
  ]},
  { year: 2, subjects: [
    ['INFERMIERISTICA DELLA PREVENZIONE E DELLE EVIDENZE', 'Inf. prevenzione', 'shield-check'],
    ["INFERMIERISTICA MEDICA, DI FAMIGLIA E PROSSIMITA'",  'Inf. medica',      'house-line'],
    ['MEDICINA INTERNA, GASTROENTEROLOGIA E FARMACOLOGIA', 'Medicina interna', 'pill'],
    ['MEDICINA PERIOPERATORIA ED EMERGENZE MEDICO-CHIRURGICHE', 'Perioperatoria', 'first-aid-kit'],
    ['NEUROLOGIA, CARDIOLOGIA E RADIOLOGIA',          'Neuro-cardio',         'brain'],
  ]},
  { year: 3, subjects: [
    ['ECONOMIA AZIENDALE E PSICOLOGIA CLINICA',       'Economia',             'chart-line-up'],
    ['INFERMIERISTICA IN AREA MATERNO-INFANTILE',     'Materno-infantile',    'baby'],
    ["INFERMIERISTICA IN ONCOLOGIA, NELLA CRONICITA' E CURE PALLIATIVE", 'Oncologia', 'hand-heart'],
    ['INFERMIERISTICA PEDIATRICA E IN AREA CRITICA',  'Pediatria e critica',  'first-aid'],
    ['MEDICINA LEGALE ED ESERCIZIO PROFESSIONALE',    'Medicina legale',      'scales'],
  ]},
];
/* Chiave di confronto tollerante: ignora maiuscole, accenti, apostrofi, trattini
   e spazi, così "Prossimità" nel JSON riconosce "PROSSIMITA'" del piano. */
const subjKey = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const CURRICULUM_INFO = {};   // nome ufficiale -> { year, short, icon, order }
const CURRICULUM_BY_KEY = {}; // chiave normalizzata -> nome ufficiale
CURRICULUM.forEach(({ year, subjects }) => subjects.forEach(([name, short, icon]) => {
  CURRICULUM_INFO[name] = { year, short, icon, order: Object.keys(CURRICULUM_INFO).length };
  CURRICULUM_BY_KEY[subjKey(name)] = name;
}));
const isCurriculumSubject = s => s in CURRICULUM_INFO;
/* I JSON scrivono le materie in maiuscolo: a schermo si leggono meglio così */
const subjName = s => s !== s.toUpperCase() ? s
  : s[0] + s.slice(1).toLowerCase().replace(/([aeiou])'(?=\s|$|,)/g, (_, v) => ({ a:'à', e:'è', i:'ì', o:'ò', u:'ù' }[v]));

const SCORE   = { correct: 1, wrong: 0, omit: 0 };
const EXAM_SIZE  = 30;   // domande della Simulazione d'Esame
const PASS_GRADE = 18;   // sufficienza in trentesimi
const QUESTION_TIME_S = 60; // tempo fisso per ogni domanda
const GAUGE_C = 2 * Math.PI * 56;   // big gauge r=56 → 351.9

/* ── Simboli matematici/scientifici per shortcode $...$ ── */
const MATH_SYMBOLS = {
  '\\rightarrow':'→','\\leftarrow':'←','\\Rightarrow':'⇒','\\Leftarrow':'⇐',
  '\\leftrightarrow':'↔','\\Leftrightarrow':'⟺','\\uparrow':'↑','\\downarrow':'↓',
  '\\alpha':'α','\\beta':'β','\\gamma':'γ','\\delta':'δ','\\epsilon':'ε',
  '\\zeta':'ζ','\\eta':'η','\\theta':'θ','\\iota':'ι','\\kappa':'κ',
  '\\lambda':'λ','\\mu':'μ','\\nu':'ν','\\xi':'ξ','\\pi':'π',
  '\\rho':'ρ','\\sigma':'σ','\\tau':'τ','\\upsilon':'υ','\\phi':'φ',
  '\\chi':'χ','\\psi':'ψ','\\omega':'ω',
  '\\Alpha':'Α','\\Beta':'Β','\\Gamma':'Γ','\\Delta':'Δ','\\Epsilon':'Ε',
  '\\Theta':'Θ','\\Lambda':'Λ','\\Pi':'Π','\\Sigma':'Σ','\\Phi':'Φ',
  '\\Psi':'Ψ','\\Omega':'Ω',
  '\\infty':'∞','\\pm':'±','\\mp':'∓','\\times':'×','\\div':'÷',
  '\\neq':'≠','\\leq':'≤','\\geq':'≥','\\approx':'≈','\\equiv':'≡',
  '\\cdot':'·','\\degree':'°','\\sum':'∑','\\int':'∫','\\sqrt':'√',
  '\\forall':'∀','\\exists':'∃','\\partial':'∂','\\nabla':'∇',
  '\\subset':'⊂','\\supset':'⊃','\\cup':'∪','\\cap':'∩',
  '\\in':'∈','\\notin':'∉','\\emptyset':'∅',
  '\\to':'→','\\gets':'←','\\implies':'⟹','\\iff':'⟺',
  '\\ldots':'…','\\circ':'∘','\\bullet':'•',
};

const LS = {
  db:'sim_db', stats:'sim_stats', sessions:'sim_sessions',
  wrong:'sim_wrong', flagged:'sim_flagged', omitted:'sim_omitted', seen:'sim_seen',
  badges:'sim_badges', streak:'sim_streak',
  notes:'sim_notes', spaced:'sim_spaced', speed:'sim_speed', reviewLog:'sim_reviewlog', errorCooc:'sim_errorcooc', dailyShown:'sim_dailyshown', seenAt:'sim_seenat', calibrationLog:'sim_calibrationlog',
  subjMeta:'sim_subjmeta'
};

/* Traguardi: ogni voce ha una categoria (group) usata dal tab Obiettivi */
const BADGE_GROUP_ORDER = ['Esami','Costanza','Volume','Serie','Precisione','Padronanza','Strumenti','Ritmo e orari','Leggendari'];
const BADGES =[
  {id:'first', icon:'flag-checkered', name:'Prima volta', desc:'Completa il tuo primo quiz', group:'Costanza'},
  {id:'sessions5', icon:'calendar-check', name:'Costante', desc:'Completa 5 sessioni', group:'Costanza'},
  {id:'sessions20', icon:'calendar-star', name:'Disciplinato', desc:'Completa 20 sessioni', group:'Costanza'},
  {id:'sessions50', icon:'bank', name:'Veterano', desc:'Completa 50 sessioni', group:'Costanza'},
  {id:'weekFire', icon:'fire', name:'Settimana di fuoco', desc:'7 giorni di quiz di fila', group:'Costanza'},
  {id:'sundayNerd', icon:'eyeglasses', name:'Secchione domenicale', desc:'3 sessioni in una domenica', group:'Costanza'},
  {id:'q100', icon:'book-open', name:'Studioso', desc:'100 domande svolte', group:'Volume'},
  {id:'q500', icon:'person-simple-run', name:'Maratoneta', desc:'500 domande svolte', group:'Volume'},
  {id:'q1000', icon:'graduation-cap', name:'Laureando', desc:'1000 domande svolte', group:'Volume'},
  {id:'q2500', icon:'microscope', name:'Ricercatore', desc:'2500 domande svolte', group:'Volume'},
  {id:'q5000', icon:'scroll', name:'Accademico', desc:'5000 domande svolte', group:'Volume'},
  {id:'q10000', icon:'rocket-launch', name:'Astronauta', desc:'10.000 domande svolte', group:'Volume'},
  {id:'marathon100', icon:'medal', name:'Centesimo', desc:'Una sessione da 100 domande', group:'Volume'},
  {id:'seen500', icon:'eye', name:'Esploratore', desc:'500 domande diverse viste', group:'Volume'},
  {id:'seen2000', icon:'binoculars', name:'Enciclopedico', desc:'2000 domande diverse viste', group:'Volume'},
  {id:'halfway', icon:'circle-half', name:'A metà dell’opera', desc:'Vista metà delle domande', group:'Volume'},
  {id:'completionist', icon:'trophy', name:'Completista', desc:'Viste tutte le domande', group:'Volume'},
  {id:'dayMarathon', icon:'lightning', name:'Maratona giornaliera', desc:'100 domande svolte in un giorno', group:'Volume'},
  {id:'streak5', icon:'number-circle-five', name:'5 di fila', desc:'5 risposte giuste di fila', group:'Serie'},
  {id:'streak10', icon:'fire-simple', name:'Fuoco sacro', desc:'10 risposte giuste di fila', group:'Serie'},
  {id:'streak20', icon:'mountains', name:'Vulcano', desc:'20 risposte giuste di fila', group:'Serie'},
  {id:'streak30', icon:'crown-simple', name:'Leggenda', desc:'30 risposte giuste di fila', group:'Serie'},
  {id:'streak50', icon:'meteor', name:'Invincibile', desc:'50 risposte giuste di fila', group:'Serie'},
  {id:'perfect', icon:'seal-check', name:'Perfezione', desc:'Nessun errore in un quiz da almeno 10', group:'Precisione'},
  {id:'perfect3', icon:'sparkle', name:'Triplice grazia', desc:'3 quiz senza errori', group:'Precisione'},
  {id:'perfect10', icon:'star', name:'Dieci perfezioni', desc:'10 quiz senza errori', group:'Precisione'},
  {id:'bestScore', icon:'crown', name:'Eccellenza', desc:'Almeno 90\u202F% in un quiz da 20', group:'Precisione'},
  {id:'noOmit', icon:'target', name:'Deciso', desc:'Nessuna omessa in un quiz da 20', group:'Precisione'},
  {id:'noOmit3', icon:'crosshair', name:'Determinato', desc:'3 quiz da 20 senza omesse', group:'Precisione'},
  {id:'redemption', icon:'bandaids', name:'Redenzione', desc:'Tutte giuste in un quiz sugli errori', group:'Precisione'},
  {id:'resilient', icon:'plant', name:'Resiliente', desc:'Da meno di 30\u202F% ad almeno 70\u202F% nel quiz successivo', group:'Precisione'},
  {id:'cleaner', icon:'broom', name:'Spazzino', desc:'Svuota la lista dopo 20 errori recuperati', group:'Precisione'},
  {id:'sniper', icon:'crosshair-simple', name:'Cecchino', desc:'Nessun errore ma qualche omessa, su almeno 20', group:'Precisione'},
  {id:'amnesia', icon:'brain', name:'Amnesia', desc:'5 domande sbagliate cinque volte', group:'Precisione'},
  {id:'flagmaster', icon:'flag', name:'Esigente', desc:'30 domande segnate', group:'Strumenti'},
  {id:'anxious', icon:'smiley-nervous', name:'Ansia da test', desc:'10 domande segnate in un quiz', group:'Strumenti'},
  {id:'scholar', icon:'note-pencil', name:'Saggio', desc:'5 note personali', group:'Strumenti'},
  {id:'archivist', icon:'archive', name:'Archivista', desc:'20 note personali', group:'Strumenti'},
  {id:'adaptive', icon:'puzzle-piece', name:'Mente elastica', desc:'5 quiz adattivi', group:'Strumenti'},
  {id:'spacedHero', icon:'hourglass-medium', name:'Memoria di ferro', desc:'Un quiz di ripetizione spaziata da almeno 10', group:'Strumenti'},
  {id:'fcMaster', icon:'cards', name:'Maestro di carte', desc:'50 carte girate', group:'Strumenti'},
  {id:'chameleon', icon:'palette', name:'Camaleonte', desc:'Un quiz su 3 materie', group:'Strumenti'},
  {id:'speed', icon:'wind', name:'Fulmine', desc:'20 domande in meno di 8 minuti', group:'Ritmo e orari'},
  {id:'speedster', icon:'timer', name:'Saetta', desc:'Meno di 15 secondi a domanda', group:'Ritmo e orari'},
  {id:'earlybird', icon:'sun-horizon', name:'Mattiniero', desc:'Una sessione prima delle 8', group:'Ritmo e orari'},
  {id:'nightowl', icon:'moon-stars', name:'Nottambulo', desc:'Una sessione dopo le 23', group:'Ritmo e orari'},
  {id:'nightCreature', icon:'ghost', name:'Creatura della notte', desc:'Una sessione tra le 2 e le 5', group:'Ritmo e orari'},
  {id:'lode30', icon:'student', name:'30 e lode', desc:'Tutte giuste in una simulazione d’esame', group:'Esami'},
  {id:'passExam', icon:'check-circle', name:'Appello superato', desc:'Una simulazione con almeno 18', group:'Esami'},
  {id:'official3', icon:'clipboard-text', name:'Tre appelli', desc:'3 simulazioni superate', group:'Esami'},
  {id:'official5', icon:'exam', name:'Sessione perfetta', desc:'5 simulazioni superate', group:'Esami'},
  {id:'moduleMastery', icon:'compass', name:'Padronanza', desc:'Almeno 85\u202F% in una materia, da 30 domande in su', group:'Esami'},
  {id:'studySystematic', icon:'calendar-dots', name:'Studio sistematico', desc:'5 giorni di studio di fila', group:'Esami'},
  {id:'memoryVault', icon:'vault', name:'Memoria blindata', desc:'15 domande recuperate con la ripetizione spaziata', group:'Esami'},
  {id:'allSubjects', icon:'map-trifold', name:'Poliedrico', desc:'10 domande in ogni materia', group:'Padronanza'},
  {id:'tuttologo', icon:'diamond', name:'Tuttologo', desc:'90\u202F% in tutte le materie', group:'Padronanza'},
  {id:'librarian', icon:'books', name:'Il bibliotecario', desc:'Una nota in ogni materia', group:'Leggendari'},
  {id:'allHourHero', icon:'globe-hemisphere-west', name:'Studente 24 ore', desc:'Una sessione in ogni ora del giorno', group:'Leggendari'},
  {id:'ironLegion', icon:'shield-check', name:'Legione di ferro', desc:'100 risposte giuste di fila', group:'Leggendari'},
  {id:'skullHunter', icon:'skull', name:'Cacciatore di teschi', desc:'10 errori cronici recuperati', group:'Leggendari'},
  {id:'founder', icon:'hard-hat', name:'Fondatore', desc:'Lista errori vuota e 5 sessioni in 5 giorni', group:'Leggendari'}
];

/* Medaglia di un traguardo: icona piena sulla tinta del suo gruppo */
const BADGE_TONE = { Costanza:'orange', Volume:'blue', Serie:'red', Precisione:'green', Strumenti:'purple', 'Ritmo e orari':'cyan', Esami:'gold', Padronanza:'pink', Leggendari:'ink' };
const badgeMedal = b => `<span class="tile medal tone-${BADGE_TONE[b.group] || 'ink'}">${_si(b.icon, 20)}</span>`;

/* ── STATE ───────────────────────────────────────────────────── */
const S = {
  db: [],
  quiz: { active:false, questions:[], idx:0, answers:[], official:false, startTs:0, qStartTs:0 },
  timer: { remaining:QUESTION_TIME_S, running:false, iv:null, warned:false, enabled:true },
  stats: null,
  sessions: [],
  wrong: {},
  flagged: new Set(),
  omitted: new Set(),
  seen: new Set(), // ← corrected: was [] but used as Set everywhere
  badges: new Set(),
  streak: { cur:0, best:0 },
  answered: false,
  notes: {},
  spaced: {}, reviewLog: [], errorCooc: {}, dailyShown: { date:'', texts:[] }, seenAt: {}, calibrationLog: [],
  speed: {},
  sessionGoal: null,
  fc: { list: [], idx: 0 },
  subjMeta: {}, // materia -> indice palette stabile (colore/icona non cambiano tra un caricamento e l'altro)
};

/* ── INDEXEDDB ── */
const IDB = {
  db: null,
  init() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('SimulazioniDB', 1);
      req.onupgradeneeded = e => e.target.result.createObjectStore('store');
      req.onsuccess = async e => {
        this.db = e.target.result;
        // Migrazione automatica silenziosa da localStorage a IndexedDB
        if (localStorage.getItem('sim_stats')) {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('sim_')) {
              try { await this.set(key, JSON.parse(localStorage.getItem(key))); } catch(err) {}
            }
          }
          // Pulisce il vecchio localStorage per evitare doppia migrazione
          Object.values(LS).forEach(k => localStorage.removeItem(k));
        }
        resolve();
      };
      req.onerror = () => reject('IDB init failed');
    });
  },
  get(key) {
    return new Promise(resolve => {
      if(!this.db) return resolve(null);
      const req = this.db.transaction('store', 'readonly').objectStore('store').get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  },
  set(key, val) {
    return new Promise(resolve => {
      if(!this.db) return resolve();
      const req = this.db.transaction('store', 'readwrite').objectStore('store').put(val, key);
      req.onsuccess = () => resolve();
      req.onerror = () => { console.error('IDB Write Error'); resolve(); };
    });
  },
  clear() {
    return new Promise(resolve => {
      if(!this.db) return resolve();
      const req = this.db.transaction('store', 'readwrite').objectStore('store').clear();
      req.onsuccess = () => resolve();
    });
  }
};

const lsSet = (k, v) => IDB.set(k, v); // Funziona in background ovunque nel codice (fire-and-forget)

const blankStats = () => {
  const o={};
  SUBJECTS.forEach(s=>{ o[s]={total:0,correct:0,wrong:0}; });
  return o;
};

async function loadState() {
  S.db       = (await IDB.get(LS.db)) ||[];
  S.stats    = (await IDB.get(LS.stats)) || blankStats();
  S.sessions = (await IDB.get(LS.sessions)) ||[];
  S.wrong    = (await IDB.get(LS.wrong)) || {};
  S.flagged  = new Set(((await IDB.get(LS.flagged)) ||[]).map(String));
  S.omitted  = new Set(((await IDB.get(LS.omitted)) ||[]).map(String));
  S.seen     = new Set(((await IDB.get(LS.seen)) ||[]).map(String));
  S.badges   = new Set((await IDB.get(LS.badges)) ||[]);
  S.streak   = (await IDB.get(LS.streak)) || {cur:0,best:0};
  S.notes    = (await IDB.get(LS.notes)) || {};
  S.spaced   = (await IDB.get(LS.spaced)) || {};
  S.reviewLog = (await IDB.get(LS.reviewLog)) || [];
  S.errorCooc = (await IDB.get(LS.errorCooc)) || {};
  S.dailyShown = (await IDB.get(LS.dailyShown)) || { date:'', texts:[] };
  S.seenAt = (await IDB.get(LS.seenAt)) || {};
  S.calibrationLog = (await IDB.get(LS.calibrationLog)) || [];
  S.speed    = (await IDB.get(LS.speed)) || {};
  S.subjMeta = (await IDB.get(LS.subjMeta)) || {};

  const pruned = pruneNonCurriculum();
  if (pruned) {
    saveState();
    setTimeout(() => toast(`Domande fuori dal piano di studi rimosse: ${pruned.count} (${pruned.names.slice(0, 3).join(', ')}${pruned.names.length > 3 ? '…' : ''})`, 'info', 6000), 900);
  }
  syncDynamicSubjects();

  let needsSave = false;
  Object.keys(S.wrong).forEach(id => {
    const w = S.wrong[id];
    if (w && !('chosen' in w)) { w.chosen = ''; needsSave = true; }
  });
  if (needsSave) lsSet(LS.wrong, S.wrong);
}

function saveState() {
  lsSet(LS.db, S.db); // Nessun problema di QuotaExceededError con IndexedDB!
  lsSet(LS.stats,S.stats); lsSet(LS.sessions,S.sessions);
  lsSet(LS.wrong,S.wrong); lsSet(LS.flagged,[...S.flagged]);
  lsSet(LS.omitted,[...S.omitted]);
  lsSet(LS.seen,[...S.seen]); lsSet(LS.badges,[...S.badges]);
  lsSet(LS.notes,S.notes); lsSet(LS.spaced,S.spaced); lsSet(LS.speed,S.speed);
  lsSet(LS.reviewLog,S.reviewLog);
  lsSet(LS.errorCooc,S.errorCooc);
  lsSet(LS.dailyShown,S.dailyShown);
  lsSet(LS.seenAt,S.seenAt);
  lsSet(LS.calibrationLog,S.calibrationLog);
  lsSet(LS.streak,S.streak);
  lsSet(LS.subjMeta,S.subjMeta);
}

/* ── MATERIE DINAMICHE ───────────────────────────────────────── */
const normSubject = raw => {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return DEFAULT_SUBJECT;
  return CURRICULUM_BY_KEY[subjKey(s)] || s;
};

function makeSubjectShort(name, taken) {
  const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
  const words = name.split(' ').filter(Boolean);
  let short = name.length <= 7 ? cap(name) : cap(words[0].slice(0, 5)) + '.';
  // Collisione (es. "Anatomia" e "Anatomia Patologica"): aggiunge le iniziali delle parole successive
  if (taken.has(short) && words.length > 1) short = cap(words[0].slice(0, 4)) + '. ' + words.slice(1).map(w => w[0].toUpperCase()).join('');
  for (let i = 2; taken.has(short); i++) short = short.replace(/ \d+$/, '') + ' ' + i;
  return short;
}

/* Ispeziona S.db, estrae le materie uniche (il campo "materia" del JSON è la
   categoria ufficiale; vuoto → "Generale") e assegna a ciascuna colore, icona
   e short-name. L'indice di palette è persistito in S.subjMeta: caricare un
   nuovo database non ricolora le materie già note. */
function syncDynamicSubjects() {
  const counts = {};
  S.db.forEach(q => {
    const s = normSubject(q.materia);
    if (q.materia !== s) q.materia = s;
    counts[s] = (counts[s] || 0) + 1;
  });
  let next = Object.values(S.subjMeta).reduce((m, i) => Math.max(m, i + 1), 0);
  // Ordine del piano di studi (1° → 3° anno); eventuali altre in coda per numerosità
  const ord = s => CURRICULUM_INFO[s]?.order ?? Infinity;
  const names = Object.keys(counts).sort((a, b) => ord(a) - ord(b) || counts[b] - counts[a] || a.localeCompare(b, 'it'));
  names.forEach(s => { if (!(s in S.subjMeta)) S.subjMeta[s] = next++; });

  SUBJECTS.length = 0;
  SUBJECTS.push(...names);
  [SUBJ_COLOR, SUBJ_SHORT, SUBJ_ICON].forEach(o => Object.keys(o).forEach(k => delete o[k]));
  const taken = new Set();
  // Le materie registrate ma non più nel DB mantengono colore/nome (sessioni storiche, errori)
  [...names, ...Object.keys(S.subjMeta).filter(s => !counts[s])].forEach(s => {
    const i = S.subjMeta[s];
    SUBJ_COLOR[s] = PALETTE_COLORS[i % PALETTE_COLORS.length];
    SUBJ_ICON[s]  = 'squares-four';
    const cur = CURRICULUM_INFO[s];
    // Materie del piano: colore/icona/etichetta fissi, indipendenti dall'ordine di caricamento
    if (cur) {
      SUBJ_COLOR[s] = PALETTE_COLORS[cur.order % PALETTE_COLORS.length];
      SUBJ_ICON[s]  = cur.icon;
    }
    SUBJ_SHORT[s] = cur ? cur.short : makeSubjectShort(s, taken);
    taken.add(SUBJ_SHORT[s]);
  });
  if (S.stats) SUBJECTS.forEach(s => { if (!S.stats[s]) S.stats[s] = { total:0, correct:0, wrong:0 }; });
  lsSet(LS.subjMeta, S.subjMeta);
  return counts;
}

/* L'app lavora solo sulle materie del piano di studi (CURRICULUM). Le domande
   con una materia fuori elenco (es. database caricati in passato) vengono tolte, insieme a errori, segnalazioni,
   omissioni e schede di ripasso che puntano a quelle domande. Le statistiche
   storiche restano. */
function pruneNonCurriculum() {
  const keep = [], dropped = new Set(), names = new Set();
  S.db.forEach(q => {
    const s = normSubject(q.materia);
    if (isCurriculumSubject(s)) keep.push(q);
    else { dropped.add(String(q.id_domanda)); names.add(s); }
  });
  if (!dropped.size) return null;
  S.db = keep;
  dropped.forEach(id => {
    delete S.wrong[id]; delete S.spaced[id];
    S.flagged.delete(id); S.omitted.delete(id);
  });
  names.forEach(s => { delete S.subjMeta[s]; });
  return { count: dropped.size, names: [...names] };
}

/* Composizione proporzionale del DB: [[materia, quota 0-1], ...] */
function getDbComposition() {
  const counts = {};
  S.db.forEach(q => { counts[q.materia] = (counts[q.materia] || 0) + 1; });
  const tot = S.db.length || 1;
  return SUBJECTS.filter(s => counts[s]).map(s => [s, counts[s] / tot]);
}

/* Ripartisce n domande tra le materie in proporzione alla quota (metodo dei
   resti più grandi): la somma è sempre esattamente n. */
function allocateProportional(n, composition) {
  const raw = composition.map(([s, w]) => ({ s, exact: n * w }));
  raw.forEach(r => { r.n = Math.floor(r.exact); });
  let left = n - raw.reduce((a, r) => a + r.n, 0);
  [...raw].sort((a, b) => (b.exact - b.n) - (a.exact - a.n)).forEach(r => { if (left > 0) { r.n++; left--; } });
  return Object.fromEntries(raw.filter(r => r.n > 0).map(r => [r.s, r.n]));
}

