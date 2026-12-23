const UP = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const DOWN = [...UP].reverse();
export const ROWS = { red: { values: UP }, yellow: { values: UP }, green: { values: DOWN }, blue: { values: DOWN } };
export const COLORS = Object.keys(ROWS);
export const MAX_PENALTIES = 4;
const LAST = UP.length - 1;

export class Game {
  crossed = Object.fromEntries(COLORS.map((c) => [c, new Set()]));
  locked = new Set();
  closed = new Set();
  penalties = 0;
  over = false;
  strict = true;

  refreshOver() {
    return (this.over = new Set([...this.locked, ...this.closed]).size >= 2 || this.penalties >= MAX_PENALTIES);
  }

  // apply a change, then recompute the end of the game
  change(fn) {
    fn();
    this.refreshOver();
    return true;
  }

  indexOf(color, value) { return ROWS[color].values.indexOf(value); }
  countInRow(color) { return this.crossed[color].size; }
  isCrossed(color, index) { return this.crossed[color].has(index); }
  rightmost(color) { return Math.max(-1, ...this.crossed[color]); }
  isOpen(color) { return !(this.over && this.strict) && !this.locked.has(color) && !this.closed.has(color); }

  canCross(color, value) {
    return this.isOpen(color) && this.indexOf(color, value) > this.rightmost(color);
  }

  canUncross(color, value) {
    const i = this.indexOf(color, value);
    return i >= 0 && i === this.rightmost(color) && !this.closed.has(color);
  }

  // five crosses before the last number, so the last one doesn't count toward them
  canMarkLock(color) {
    return Boolean(ROWS[color]) && this.isOpen(color) && this.isCrossed(color, LAST) && this.countInRow(color) > 5;
  }

  markLock(color) { return this.canMarkLock(color) && this.change(() => this.locked.add(color)); }

  unmarkLock(color) {
    return this.locked.has(color) && !this.closed.has(color) && this.change(() => this.locked.delete(color));
  }

  cross(color, value) {
    return this.canCross(color, value) && this.change(() => this.crossed[color].add(this.indexOf(color, value)));
  }

  uncross(color, value) {
    const i = this.indexOf(color, value);
    return this.canUncross(color, value) && this.change(() => {
      this.crossed[color].delete(i);
      if (i === LAST) this.locked.delete(color);
    });
  }

  addPenalty() {
    return !(this.over && this.strict) && this.penalties < MAX_PENALTIES && this.change(() => this.penalties++);
  }

  removePenalty() { return this.penalties > 0 && this.change(() => this.penalties--); }

  toggleClosed(color) {
    if (!ROWS[color] || (this.locked.has(color) && !this.closed.has(color))) return false;
    return this.change(() => (this.closed.has(color) ? this.closed.delete(color) : this.closed.add(color)));
  }

  rowCount(color) { return this.countInRow(color) + (this.locked.has(color) ? 1 : 0); }

  rowScore(color) {
    const n = this.rowCount(color);
    return (n * (n + 1)) / 2;
  }

  score() {
    const rows = Object.fromEntries(COLORS.map((c) => [c, this.rowScore(c)]));
    return { rows, penalties: this.penalties, total: COLORS.reduce((s, c) => s + rows[c], 0) - 5 * this.penalties };
  }

  skippedIndexes(color) {
    const max = this.rightmost(color);
    return [...Array(LAST).keys()].filter((i) => i < max && !this.isCrossed(color, i));
  }
}

export class Turn {
  white1 = 0;
  white2 = 0;
  colors = Object.fromEntries(COLORS.map((c) => [c, 0]));
  phase = 'idle';
  crosses = 0;

  constructor(rng = Math.random) { this.rng = rng; }

  roll() {
    const die = () => 1 + Math.floor(this.rng() * 6);
    this.white1 = die();
    this.white2 = die();
    for (const c of COLORS) this.colors[c] = die();
    this.phase = 'white';
    this.crosses = 0;
    return this;
  }

  whiteValue() { return this.white1 + this.white2; }

  coloredValues(color) {
    const v = this.colors[color];
    return v ? [...new Set([v + this.white1, v + this.white2])].sort((a, b) => a - b) : [];
  }

  whiteTarget(game, color) {
    return this.phase === 'white' && game.canCross(color, this.whiteValue()) ? this.whiteValue() : null;
  }

  coloredTargets(game, color) {
    return this.phase === 'colored' ? this.coloredValues(color).filter((v) => game.canCross(color, v)) : [];
  }

  crossWhite(game, color) {
    if (this.phase !== 'white' || !game.cross(color, this.whiteValue())) return false;
    this.crosses += 1;
    this.phase = 'colored';
    return true;
  }

  crossColored(game, color, value) {
    if (this.phase !== 'colored' || !this.coloredValues(color).includes(value) || !game.cross(color, value)) return false;
    this.crosses += 1;
    this.phase = 'done';
    return true;
  }

  skipWhite() {
    if (this.phase !== 'white') return false;
    this.phase = 'colored';
    return true;
  }

  finish(game) {
    if (this.phase !== 'colored' && this.phase !== 'done') return false;
    const penalized = this.crosses === 0 && game.addPenalty();
    this.phase = 'idle';
    return penalized;
  }
}
