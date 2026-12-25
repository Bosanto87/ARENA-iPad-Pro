/* ARENA — 20-gesti.js — Gesti sul touch nel quiz e vibrazione.
   Script classico: condivide lo scope globale con gli altri file di js/ (caricati in ordine).
   I gesti sono scorciatoie: ogni azione resta possibile anche dai pulsanti. */
'use strict';

const VIBRATION_KEY = 'vibrazionePref';
const GESTURE_HINT_KEY = 'gestiVisti';
const _touch = matchMedia('(any-pointer:coarse)').matches;
const _canVibrate = _touch && 'vibrate' in navigator;
/* Safari non ha navigator.vibrate. Dà però un colpetto quando il dito tocca davvero un
   interruttore nativo: da iOS 26.5 un clic simulato dal codice non basta più. */
const _tapticSwitch = _touch && !_canVibrate && 'switch' in HTMLInputElement.prototype;
let _vibration = true;
try { _vibration = localStorage.getItem(VIBRATION_KEY) !== 'no'; } catch {}

const buzz = pattern => { if (_canVibrate && _vibration) navigator.vibrate(pattern); };
const usesTaptic = () => _tapticSwitch && _vibration;

/* Etichetta trasparente sopra la risposta, collegata a un unico interruttore nascosto:
   il tocco resta reale e lo scorrimento della pagina non viene catturato dall'interruttore.
   L'interruttore sta fuori dal pulsante, altrimenti il suo clic risponderebbe una seconda volta. */
const TAPTIC_ID = 'tapticSwitch';
function addTapticLabel(btn) {
  if (!usesTaptic()) return;
  if (!el(TAPTIC_ID)) {
    const sw = document.createElement('input');
    sw.type = 'checkbox';
    sw.id = TAPTIC_ID;
    sw.setAttribute('switch', '');
    sw.className = 'taptic-switch';
    sw.tabIndex = -1;
    sw.setAttribute('aria-hidden', 'true');
    document.body.appendChild(sw);
  }
  const label = document.createElement('label');
  label.htmlFor = TAPTIC_ID;
  label.className = 'taptic';
  label.setAttribute('aria-hidden', 'true');
  btn.appendChild(label);
}

/* Android distingue l'esito: un colpo se è giusta, due se è sbagliata */
const _selectOptionOrig = selectOption;
selectOption = function (optIdx, confident) {
  const fresh = !S.answered;
  _selectOptionOrig(optIdx, confident);
  if (fresh) buzz(S.quiz.answers[S.quiz.idx].correct ? 20 : [35, 70, 35]);
};

const SWIPE_MIN = 60;       // px in orizzontale
const EDGE = 24;            // px: dal bordo parte il gesto «indietro» del sistema
const DOUBLE_TAP_MS = 320;
function initGestures() {
  const row = el('optVibrationRow'), box = el('optVibration');
  row.hidden = !_canVibrate && !_tapticSwitch;
  box.checked = _vibration;
  box.addEventListener('change', () => {
    _vibration = box.checked;
    try { localStorage.setItem(VIBRATION_KEY, _vibration ? 'si' : 'no'); } catch {}
    buzz(20);
  });

  const area = el('quizScroll');
  let from = null, lastTap = null;
  area.addEventListener('touchstart', e => {
    const t = e.touches[0];
    const blocked = e.touches.length > 1 || t.clientX < EDGE || t.clientX > innerWidth - EDGE || e.target.closest('.nc-shell, [contenteditable], textarea');
    from = blocked ? null : { x: t.clientX, y: t.clientY, at: Date.now() };
  }, { passive: true });
  area.addEventListener('touchcancel', () => { from = null; });
  area.addEventListener('touchend', e => {
    if (!from) return;
    const t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y, ms = Date.now() - from.at;
    from = null;
    if (Math.abs(dx) >= SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 2 && ms < 700) {
      lastTap = null;
      if (!getSelection().isCollapsed) return; // sta selezionando del testo
      const btn = el(dx < 0 ? 'btnNextQ' : 'btnPrevQ');
      // All'ultima domanda lo scorrimento non chiude il quiz: per quello serve il pulsante
      if (!btn.disabled && !btn.classList.contains('hidden')) btn.click();
      return;
    }
    if (Math.hypot(dx, dy) > 12 || ms > 300 || !e.target.closest('#questionCard')) { lastTap = null; return; }
    const tap = { x: t.clientX, y: t.clientY, at: Date.now() };
    if (lastTap && tap.at - lastTap.at < DOUBLE_TAP_MS && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 40) {
      e.preventDefault(); // niente ingrandimento né parola selezionata
      lastTap = null;
      toggleFlag(); buzz(12);
    } else lastTap = tap;
  });
}

/* La prima volta su touch i gesti si presentano da soli, poi non si ripete */
function showGestureHint() {
  if (!_touch) return;
  try { if (localStorage.getItem(GESTURE_HINT_KEY)) return; localStorage.setItem(GESTURE_HINT_KEY, '1'); } catch { return; }
  toast('Scorri per cambiare domanda. Doppio tocco sul testo per segnarla.', 'info', 6000);
}
const _launchQuizGest = launchQuiz;
launchQuiz = function (...a) { _launchQuizGest(...a); if (S.quiz.active) showGestureHint(); };
