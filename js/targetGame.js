// Structured Rhythmic Target Game Engine.
// Guides the player through timed rounds of Pounds, Crossovers, In-and-Outs,
// 2-Dribble Crosses, and Between-the-Legs using pulsing AR targets + Next-Target preview.

const ROUNDS = [
  {
    name: 'Right Pounds',
    voice: 'Right hand pounds!',
    steps: [
      { x: 0.28, y: 0.68, lbl: 'R1' },
      { x: 0.28, y: 0.68, lbl: 'R2' },
      { x: 0.28, y: 0.68, lbl: 'R3' },
      { x: 0.28, y: 0.68, lbl: 'R4' },
    ],
  },
  {
    name: 'Left Pounds',
    voice: 'Left hand pounds!',
    steps: [
      { x: 0.72, y: 0.68, lbl: 'L1' },
      { x: 0.72, y: 0.68, lbl: 'L2' },
      { x: 0.72, y: 0.68, lbl: 'L3' },
      { x: 0.72, y: 0.68, lbl: 'L4' },
    ],
  },
  {
    name: 'Crossovers',
    voice: 'Crossovers!',
    steps: [
      { x: 0.26, y: 0.72, lbl: 'R' },
      { x: 0.74, y: 0.72, lbl: 'L' },
      { x: 0.26, y: 0.72, lbl: 'R' },
      { x: 0.74, y: 0.72, lbl: 'L' },
      { x: 0.26, y: 0.72, lbl: 'R' },
      { x: 0.74, y: 0.72, lbl: 'L' },
    ],
  },
  {
    name: 'In-and-Out (R)',
    voice: 'In and out, right hand!',
    steps: [
      { x: 0.46, y: 0.68, lbl: 'IN' },
      { x: 0.25, y: 0.68, lbl: 'OUT' },
      { x: 0.46, y: 0.68, lbl: 'IN' },
      { x: 0.25, y: 0.68, lbl: 'OUT' },
    ],
  },
  {
    name: '2-Dribble Cross',
    voice: 'Two dribble cross!',
    steps: [
      { x: 0.26, y: 0.70, lbl: '1' },
      { x: 0.26, y: 0.70, lbl: '2' },
      { x: 0.74, y: 0.72, lbl: 'X' },
      { x: 0.74, y: 0.70, lbl: '1' },
      { x: 0.74, y: 0.70, lbl: '2' },
      { x: 0.26, y: 0.72, lbl: 'X' },
    ],
  },
  {
    name: 'Between Legs',
    voice: 'Between the legs!',
    steps: [
      { x: 0.28, y: 0.75, lbl: 'R' },
      { x: 0.72, y: 0.75, lbl: 'L' },
      { x: 0.28, y: 0.75, lbl: 'R' },
      { x: 0.72, y: 0.75, lbl: 'L' },
    ],
  },
];

export class TargetGame {
  constructor() {
    this.reset();
  }

  reset() {
    this.roundIdx = 0;
    this.stepIdx = 0;
    this.score = 0;
    this.streak = 0;
    this.lastHitT = -999;
    this.r = 0.085;
  }

  currentRound() {
    return ROUNDS[this.roundIdx % ROUNDS.length];
  }

  currentTarget() {
    const rd = this.currentRound();
    return { ...rd.steps[this.stepIdx], r: this.r, roundName: rd.name, step: this.stepIdx + 1, total: rd.steps.length };
  }

  nextTarget() {
    const rd = this.currentRound();
    if (this.stepIdx + 1 < rd.steps.length) return { ...rd.steps[this.stepIdx + 1], r: this.r };
    const nextRd = ROUNDS[(this.roundIdx + 1) % ROUNDS.length];
    return { ...nextRd.steps[0], r: this.r };
  }

  /**
   * Checks if ball hit current target. Enforces a 180ms debounce so a single bounce
   * doesn't double-score consecutive same-spot targets (like R1 -> R2).
   */
  checkHit(ball, tMs) {
    if (!ball) return null;
    if (tMs - this.lastHitT < 180) return null;
    const cur = this.currentTarget();
    if (Math.hypot(ball.x - cur.x, ball.y - cur.y) > cur.r + Math.max(0.03, ball.r)) return null;

    this.lastHitT = tMs;
    this.score++;
    this.streak++;
    const prevRound = this.roundIdx;
    this.stepIdx++;
    if (this.stepIdx >= this.currentRound().steps.length) {
      this.stepIdx = 0;
      this.roundIdx = (this.roundIdx + 1) % ROUNDS.length;
    }
    const changedRound = this.roundIdx !== prevRound;
    return {
      score: this.score,
      streak: this.streak,
      changedRound,
      nextVoice: changedRound ? this.currentRound().voice : null,
    };
  }
}
