// Phase A Live Engagement Engines (pure JS, no DOM):
// 1. ReactionEngine: Cognitive-Motor Dual Task (CMDT) Eyes-Up cue flasher
// 2. DefenderEngine: Virtual Defender ("Beat the Hand") waist-height swipe check
// 3. RhythmBeat: Web Audio BPM Metronome + On-Beat bounce streak tracker

const REACTION_CUES = [
  { icon: '⚡', label: 'CROSSOVER · 7', voice: 'Crossover! Seven!' },
  { icon: '🎭', label: 'IN-AND-OUT · RED', voice: 'In and out! Red!' },
  { icon: '👈', label: 'LEFT POUND · 3', voice: 'Left hand! Three!' },
  { icon: '👉', label: 'RIGHT POUND · 5', voice: 'Right hand! Five!' },
  { icon: '🦵', label: 'BETWEEN LEGS · BLUE', voice: 'Between legs! Blue!' },
  { icon: '🛑', label: 'HESI FREEZE · 9', voice: 'Freeze! Nine!' },
];

export class ReactionEngine {
  constructor(intervalMs = 3800) {
    this.intervalMs = intervalMs;
    this.reset();
  }

  reset() {
    this.idx = 0;
    this.lastSwitchT = -9999;
    this.cuesShown = 0;
  }

  update(tMs) {
    if (this.cuesShown === 0 || tMs - this.lastSwitchT >= this.intervalMs) {
      this.idx = (this.idx + 1 + Math.floor(Math.random() * 2)) % REACTION_CUES.length;
      this.lastSwitchT = tMs;
      this.cuesShown++;
      return { changed: true, cue: REACTION_CUES[this.idx] };
    }
    return { changed: false, cue: REACTION_CUES[this.idx] };
  }

  current() {
    return REACTION_CUES[this.idx];
  }
}

export class DefenderEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.steals = 0;
    this.lastStealT = -9999;
    this.alertUntilT = -1;
  }

  state(tMs, body = null) {
    const waistY = body?.hipY != null ? Math.min(0.68, Math.max(0.42, body.hipY + 0.02)) : 0.56;
    const cx = body?.midX ?? 0.5;
    const span = body?.shoulderW ? Math.min(0.32, Math.max(0.20, body.shoulderW * 1.15)) : 0.26;
    const x = cx + Math.sin(tMs / 650) * span;
    return { x, y: waistY, r: 0.075, alerting: tMs < this.alertUntilT };
  }

  check(ball, tMs, body = null) {
    const st = this.state(tMs, body);
    if (!ball) return { stolen: false, state: st };
    const highBall = ball.y < st.y + 0.03;
    const nearHand = Math.abs(ball.x - st.x) < st.r + Math.max(0.03, ball.r);
    if (highBall && nearHand && tMs - this.lastStealT >= 950) {
      this.lastStealT = tMs;
      this.alertUntilT = tMs + 750;
      this.steals++;
      return { stolen: true, steals: this.steals, state: { ...st, alerting: true } };
    }
    return { stolen: false, state: st };
  }
}

export class RhythmBeat {
  constructor(bpm = 0) {
    this.bpm = bpm;
    this.reset(bpm);
  }

  reset(bpm = this.bpm) {
    this.bpm = bpm;
    this.periodMs = bpm > 0 ? 60000 / bpm : 0;
    this.lastBeatT = 0;
    this.beatCount = 0;
    this.onBeatHits = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.pulseUntilT = -1;
    this.onBeatUntilT = -1;
  }

  tick(tMs) {
    if (!this.periodMs) return null;
    if (this.beatCount === 0 || tMs - this.lastBeatT >= this.periodMs) {
      this.lastBeatT = tMs;
      this.beatCount++;
      this.pulseUntilT = tMs + 130;
      return { beat: this.beatCount, accent: this.beatCount % 4 === 1 };
    }
    return null;
  }

  registerBounce(tMs) {
    if (!this.periodMs || this.beatCount === 0) return false;
    const since = tMs - this.lastBeatT;
    const toNext = this.periodMs - since;
    const diff = Math.min(Math.abs(since), Math.abs(toNext));
    if (diff <= 145) {
      this.onBeatHits++;
      this.streak++;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      this.onBeatUntilT = tMs + 420;
      return true;
    }
    this.streak = 0;
    return false;
  }
}
