import { Game, Turn, ROWS, COLORS, MAX_PENALTIES } from './game.mjs';

const I18N = {
  en: {
    namePlaceholder: 'Your name (optional)',
    langBtn: 'DE',
    switchLang: 'Switch to German',
    modePaper: 'Paper',
    modeDice: 'Dice',
    roll: 'Roll',
    skipWhite: 'Skip white',
    endTurnBtn: 'End turn',
    statusPaper: 'Paper score sheet — cross numbers as you play with real dice.',
    statusIdle: "Tap a number to cross another player's white roll, or tap the dice (or Roll) for your turn.",
    statusWhite: (w1, w2, sum) =>
      `White dice ${w1} + ${w2} = ${sum}. Tap a highlighted number in any row to cross it, or skip.`,
    statusColored: (options) => `Colored action — ${options}. Tap a highlighted number, or end your turn.`,
    gameOver: 'Game over!',
    noCross: 'No number crossed this turn — one penalty box marked.',
    penaltiesLabel: 'Misses',
    penaltyHint: 'Marked when nothing is crossed in your turn. Each miss costs -5 points; four misses end the game.',
    turnEnded: 'Turn ended.',
    total: 'Total',
    closedByOther: 'Closed by another player',
    highscoreTitle: 'Highscore',
    gameOverTitle: 'Game over',
    ok: 'OK',
    newGame: 'New game',
    undo: 'Undo',
    moveUndone: 'Game-ending move undone — keep playing.',
    endScore: (who, total, best) => `Game over — ${who}score ${total}. Best score: ${best}.`,
    finalScore: (who, total, best) => `${who}Final score: ${total}. Best score: ${best}.`,
    bestScore: (best) => `Best score: ${best}.`,
    colorNames: { red: 'red', yellow: 'yellow', green: 'green', blue: 'blue' },
  },
  de: {
    namePlaceholder: 'Dein Name (optional)',
    langBtn: 'EN',
    switchLang: 'Switch to English',
    modePaper: 'Papier',
    modeDice: 'Würfel',
    roll: 'Würfeln',
    skipWhite: 'Weiß überspringen',
    endTurnBtn: 'Zug beenden',
    statusPaper: 'Papier-Spielzettel — kreuze Zahlen an, während du mit echten Würfeln spielst.',
    statusIdle: 'Tippe auf eine Zahl, um den weißen Wurf eines Mitspielers anzukreuzen, oder würfle für deinen eigenen Zug.',
    statusWhite: (w1, w2, sum) =>
      `Weiße Würfel ${w1} + ${w2} = ${sum}. Tippe auf eine markierte Zahl in einer beliebigen Reihe, um sie anzukreuzen, oder überspringe sie.`,
    statusColored: (options) => `Farbaktion — ${options}. Tippe auf eine markierte Zahl oder beende deinen Zug.`,
    gameOver: 'Spiel beendet!',
    noCross: 'Keine Zahl angekreuzt — ein Minusfeld wurde markiert.',
    penaltiesLabel: 'Fehlwürfe',
    penaltyHint: 'Markiert, wenn im Zug nichts angekreuzt wird. Jeder Fehlwurf kostet -5 Punkte; vier Fehlwürfe beenden das Spiel.',
    turnEnded: 'Zug beendet.',
    total: 'Gesamt',
    closedByOther: 'Von einem anderen Spieler geschlossen',
    highscoreTitle: 'Bestwert',
    gameOverTitle: 'Spiel beendet',
    ok: 'OK',
    newGame: 'Neues Spiel',
    undo: 'Rückgängig',
    moveUndone: 'Spielzug rückgängig gemacht — weiterspielen.',
    endScore: (who, total, best) => `Spiel beendet — ${who}${total} Punkte. Bestwert: ${best}.`,
    finalScore: (who, total, best) => `${who}Endstand: ${total} Punkte. Bestwert: ${best}.`,
    bestScore: (best) => `Bestwert: ${best}.`,
    colorNames: { red: 'Rot', yellow: 'Gelb', green: 'Grün', blue: 'Blau' },
  },
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const [board, dicesEl, statusEl, rollBtn, nextBtn, nameInput, overlay] =
  ['#board', '#dices', '#status', '#rollBtn', '#nextBtn', '#name', '#overlay'].map($);
const HS_KEY = 'qwixx_highscore';
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* no storage */ } },
};

let game, turn, overUndo, seenOver, prevBest, notice;
let mode = store.get('qwixx_mode') === 'dice' ? 'dice' : 'paper';
let lang = store.get('qwixx_lang') === 'de' ? 'de' : 'en';
const t = (key, ...args) => {
  const v = I18N[lang][key];
  return typeof v === 'function' ? v(...args) : v;
};

board.innerHTML = COLORS.map((c) => `<div class="row ${c}" data-color="${c}">${ROWS[c].values
  .map((v) => `<div class="field" data-value="${v}">${v}<span class="cross">X</span></div>`).join('')
}<div class="field lock-field"><span class="cross">X</span></div><div class="rowscore">0</div>`
  + `<label class="closed-check" data-title="closedByOther"><input type="checkbox"></label></div>`).join('')
  + `<div class="row penalties">${'<div class="failure" data-title="penaltyHint">X</div>'.repeat(MAX_PENALTIES)}`
  + '<div class="penalties-info"><span data-t="penaltiesLabel"></span><span class="total-label" data-t="total"></span></div>'
  + '<div class="total-value">0</div></div>';
dicesEl.innerHTML = `<div class="dice">${[...Array(9)].map((_, i) => `<span class="dot d${i + 1}"></span>`).join('')}</div>`.repeat(6);

function statusText() {
  if (mode === 'paper') return t('statusPaper');
  if (game.over) return t('gameOver');
  if (turn.phase === 'idle') return t('statusIdle');
  if (turn.phase === 'white') return t('statusWhite', turn.white1, turn.white2, turn.whiteValue());
  return t('statusColored', COLORS
    .filter((c) => !game.locked.has(c) && !game.closed.has(c)) // their dice are out of the game
    .map((c) => `${t('colorNames')[c]}: ${turn.coloredValues(c).join(', ')}`)
    .join('  ·  '));
}

function render() {
  document.documentElement.lang = lang;
  for (const el of $$('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of $$('[data-title]')) el.title = t(el.dataset.title);
  nameInput.placeholder = t('namePlaceholder');

  const dice = mode === 'dice';
  document.body.classList.toggle('paper-mode', !dice);
  for (const btn of $$('.mode-btn')) btn.classList.toggle('active', btn.dataset.mode === mode);
  dicesEl.hidden = !dice;
  game.strict = dice;
  if (!dice) turn.phase = 'idle';

  for (const row of $$('[data-color]')) {
    const c = row.dataset.color;
    const skipped = game.skippedIndexes(c);
    row.classList.toggle('locked', game.locked.has(c));
    row.classList.toggle('closed', game.closed.has(c));
    row.querySelectorAll('[data-value]').forEach((el, i) => {
      const v = Number(el.dataset.value);
      el.classList.toggle('crossed', game.isCrossed(c, i));
      el.classList.toggle('dead', skipped.includes(i));
      el.classList.toggle('valid', !game.over && (turn.whiteTarget(game, c) === v || turn.coloredTargets(game, c).includes(v)));
    });
    const lock = row.querySelector('.lock-field');
    lock.classList.toggle('crossed', game.locked.has(c));
    lock.classList.toggle('valid', game.canMarkLock(c));
    row.querySelector('input').checked = game.closed.has(c);
    row.querySelector('.rowscore').textContent = game.rowScore(c);
  }
  $$('.failure').forEach((el, i) => el.classList.toggle('crossed', i < game.penalties));
  $('.total-value').textContent = game.score().total;

  const values = [turn.white1, turn.white2, ...COLORS.map((c) => turn.colors[c])];
  ['white', 'white', ...COLORS].forEach((id, i) => {
    const removed = game.locked.has(id) || game.closed.has(id);
    const v = removed || turn.phase === 'idle' ? 0 : values[i];
    dicesEl.children[i].className = `dice ${id}${v ? ` d${v}` : ''}${removed ? ' removed' : ''}`;
  });

  statusEl.textContent = notice || statusText();
  notice = null;
  rollBtn.hidden = !dice;
  rollBtn.disabled = game.over || turn.phase !== 'idle';
  nextBtn.hidden = !dice || turn.phase === 'idle';
  nextBtn.textContent = t(turn.phase === 'white' ? 'skipWhite' : 'endTurnBtn');
}

function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth; // restart the animation
  el.classList.add('shake');
}

// Runs a move: a refused one shakes el, a done one redraws and reports a game end.
// undo reverses the move if it ends the game and the player picks Undo.
function act(el, move, undo) {
  overUndo = undo && { undo, turn: { ...turn } };
  if (!move()) {
    overUndo = null;
    shake(el);
    return false;
  }
  if (game.over && mode === 'dice') turn.phase = 'idle';
  notifyGameOver();
  render();
  return true;
}

const endTurn = () => act(null, () => (notice = t(turn.finish(game) ? 'noCross' : 'turnEnded')), () => game.removePenalty());

function notifyGameOver() {
  if (!game.over) {
    if (seenOver) store.set(HS_KEY, prevBest ?? '0'); // the end was undone, so its score doesn't count
    overUndo = null;
    seenOver = false;
    return;
  }
  if (seenOver) return;
  seenOver = true;
  prevBest = store.get(HS_KEY);
  const { total } = game.score();
  const best = Math.max(Number(prevBest || 0), total);
  store.set(HS_KEY, String(best));
  const name = (store.get('qwixx_name') || '').trim();
  const who = name ? `${name}: ` : '';
  notice = t('endScore', who, total, best);
  showDialog(t('gameOverTitle'), t('finalScore', who, total, best), Boolean(overUndo));
}

function showDialog(title, body, showUndo = false) {
  $('#dialogTitle').textContent = title;
  $('#dialogBody').textContent = body;
  $('#dialogUndo').hidden = !showUndo;
  overlay.hidden = false;
}

function newGame() {
  game = new Game();
  turn = new Turn();
  overUndo = null;
  seenOver = false;
  overlay.hidden = true;
  render();
}

board.addEventListener('click', (e) => {
  const el = e.target.closest('input, .field, .failure');
  if (!el) return;
  const color = el.closest('[data-color]')?.dataset.color;
  const dice = mode === 'dice';
  if (el.tagName === 'INPUT') {
    // the browser already flipped the box, so put it back when the toggle is refused
    if (dice && game.over) el.checked = game.closed.has(color);
    else if (!act(el, () => game.toggleClosed(color), () => game.toggleClosed(color))) el.checked = game.closed.has(color);
  } else if (el.classList.contains('failure')) {
    const i = [...$$('.failure')].indexOf(el);
    if (dice) return;
    if (i === game.penalties) act(el, () => game.addPenalty(), () => game.removePenalty());
    else act(el, () => i === game.penalties - 1 && game.removePenalty());
  } else if (el.classList.contains('lock-field')) {
    if (dice && game.over) return;
    if (!dice && game.locked.has(color)) act(el, () => game.unmarkLock(color));
    else act(el, () => game.markLock(color), () => game.unmarkLock(color));
  } else {
    const value = Number(el.dataset.value);
    if (!dice) act(el, () => game.uncross(color, value) || game.cross(color, value));
    else if (game.over) return;
    else if (turn.phase !== 'colored') {
      act(el, () => (turn.phase === 'idle' ? game.cross(color, value) : value === turn.whiteValue() && turn.crossWhite(game, color)));
    } else if (turn.crossColored(game, color, value)) endTurn();
    else shake(el);
  }
});

rollBtn.onclick = dicesEl.onclick = () => {
  if (game.over || turn.phase !== 'idle') return;
  turn.roll();
  render();
};
nextBtn.onclick = () => {
  if (turn.phase === 'white') {
    turn.skipWhite();
    render();
  } else if (turn.phase !== 'idle') endTurn();
};
for (const btn of $$('.mode-btn')) {
  btn.onclick = () => {
    if (btn.dataset.mode === mode) return;
    mode = btn.dataset.mode;
    store.set('qwixx_mode', mode);
    render();
  };
}
$('#langBtn').onclick = () => {
  lang = lang === 'en' ? 'de' : 'en';
  store.set('qwixx_lang', lang);
  render();
};
nameInput.oninput = () => store.set('qwixx_name', nameInput.value);
$('#highscoreBtn').onclick = () => showDialog(t('highscoreTitle'), t('bestScore', store.get(HS_KEY) || 0));
$('#dialogOk').onclick = () => { overlay.hidden = true; };
$('#dialogUndo').onclick = () => {
  if (!game.over || !overUndo) return;
  overUndo.undo();
  Object.assign(turn, overUndo.turn);
  overUndo = null;
  store.set(HS_KEY, prevBest ?? '0');
  seenOver = false;
  notice = t('moveUndone');
  overlay.hidden = true;
  render();
};
$('#newBtn').onclick = $('#dialogNew').onclick = newGame;

nameInput.value = store.get('qwixx_name') || '';
newGame();
