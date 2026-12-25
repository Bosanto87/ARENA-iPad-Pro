/* ══════════════════════════════════════════════════════════════
   ARENA — Piattaforma quiz e simulazioni d'esame — script.js v3.0
   Offline-First | No dependencies
══════════════════════════════════════════════════════════════ */
'use strict';

/* ── Libreria icone SVG inline (nessuna dipendenza esterna) ── */
const _SVG = {
  'check-circle': '<svg class="lg lg-checked" width="16" height="16" aria-hidden="true"></svg>',
  'x-circle': '<svg class="lg lg-cancel" width="16" height="16" aria-hidden="true"></svg>',
  'warning-circle': '<svg class="lg lg-close-window" width="16" height="16" aria-hidden="true"></svg>',
  'info': '<svg class="lg lg-info" width="16" height="16" aria-hidden="true"></svg>',
  'warning': '<svg class="lg lg-info" width="16" height="16" aria-hidden="true"></svg>',
  'question': '<svg class="lg lg-about" width="16" height="16" aria-hidden="true"></svg>',
  'stack': '<svg class="lg lg-folder-invoices" width="16" height="16" aria-hidden="true"></svg>',
  'chart-bar': '<svg class="lg lg-combo-chart" width="16" height="16" aria-hidden="true"></svg>',
  'fire': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
  'exam': '<svg class="lg lg-document" width="16" height="16" aria-hidden="true"></svg>',
  'pulse': '<svg class="lg lg-combo-chart" width="16" height="16" aria-hidden="true"></svg>',
  'chart-line-up': '<svg class="lg lg-combo-chart" width="16" height="16" aria-hidden="true"></svg>',
  'lightning': '<svg class="lg lg-gemini-ai" width="16" height="16" aria-hidden="true"></svg>',
  'brain': '<svg class="lg lg-idea" width="16" height="16" aria-hidden="true"></svg>',
  'clock': '<svg class="lg lg-clock" width="16" height="16" aria-hidden="true"></svg>',
  'infinity': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4m0 0c2 2.67 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.33-6 4"/></svg>',
  'arrow-counter-clockwise': '<svg class="lg lg-restart" width="16" height="16" aria-hidden="true"></svg>',
  'check-circle-fill': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="var(--green)" stroke="none"/><path d="m8.5 12 2.5 2.5 4.5-5" stroke="#fff"/></svg>',
  'timer-fill': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="14" r="8" fill="var(--accent)" stroke="none"/><path d="M12 14l3-3" stroke="var(--on-accent,#fff)"/><path d="M10 2h4" stroke="var(--accent)"/></svg>',
  'books': '<svg class="lg lg-bookmark" width="16" height="16" aria-hidden="true"></svg>',
  'calendar-check': '<svg class="lg lg-calendar" width="16" height="16" aria-hidden="true"></svg>',
  'trophy': '<svg class="lg lg-star" width="16" height="16" aria-hidden="true"></svg>',
  'download-simple': '<svg class="lg lg-download" width="16" height="16" aria-hidden="true"></svg>',
  'flag-pennant-slash': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.53"/><path d="M7.66 2.08A6 6 0 0 1 8 2c3 0 5 2 7.33 2q2 0 3.07-.8A1 1 0 0 1 20 4v8.34"/><path d="m2 2 20 20"/><path d="M4 22V4"/></svg>',
  'minus-circle': '<svg class="lg lg-cancel-2" width="16" height="16" aria-hidden="true"></svg>',
  'trash': '<svg class="lg lg-trash" width="16" height="16" aria-hidden="true"></svg>',
  'eye-slash': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="m2 2 20 20"/></svg>',
  'eye': '<svg class="lg lg-visible" width="16" height="16" aria-hidden="true"></svg>',
  'calendar-blank': '<svg class="lg lg-calendar" width="16" height="16" aria-hidden="true"></svg>',
  'list-dashes': '<svg class="lg lg-menu" width="16" height="16" aria-hidden="true"></svg>',
  'flag-pennant': '<svg class="lg lg-bookmark-ribbon" width="16" height="16" aria-hidden="true"></svg>',
  'funnel': '<svg class="lg lg-menu" width="16" height="16" aria-hidden="true"></svg>',
  'play-circle': '<svg class="lg lg-youtube-play" width="16" height="16" aria-hidden="true"></svg>',
  'warning-diamond': '<svg class="lg lg-close-window" width="16" height="16" aria-hidden="true"></svg>',
  'cards': '<svg class="lg lg-bookmark" width="16" height="16" aria-hidden="true"></svg>',
  'x': '<svg class="lg lg-cancel" width="16" height="16" aria-hidden="true"></svg>',
  'arena': '<svg class="lg lg-checked-2" width="16" height="16" aria-hidden="true"></svg>',
};
/* Icone materia: griglia 24px, stroke uniforme 1.75, terminali arrotondati */
const _subjSvg = body => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
Object.assign(_SVG, {
  'subj-pulse':   _subjSvg('<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>'),
  'subj-scale':   _subjSvg('<path d="M12 3v18M8 21h8M5 7h14"/><path d="M5 7l-2.5 6a2.5 2.5 0 0 0 5 0z"/><path d="M19 7l-2.5 6a2.5 2.5 0 0 0 5 0z"/>'),
  'subj-brain':   _subjSvg('<path d="M9.5 4A2.5 2.5 0 0 0 7 6.5 3 3 0 0 0 4.5 11a3 3 0 0 0 1 5.3A3 3 0 0 0 9.5 20a2.5 2.5 0 0 0 2.5-2V6.5A2.5 2.5 0 0 0 9.5 4z"/><path d="M14.5 4A2.5 2.5 0 0 1 17 6.5a3 3 0 0 1 2.5 4.5 3 3 0 0 1-1 5.3A3 3 0 0 1 14.5 20a2.5 2.5 0 0 1-2.5-2"/>'),
  'subj-dna':     _subjSvg('<path d="M7 3c0 5 10 4 10 9s-10 4-10 9"/><path d="M17 3c0 5-10 4-10 9s10 4 10 9"/><path d="M8.5 7h7M8.5 17h7"/>'),
  'subj-heart':   _subjSvg('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'),
  'subj-pill':    _subjSvg('<rect x="2.8" y="8.5" width="18.4" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/>'),
  'subj-code':    _subjSvg('<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>'),
  'subj-chart':   _subjSvg('<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'),
  'subj-stetho':  _subjSvg('<path d="M5 3v5a4 4 0 0 0 8 0V3"/><path d="M9 12v2.5a5 5 0 0 0 10 0V13"/><circle cx="19" cy="11" r="2"/>'),
  'subj-chat':    _subjSvg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>'),
  'subj-micro':   _subjSvg('<path d="M9 3h4M11 3v7"/><path d="M8.5 10h5v3h-5z"/><path d="M14 17a5 5 0 0 0-3.5-4.7"/><path d="M5 21h14M8 17.5h7"/>'),
  'subj-shield':  _subjSvg('<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>'),
  'subj-home':    _subjSvg('<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>'),
  'subj-siren':   _subjSvg('<path d="M7 17v-5a5 5 0 0 1 10 0v5"/><path d="M5 17h14v3H5zM12 3v2M4.2 6.2l1.4 1.4M19.8 6.2l-1.4 1.4"/>'),
  'subj-baby':    _subjSvg('<circle cx="12" cy="12" r="8.5"/><path d="M9.5 11h.01M14.5 11h.01"/><path d="M9.8 15a3 3 0 0 0 4.4 0"/><path d="M12 3.5c1.5 1 1.5 2.5 0 3"/>'),
  'subj-ribbon':  _subjSvg('<path d="M12 3.5c2.2 0 3.5 1.7 3.5 3.6 0 2.3-1.8 4.6-3.5 7-1.7-2.4-3.5-4.7-3.5-7 0-1.9 1.3-3.6 3.5-3.6z"/><path d="M10.2 11.6L6 20.5l3-.8 1.2 2.6 3.2-7.4M13.8 11.6L18 20.5l-3-.8-1.2 2.6"/>'),
  'subj-grid':    _subjSvg('<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>'),
  'grad-cap':     _subjSvg('<path d="M2.5 9L12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3V11M21.5 9v5"/>'),
});
const _si = (name, size=14) => {
  const s = _SVG[name.replace(/^ph-/i, '')];
  if (!s) return '';
  // size override: replace width/height attrs
  return s.replace(/width="\d+"/, `width="${size}"`).replace(/height="\d+"/, `height="${size}"`);
};

/* ── CONSTANTS ───────────────────────────────────────────────── */
/* Materie dinamiche: estratte dal campo "materia" delle domande caricate
   (syncDynamicSubjects). Sono mutate in place, mai riassegnate, così ogni
   riferimento esistente nel codice resta valido dopo un nuovo caricamento. */
const SUBJECTS   = [];
const SUBJ_COLOR = {};
const SUBJ_SHORT = {};
const SUBJ_ICON  = {};
const DEFAULT_SUBJECT = 'Generale';
const PALETTE_COLORS = [
  '#4F7BFF', '#14B8A6', '#F59E0B', '#EC4899', '#8B5CF6', '#22C55E', '#F97316',
  '#06B6D4', '#EF4444', '#A855F7', '#84CC16', '#0EA5E9', '#E11D48', '#D97706',
  '#10B981', '#6366F1',
];
/* Piano di studi supportato: SOLO queste materie hanno una card in dashboard,
   e solo quando il loro database JSON è stato caricato. [nome ufficiale, etichetta breve, icona] */
const CURRICULUM = [
  { year: 1, subjects: [
    ['ANATOMIA UMANA CON ELEMENTI DI ISTOLOGIA',      'Anatomia',             'subj-heart'],
    ['BIOLOGIA APPLICATA E GENETICA',                 'Biologia',             'subj-dna'],
    ['FISIOLOGIA UMANA E BIOCHIMICA',                 'Fisiologia',           'subj-pulse'],
    ['INFERMIERISTICA GENERALE E CLINICA',            'Inf. generale',        'subj-stetho'],
    ['MICROBIOLOGIA CLINICA E PATOLOGIA GENERALE',    'Microbiologia',        'subj-micro'],
    ['PSICOLOGIA GENERALE',                           'Psicologia',           'subj-chat'],
    ['INFORMATIZZAZIONE DELLA DOCUMENTAZIONE SANITARIA', 'Informatizzazione',  'subj-code'],
  ]},
  { year: 2, subjects: [
    ['INFERMIERISTICA DELLA PREVENZIONE E DELLE EVIDENZE', 'Inf. prevenzione', 'subj-shield'],
    ["INFERMIERISTICA MEDICA, DI FAMIGLIA E PROSSIMITA'",  'Inf. medica',      'subj-home'],
    ['MEDICINA INTERNA, GASTROENTEROLOGIA E FARMACOLOGIA', 'Medicina interna', 'subj-pill'],
    ['MEDICINA PERIOPERATORIA ED EMERGENZE MEDICO-CHIRURGICHE', 'Perioperatoria', 'subj-siren'],
    ['NEUROLOGIA, CARDIOLOGIA E RADIOLOGIA',          'Neuro-cardio',         'subj-brain'],
  ]},
  { year: 3, subjects: [
    ['ECONOMIA AZIENDALE E PSICOLOGIA CLINICA',       'Economia',             'subj-chart'],
    ['INFERMIERISTICA IN AREA MATERNO-INFANTILE',     'Materno-infantile',    'subj-baby'],
    ["INFERMIERISTICA IN ONCOLOGIA, NELLA CRONICITA' E CURE PALLIATIVE", 'Oncologia', 'subj-ribbon'],
    ['INFERMIERISTICA PEDIATRICA E IN AREA CRITICA',  'Pediatria e critica',  'subj-pulse'],
    ['MEDICINA LEGALE ED ESERCIZIO PROFESSIONALE',    'Medicina legale',      'subj-scale'],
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

const PANEL_INFO = {
  dashboard: { label:'Home', icon:'subj-grid' },
  goals:     { label:'Obiettivi',      icon:'target'          },
  setup:     { label:'Avvia Quiz',     icon:'play-circle'     },
  quiz:      { label:'Quiz Arena',     icon:'arena'           },
  results:   { label:'Risultati',      icon:'chart-bar'       },
  stats:     { label:'Statistiche',    icon:'chart-line-up'   },
  errors:    { label:'Banca Errori',   icon:'warning-diamond' },
  flagged:   { label:'Contrassegnate', icon:'flag-pennant'    },
  omitted:   { label:'Domande Omesse', icon:'minus-circle'    },
  flashcard: { label:'Ripasso',        icon:'cards'           },
};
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
  {id:'first', emoji:'🎯', name:'Prima Volta', desc:'Completa il tuo primo quiz', color:'#F04F5E', group:'Costanza'},
  {id:'sessions5', emoji:'📅', name:'Costante', desc:'Completa 5 sessioni', color:'#F472B6', group:'Costanza'},
  {id:'sessions20', emoji:'🗓️', name:'Disciplinato', desc:'Completa 20 sessioni', color:'#C026D3', group:'Costanza'},
  {id:'sessions50', emoji:'🏛️', name:'Veterano', desc:'Completa 50 sessioni', color:'#7C3AED', group:'Costanza'},
  {id:'weekFire', emoji:'🔥', name:'Settimana di Fuoco', desc:'7 giorni di quiz di fila', color:'#FF4500', group:'Costanza'},
  {id:'sundayNerd', emoji:'🤓', name:'Secchione Domenicale', desc:'3 sessioni di Domenica', color:'#8B5CF6', group:'Costanza'},
  {id:'q100', emoji:'📖', name:'Studioso', desc:'100 domande risposte', color:'#60A5FA', group:'Volume'},
  {id:'q500', emoji:'🏃', name:'Maratoneta', desc:'500 domande risposte', color:'#3B82F6', group:'Volume'},
  {id:'q1000', emoji:'🎓', name:'Laureando', desc:'1000 domande risposte', color:'#2563EB', group:'Volume'},
  {id:'q2500', emoji:'🔬', name:'Ricercatore', desc:'2500 domande risposte', color:'#60A5FA', group:'Volume'},
  {id:'q5000', emoji:'📜', name:'Accademico', desc:'5000 domande risposte', color:'#1E40AF', group:'Volume'},
  {id:'q10000', emoji:'🚀', name:'Astronauta', desc:'10.000 domande risposte', color:'#818CF8', group:'Volume'},
  {id:'marathon100',emoji:'🏅', name:'Centesimo', desc:'Sessione da 100 domande', color:'#C084FC', group:'Volume'},
  {id:'seen500', emoji:'👁️', name:'Esploratore', desc:'Viste 500 domande distinte', color:'#8B5CF6', group:'Volume'},
  {id:'seen2000', emoji:'🔭', name:'Enciclopedico', desc:'Viste 2000 domande distinte', color:'#F59E0B', group:'Volume'},
  {id:'halfway', emoji:'🌓', name:'A Metà dell\'Opera', desc:'Visto il 50\u202F% del database', color:'#10B981', group:'Volume'},
  {id:'completionist',emoji:'🏆', name:'Completista', desc:'Visto il 100\u202F% del database', color:'#FFD700', group:'Volume'},
  {id:'dayMarathon',emoji:'⚡', name:'Maratona Giornaliera', desc:'100+ domande in 24h', color:'#EF4444', group:'Volume'},
  {id:'streak5', emoji:'5️⃣', name:'5 di Fila', desc:'5 corrette consecutive', color:'#FB923C', group:'Serie'},
  {id:'streak10', emoji:'🔥', name:'Fuoco Sacro', desc:'10 corrette consecutive', color:'#F97316', group:'Serie'},
  {id:'streak20', emoji:'🌋', name:'Vulcano', desc:'20 corrette consecutive', color:'#EA580C', group:'Serie'},
  {id:'streak30', emoji:'🧨', name:'Leggenda', desc:'30 corrette consecutive', color:'#FBBD23', group:'Serie'},
  {id:'streak50', emoji:'☄️', name:'Invincibile', desc:'50 corrette consecutive', color:'#EAB308', group:'Serie'},
  {id:'perfect', emoji:'💯', name:'Perfezione', desc:'Quiz (10+ dom.) senza errori', color:'#00FFA3', group:'Precisione'},
  {id:'perfect3', emoji:'✨', name:'Triplice Grazia', desc:'3 sessioni perfette', color:'#10B981', group:'Precisione'},
  {id:'perfect10', emoji:'🌟', name:'10 Perfezioni', desc:'10 sessioni perfette', color:'#06B6D4', group:'Precisione'},
  {id:'bestScore', emoji:'👑', name:'Eccellenza', desc:'90\u202F%+ in sessione (20+ dom.)', color:'#059669', group:'Precisione'},
  {id:'noOmit', emoji:'🎯', name:'Deciso', desc:'Sessione 20+ senza omettere', color:'#34D399', group:'Precisione'},
  {id:'noOmit3', emoji:'🎯', name:'Determinato×3', desc:'3 sessioni 20+ senza omettere', color:'#10B981', group:'Precisione'},
  {id:'redemption', emoji:'🩹', name:'Redenzione', desc:'0 errori rifacendo "Solo Errori"', color:'#FF69B4', group:'Precisione'},
  {id:'resilient', emoji:'🌱', name:'Resiliente', desc:'Dal 30\u202F% al 70\u202F%+ nel quiz dopo', color:'#4ADE80', group:'Precisione'},
  {id:'cleaner', emoji:'🧹', name:'Spazzino', desc:'Svuota la Banca Errori', color:'#22D3EE', group:'Precisione'},
  {id:'sniper', emoji:'🏹', name:'Cecchino', desc:'0 errori ma con omesse (20+ dom.)', color:'#A855F7', group:'Precisione'},
  {id:'amnesia', emoji:'🧠', name:'Amnesia', desc:'Sbaglia stessa domanda 5 volte', color:'#FCA5A5', group:'Precisione'},
  {id:'flagmaster', emoji:'🚩', name:'Esigente', desc:'Segnala 30 domande', color:'#F43F5E', group:'Strumenti'},
  {id:'anxious', emoji:'😰', name:'Ansia da Test', desc:'Segnala 10 domande in una sessione', color:'#FB7185', group:'Strumenti'},
  {id:'scholar', emoji:'📝', name:'Saggio', desc:'Scrivi 5 Note Personali', color:'#0EA5E9', group:'Strumenti'},
  {id:'archivist', emoji:'🗄️', name:'Archivista', desc:'Scrivi 20 Note Personali', color:'#3B82F6', group:'Strumenti'},
  {id:'adaptive', emoji:'🧩', name:'Mente Elastica', desc:'Fai 5 quiz Adattivi', color:'#8B5CF6', group:'Strumenti'},
  {id:'spacedHero', emoji:'🕰️', name:'Memoria di Ferro', desc:'Quiz Ripetizione Spaziata', color:'#6366F1', group:'Strumenti'},
  {id:'fcMaster', emoji:'🃏', name:'Flashcard Master', desc:'Gira 50 Flashcard', color:'#EC4899', group:'Strumenti'},
  {id:'chameleon', emoji:'🦎', name:'Camaleonte', desc:'Quiz con 3 materie', color:'#14B8A6', group:'Strumenti'},
  {id:'speed', emoji:'💨', name:'Fulmine', desc:'20+ dom. in < 8 min', color:'#22D3EE', group:'Ritmo e orari'},
  {id:'speedster', emoji:'⚡', name:'Saetta', desc:'< 15 sec/domanda', color:'#38BDF8', group:'Ritmo e orari'},
  {id:'earlybird', emoji:'🌅', name:'Mattiniero', desc:'Sessione prima 8:00', color:'#FCD34D', group:'Ritmo e orari'},
  {id:'nightowl', emoji:'🦉', name:'Nottambulo', desc:'Sessione dopo 23:00', color:'#6366F1', group:'Ritmo e orari'},
  {id:'nightCreature',emoji:'🦇', name:'Creatura della Notte', desc:'Sessione 02:00-04:00', color:'#4C1D95', group:'Ritmo e orari'},
  {id:'lode30', emoji:'🎓', name:'30 e Lode', desc:"Punteggio perfetto in una Simulazione d'Esame", color:'#FFD700', group:'Esami'},
  {id:'passExam', emoji:'✅', name:'Superamento Appello', desc:'Simulazione chiusa con almeno 18/30', color:'#22C55E', group:'Esami'},
  {id:'official3', emoji:'📋', name:'Tre Appelli', desc:'3 Simulazioni superate (≥ 18/30)', color:'#8B5CF6', group:'Esami'},
  {id:'official5', emoji:'🏛️', name:'Sessione Perfetta', desc:'5 Simulazioni superate (≥ 18/30)', color:'#7C3AED', group:'Esami'},
  {id:'moduleMastery', emoji:'🧭', name:'Padronanza Modulo', desc:'85\u202F%+ in una materia (30+ domande)', color:'#14B8A6', group:'Esami'},
  {id:'studySystematic', emoji:'🗓️', name:'Studio Sistematico', desc:'Studia 5 giorni consecutivi', color:'#F59E0B', group:'Esami'},
  {id:'memoryVault', emoji:'🔐', name:'Memoria Blindata', desc:'Recupera 15 domande dalla ripetizione spaziata', color:'#6366F1', group:'Esami'},
  {id:'allSubjects',emoji:'🗺️', name:'Poliedrico', desc:'10+ dom. ogni materia', color:'#F04F5E', group:'Padronanza'},
  {id:'tuttologo', emoji:'👑', name:'Tuttologo', desc:'90\u202F% in TUTTE le materie', color:'#FFD700', group:'Padronanza'},
  {id:'librarian', emoji:'📚', name:'Il Bibliotecario', desc:'Nota per ogni materia', color:'#34D399', group:'Leggendari'},
  {id:'allHourHero',emoji:'🌍', name:'Studente 24/7', desc:'Sessione in ogni ora del giorno', color:'#60A5FA', group:'Leggendari'},
  {id:'ironLegion', emoji:'🛡️', name:'Legione di Ferro', desc:'100 corrette consecutive', color:'#94A3B8', group:'Leggendari'},
  {id:'skullHunter',emoji:'💀', name:'Cacciatore di Teschi', desc:'Recupera 10 dom. croniche', color:'#B91C1C', group:'Leggendari'},
  {id:'founder', emoji:'🏗️', name:'Fondatore', desc:'Banca errori vuota per 5gg', color:'#F59E0B', group:'Leggendari'}
];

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
    setTimeout(() => toast(`🧹 Rimosse ${pruned.count} domande fuori dal piano di studi (${pruned.names.slice(0, 3).join(', ')}${pruned.names.length > 3 ? '…' : ''})`, 'info', 6000), 900);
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
    SUBJ_ICON[s]  = 'subj-grid';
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

