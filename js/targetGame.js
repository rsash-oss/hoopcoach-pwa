// Guided Target & Rhythmic Game Engine.
// Teaches players WHERE to start, bounce (middle/floor), and end each move,
// anchors targets to the player's body landmarks, and measures rep speed (ms & m/s).

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function buildRoundsForDrill(drill, hand = 'R') {
  const s = hand === 'L' ? 1 : -1;
  const hName = hand === 'L' ? 'Left' : 'Right';

  if (drill === 'pounds') {
    return [{
      name: `${hName} Pounds`,
      voice: `${hName} hand pounds!`,
      steps: [
        { dx: s, yZone: 'waist', lbl: 'WAIST', role: 'start' },
        { dx: s, yZone: 'floor', lbl: 'FLOOR', role: 'bounce' },
        { dx: s, yZone: 'waist', lbl: 'UP', role: 'end' },
      ],
    }];
  }

  if (drill === 'in_out') {
    return [{
      name: `In-and-Out (${hand})`,
      voice: `In and out, ${hName.toLowerCase()} hand!`,
      steps: [
        { dx: s, yZone: 'waist', lbl: 'START', role: 'start' },
        { dx: s * 0.1, yZone: 'floor', lbl: 'BOUNCE', role: 'bounce' },
        { dx: s, yZone: 'waist', lbl: 'BACK', role: 'end' },
      ],
    }];
  }

  if (drill === 'v_dribble') {
    return [{
      name: `V-Dribble (${hand})`,
      voice: `V dribble, ${hName.toLowerCase()} hand!`,
      steps: [
        { dx: s, yZone: 'waist', lbl: 'OUT', role: 'start' },
        { dx: 0, yZone: 'floor', lbl: 'BOUNCE', role: 'bounce' },
        { dx: -s * 0.45, yZone: 'waist', lbl: 'IN', role: 'end' },
        { dx: 0, yZone: 'floor', lbl: 'BOUNCE', role: 'bounce' },
        { dx: s, yZone: 'waist', lbl: 'OUT', role: 'end' },
      ],
    }];
  }

  if (drill === 'crossover') {
    return [
      {
        name: 'Crossover (R → L)',
        voice: 'Cross right to left!',
        steps: [
          { dx: -1, yZone: 'waist', lbl: 'START R', role: 'start' },
          { dx: 0, yZone: 'floor', lbl: 'BOUNCE', role: 'bounce' },
          { dx: 1, yZone: 'waist', lbl: 'CATCH L', role: 'end' },
        ],
      },
      {
        name: 'Crossover (L → R)',
        voice: 'Cross left to right!',
        steps: [
          { dx: 1, yZone: 'waist', lbl: 'START L', role: 'start' },
          { dx: 0, yZone: 'floor', lbl: 'BOUNCE', role: 'bounce' },
          { dx: -1, yZone: 'waist', lbl: 'CATCH R', role: 'end' },
        ],
      },
    ];
  }

  if (drill === 'btl') {
    return [
      {
        name: 'Between Legs (R → L)',
        voice: 'Between the legs!',
        steps: [
          { dx: -1, yZone: 'waist', lbl: 'START R', role: 'start' },
          { dx: 0, yZone: 'floor', lbl: 'THRU', role: 'bounce' },
          { dx: 1, yZone: 'waist', lbl: 'CATCH L', role: 'end' },
        ],
      },
      {
        name: 'Between Legs (L → R)',
        voice: 'Back between the legs!',
        steps: [
          { dx: 1, yZone: 'waist', lbl: 'START L', role: 'start' },
          { dx: 0, yZone: 'floor', lbl: 'THRU', role: 'bounce' },
          { dx: -1, yZone: 'waist', lbl: 'CATCH R', role: 'end' },
        ],
      },
    ];
  }

  // Default: 'targets' 1-2m Rhythmic Mix
  return [
    {
      name: 'Right Pounds',
      voice: 'Right hand pounds!',
      steps: [
        { dx: -1, yZone: 'waist', lbl: 'R1', role: 'start' },
        { dx: -1, yZone: 'floor', lbl: 'LOW', role: 'bounce' },
        { dx: -1, yZone: 'waist', lbl: 'R2', role: 'end' },
      ],
    },
    {
      name: 'Left Pounds',
      voice: 'Left hand pounds!',
      steps: [
        { dx: 1, yZone: 'waist', lbl: 'L1', role: 'start' },
        { dx: 1, yZone: 'floor', lbl: 'LOW', role: 'bounce' },
        { dx: 1, yZone: 'waist', lbl: 'L2', role: 'end' },
      ],
    },
    {
      name: 'Crossovers',
      voice: 'Crossovers!',
      steps: [
        { dx: -1, yZone: 'waist', lbl: 'START R', role: 'start' },
        { dx: 0, yZone: 'floor', lbl: 'BOUNCE', role: 'bounce' },
        { dx: 1, yZone: 'waist', lbl: 'CATCH L', role: 'end' },
        { dx: 0, yZone: 'floor', lbl: 'BOUNCE', role: 'bounce' },
        { dx: -1, yZone: 'waist', lbl: 'CATCH R', role: 'end' },
      ],
    },
    {
      name: 'In-and-Out (R)',
      voice: 'In and out, right hand!',
      steps: [
        { dx: -1, yZone: 'waist', lbl: 'START', role: 'start' },
        { dx: -0.1, yZone: 'floor', lbl: 'BOUNCE', role: 'bounce' },
        { dx: -1, yZone: 'waist', lbl: 'BACK', role: 'end' },
      ],
    },
    {
      name: '2-Dribble Cross',
      voice: 'Two dribble cross!',
      steps: [
        { dx: -1, yZone: 'mid', lbl: '1', role: 'start' },
        { dx: -1, yZone: 'mid', lbl: '2', role: 'bounce' },
        { dx: 0, yZone: 'floor', lbl: 'BOUNCE', role: 'bounce' },
        { dx: 1, yZone: 'waist', lbl: 'X', role: 'end' },
      ],
    },
    {
      name: 'Between Legs',
      voice: 'Between the legs!',
      steps: [
        { dx: -1, yZone: 'waist', lbl: 'START R', role: 'start' },
        { dx: 0, yZone: 'floor', lbl: 'THRU', role: 'bounce' },
        { dx: 1, yZone: 'waist', lbl: 'CATCH L', role: 'end' },
      ],
    },
  ];
}

export class TargetGame {
  constructor() {
    this.reset('targets', 'R');
  }

  reset(drill = 'targets', hand = 'R') {
    this.drill = drill;
    this.hand = hand;
    this.rounds = buildRoundsForDrill(drill, hand);
    this.roundIdx = 0;
    this.stepIdx = 0;
    this.score = 0;
    this.streak = 0;
    this.reps = 0;
    this.repTimesMs = [];
    this.repSpeedsMps = [];
    this.lastRepMs = null;
    this.bestRepMs = null;
    this.lastSpeedMps = null;
    this.repStartT = null;
    this.repDistNorm = 0;
    this.lastHitPos = null;
    this.lastHitT = -999;
    this.r = 0.085;
  }

  _project(step, body = null) {
    const cx = body?.midX ?? 0.5;
    const spanX = body?.shoulderW ? clamp(body.shoulderW * 0.95, 0.17, 0.28) : 0.22;
    const waistY = body?.hipY != null ? clamp(body.hipY + 0.04, 0.42, 0.70) : 0.60;
    const floorY = body?.ankleY != null ? clamp(body.ankleY - 0.03, waistY + 0.14, 0.88) : 0.81;
    const midY = (waistY + floorY) / 2;

    const x = clamp(cx + step.dx * spanX, 0.12, 0.88);
    const y = step.yZone === 'waist' ? waistY : step.yZone === 'mid' ? midY : floorY;
    return { ...step, x, y, r: this.r };
  }

  currentRound() {
    return this.rounds[this.roundIdx % this.rounds.length];
  }

  currentTarget(body = null) {
    const rd = this.currentRound();
    const pt = this._project(rd.steps[this.stepIdx], body);
    return { ...pt, roundName: rd.name, step: this.stepIdx + 1, total: rd.steps.length };
  }

  nextTarget(body = null) {
    const rd = this.currentRound();
    if (this.stepIdx + 1 < rd.steps.length) return this._project(rd.steps[this.stepIdx + 1], body);
    const nextRd = this.rounds[(this.roundIdx + 1) % this.rounds.length];
    return this._project(nextRd.steps[0], body);
  }

  /**
   * Checks if ball hit current target. Enforces a 150ms debounce so a single bounce
   * doesn't double-score consecutive targets. Tracks Start -> End rep speed!
   */
  checkHit(ball, tMs, body = null, aspect = 16 / 9) {
    if (!ball) return null;
    if (tMs - this.lastHitT < 150) return null;
    const cur = this.currentTarget(body);
    if (Math.hypot(ball.x - cur.x, ball.y - cur.y) > cur.r + Math.max(0.03, ball.r)) return null;

    this.lastHitT = tMs;
    this.score++;
    this.streak++;

    let repCompleted = false;
    if (cur.role === 'start' || this.repStartT == null) {
      this.repStartT = tMs;
      this.repDistNorm = 0;
      this.lastHitPos = { x: cur.x, y: cur.y };
    } else if (this.lastHitPos) {
      this.repDistNorm += Math.hypot((cur.x - this.lastHitPos.x) * aspect, cur.y - this.lastHitPos.y);
      this.lastHitPos = { x: cur.x, y: cur.y };
    }

    if (cur.role === 'end' && this.repStartT != null) {
      const repMs = Math.max(120, Math.round(tMs - this.repStartT));
      this.reps++;
      this.lastRepMs = repMs;
      this.repTimesMs.push(repMs);
      if (this.bestRepMs == null || repMs < this.bestRepMs) this.bestRepMs = repMs;
      // Approximate meters using shoulder width (~0.38m) or default 0.35m span
      const scaleM = body?.shoulderW ? 0.38 / body.shoulderW : 1.6;
      const distM = Math.max(0.45, this.repDistNorm * scaleM);
      const speedMps = +(distM / (repMs / 1000)).toFixed(1);
      this.lastSpeedMps = speedMps;
      this.repSpeedsMps.push(speedMps);
      this.repStartT = null;
      repCompleted = true;
    }

    const prevRound = this.roundIdx;
    this.stepIdx++;
    if (this.stepIdx >= this.currentRound().steps.length) {
      this.stepIdx = 0;
      this.roundIdx = (this.roundIdx + 1) % this.rounds.length;
    }
    const changedRound = this.roundIdx !== prevRound;
    return {
      score: this.score,
      streak: this.streak,
      repCompleted,
      lastRepMs: this.lastRepMs,
      lastSpeedMps: this.lastSpeedMps,
      changedRound,
      nextVoice: changedRound ? this.currentRound().voice : null,
    };
  }

  getStats() {
    const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
    return {
      score: this.score,
      reps: this.reps,
      avgRepMs: this.repTimesMs.length ? Math.round(avg(this.repTimesMs)) : null,
      bestRepMs: this.bestRepMs,
      avgMoveMps: this.repSpeedsMps.length ? +avg(this.repSpeedsMps).toFixed(1) : null,
    };
  }
}
