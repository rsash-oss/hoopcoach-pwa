// Dribble analytics engine (pure JS, no DOM).
// Supports:
//  - Virtual ruler using the player's actual ball size (Size 3..7) -> cm & m/s
//  - Move classification: pound, crossover, between_legs
//  - Streak-aware rhythm consistency (ignores intentional pauses)
//  - First-half vs second-half fatigue drop-off

export const LM = {
  NOSE: 0, L_EAR: 7, R_EAR: 8, L_SH: 11, R_SH: 12, L_WR: 15, R_WR: 16,
  L_IDX: 19, R_IDX: 20, L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26,
  L_ANK: 27, R_ANK: 28,
};
export const KEEP_LANDMARKS = [0, 7, 8, 11, 12, 15, 16, 19, 20, 23, 24, 25, 26, 27, 28];

export const BALL_SIZES = {
  3: { label: 'Size 3 (Mini / Practice)', cm: 18.0 },
  4: { label: 'Size 4 (Junior 25.5")', cm: 20.7 },
  5: { label: 'Size 5 (Youth 27.5")', cm: 22.0 },
  6: { label: 'Size 6 (Intermediate 28.5")', cm: 23.1 },
  7: { label: 'Size 7 (Official 29.5")', cm: 24.0 },
};

const VIS = 0.5;
const vis = (p) => p && (p.visibility === undefined || p.visibility >= VIS);
const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const std = (a) => {
  if (a.length < 2) return null;
  const m = avg(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
};

export function angleDeg(a, b, c, aspect = 1) {
  const v1x = (a.x - b.x) * aspect, v1y = a.y - b.y;
  const v2x = (c.x - b.x) * aspect, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!d) return null;
  const cos = Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y) / d));
  return (Math.acos(cos) * 180) / Math.PI;
}

export class DribbleAnalyzer {
  constructor({ aspect = 16 / 9, drill = 'free', ballSize = 5 } = {}) {
    this.aspect = aspect;
    this.drill = drill;
    this.ballSize = ballSize;
    this.ballCm = (BALL_SIZES[ballSize] || BALL_SIZES[5]).cm;
    this.reset();
  }

  reset() {
    this.state = 'unknown';
    this.ext = null;
    this.minY = null; this.maxY = null;
    this.lastSeenT = -1;
    this.pendingApex = null;
    this.dribbles = [];
    this.frames = 0; this.ballFrames = 0; this.poseFrames = 0;
    this.headVals = [];
    this.ballRadii = [];
    this.body = null;
    this.firstT = null; this.lastT = null;
    this.framingOk = false;
  }

  _updateBody(lm) {
    const hipL = lm[LM.L_HIP], hipR = lm[LM.R_HIP];
    if (!vis(hipL) || !vis(hipR)) return;
    const b = {
      hipY: (hipL.y + hipR.y) / 2,
      midX: (hipL.x + hipR.x) / 2,
      ankleY: null, ankLX: null, ankRX: null, shoulderW: null, knee: null,
    };
    const ankL = lm[LM.L_ANK], ankR = lm[LM.R_ANK];
    if (vis(ankL)) b.ankLX = ankL.x;
    if (vis(ankR)) b.ankRX = ankR.x;
    const ank = [ankL, ankR].filter(vis).map((p) => p.y);
    if (ank.length) b.ankleY = avg(ank);
    const shL = lm[LM.L_SH], shR = lm[LM.R_SH];
    if (vis(shL) && vis(shR)) b.shoulderW = Math.hypot((shL.x - shR.x) * this.aspect, shL.y - shR.y);
    const knees = [];
    for (const [h, k, a] of [[LM.L_HIP, LM.L_KNEE, LM.L_ANK], [LM.R_HIP, LM.R_KNEE, LM.R_ANK]]) {
      if (vis(lm[h]) && vis(lm[k]) && vis(lm[a])) {
        const ang = angleDeg(lm[h], lm[k], lm[a], this.aspect);
        if (ang) knees.push(ang);
      }
    }
    if (knees.length) b.knee = avg(knees);
    if (this.body) {
      const s = 0.3;
      for (const key of ['hipY', 'midX', 'ankleY', 'ankLX', 'ankRX', 'shoulderW', 'knee']) {
        if (b[key] == null) b[key] = this.body[key];
        else if (this.body[key] != null) b[key] = this.body[key] * (1 - s) + b[key] * s;
      }
    }
    this.body = b;
    this.framingOk = !!(vis(lm[LM.NOSE]) && b.ankleY != null && b.ankleY < 0.97 && lm[LM.NOSE].y > 0.03);
  }

  _headMetric(lm) {
    const n = lm[LM.NOSE], eL = lm[LM.L_EAR], eR = lm[LM.R_EAR];
    if (!vis(n) || !this.body || !this.body.shoulderW) return;
    const ears = [eL, eR].filter(vis);
    if (!ears.length) return;
    this.headVals.push((n.y - avg(ears.map((p) => p.y))) / this.body.shoulderW);
  }

  scale() {
    const b = this.body;
    if (b && b.ankleY != null && b.ankleY > b.hipY) return b.ankleY - b.hipY;
    return 0.3;
  }

  _handAt(ballPt, lm) {
    if (!lm) return { hand: null, dist: null };
    const cand = [];
    for (const [idx, hand] of [[LM.L_WR, 'L'], [LM.L_IDX, 'L'], [LM.R_WR, 'R'], [LM.R_IDX, 'R']]) {
      const p = lm[idx];
      if (!vis(p)) continue;
      cand.push({ hand, d: Math.hypot((p.x - ballPt.x) * this.aspect, p.y - ballPt.y) });
    }
    if (!cand.length) return { hand: null, dist: null };
    cand.sort((a, b) => a.d - b.d);
    return { hand: cand[0].hand, dist: cand[0].d };
  }

  push(f) {
    this.frames++;
    if (this.firstT == null) this.firstT = f.t;
    this.lastT = f.t;
    if (f.pose) {
      this.poseFrames++;
      this._updateBody(f.pose);
      this._headMetric(f.pose);
    }
    const events = [];
    if (!f.ball) {
      if (this.lastSeenT >= 0 && f.t - this.lastSeenT > 350) {
        this.state = 'unknown'; this.ext = null; this.pendingApex = null;
        this.minY = this.maxY = null;
      }
      return events;
    }
    this.ballFrames++;
    if (f.ball.r > 0.008 && f.ball.r < 0.15) this.ballRadii.push(f.ball.r);
    this.lastSeenT = f.t;
    const p = { x: f.ball.x, y: f.ball.y, r: f.ball.r, t: f.t, pose: f.pose || (this.ext && this.ext.pose) || null };
    const hyst = Math.max(0.012, 0.06 * this.scale());

    if (this.state === 'unknown') {
      if (!this.minY || p.y < this.minY.y) this.minY = p;
      if (!this.maxY || p.y > this.maxY.y) this.maxY = p;
      if (p.y - this.minY.y > hyst) {
        this._onApex(this.minY);
        this.state = 'down'; this.ext = p;
      } else if (this.maxY.y - p.y > hyst) {
        this.state = 'up'; this.ext = p;
      }
      return events;
    }

    if (this.state === 'down') {
      if (p.y >= this.ext.y) this.ext = p;
      else if (this.ext.y - p.y > hyst) {
        const d = this._onBounce(this.ext);
        if (d) events.push({ type: 'bounce', dribble: d });
        this.state = 'up'; this.ext = p;
      }
    } else {
      if (p.y <= this.ext.y) this.ext = p;
      else if (p.y - this.ext.y > hyst) {
        this._onApex(this.ext);
        events.push({ type: 'apex' });
        this.state = 'down'; this.ext = p;
      }
    }
    return events;
  }

  _onApex(pt) {
    const h = this._handAt(pt, pt.pose);
    this.pendingApex = { t: pt.t, x: pt.x, y: pt.y, hand: h.hand, handDist: h.dist };
  }

  _onBounce(pt) {
    const apex = this.pendingApex;
    this.pendingApex = null;
    if (!apex || pt.t - apex.t > 1500) return null;
    const sc = this.scale();
    const amp = pt.y - apex.y;
    if (amp < Math.max(0.025, 0.15 * sc)) return null;
    const prev = this.dribbles[this.dribbles.length - 1];
    if (prev && pt.t - prev.t < 110) return null;

    const b = this.body;
    let heightRatio = null;
    if (b && b.ankleY != null && b.ankleY > b.hipY) heightRatio = (b.ankleY - apex.y) / (b.ankleY - b.hipY);
    else if (b) heightRatio = (pt.y - apex.y) / Math.max(1e-6, pt.y - b.hipY);

    // Virtual ruler: convert vertical amplitude to cm using ball diameter in frame
    const medR = this.ballRadii.length ? this.ballRadii[Math.floor(this.ballRadii.length / 2)] : null;
    let heightCm = null, speedMps = null;
    if (medR && medR > 0.008) {
      // r is normalized to frame width; y is normalized to frame height (width/aspect)
      const pxHeightNorm = amp / this.aspect; // in width-normalized units
      heightCm = +((pxHeightNorm / (2 * medR)) * this.ballCm).toFixed(1);
      const dtSec = Math.max(0.05, (pt.t - apex.t) / 1000);
      speedMps = +((heightCm / 100) / dtSec).toFixed(2);
    }

    const side = b ? (pt.x < b.midX ? 'imgL' : 'imgR') : null;
    const crossover = !!(prev && prev.hand && apex.hand && prev.hand !== apex.hand);
    const crossedMidline = !!(prev && prev.side && side && prev.side !== side);
    const latDx = prev ? Math.abs(pt.x - prev.bounceX) : 0;
    const latThresh = b?.shoulderW ? Math.max(0.05, 0.32 * b.shoulderW / this.aspect) : 0.06;

    let move = 'pound';
    if (crossover || crossedMidline) {
      const betweenAnk = b && b.ankLX != null && b.ankRX != null &&
        pt.x >= Math.min(b.ankLX, b.ankRX) && pt.x <= Math.max(b.ankLX, b.ankRX);
      move = betweenAnk ? 'between_legs' : 'crossover';
    } else if (latDx >= latThresh) {
      move = 'v_dribble'; // covers V-dribble & In-and-Out lateral fake
    }

    const d = {
      i: this.dribbles.length + 1,
      t: Math.round(pt.t),
      apexT: Math.round(apex.t),
      apexY: +apex.y.toFixed(4),
      bounceY: +pt.y.toFixed(4),
      bounceX: +pt.x.toFixed(4),
      hand: apex.hand,
      heightRatio: heightRatio != null ? +heightRatio.toFixed(3) : null,
      heightCm,
      speedMps,
      period: prev && pt.t - prev.t < 900 ? Math.round(pt.t - prev.t) : null,
      side,
      crossover,
      crossedMidline,
      move,
      knee: b && b.knee != null ? Math.round(b.knee) : null,
    };
    this.dribbles.push(d);
    return d;
  }

  summarize(durationMs, targetStats = null) {
    const ds = this.dribbles;
    const dur = durationMs ?? (this.lastT != null ? this.lastT - this.firstT : 0);
    const by = (h) => ds.filter((d) => d.hand === h);
    const L = by('L'), R = by('R');
    // Filter out >700ms pause outliers so intentional hand switches don't break rhythmCV
    const periods = ds.map((d) => d.period).filter((v) => v != null && v < 700);
    const pm = avg(periods), ps = std(periods);

    const hand = (arr) => {
      const per = arr.map((d) => d.period).filter((v) => v != null && v < 700);
      const hr = arr.map((d) => d.heightRatio).filter((v) => v != null);
      return {
        count: arr.length,
        avgPeriodMs: per.length ? Math.round(avg(per)) : null,
        perSec: per.length ? +(1000 / avg(per)).toFixed(2) : null,
        avgHeight: hr.length ? +avg(hr).toFixed(2) : null,
      };
    };

    const hr = ds.map((d) => d.heightRatio).filter((v) => v != null);
    const hCm = ds.map((d) => d.heightCm).filter((v) => v != null);
    const spd = ds.map((d) => d.speedMps).filter((v) => v != null);
    const knees = ds.map((d) => d.knee).filter((v) => v != null);

    // Fatigue check: first half vs second half bounce rate
    const half = Math.floor(ds.length / 2);
    let fatigueDropPct = null;
    if (ds.length >= 12) {
      const p1 = avg(ds.slice(0, half).map((d) => d.period).filter((v) => v != null && v < 700));
      const p2 = avg(ds.slice(half).map((d) => d.period).filter((v) => v != null && v < 700));
      if (p1 && p2) fatigueDropPct = Math.round(((p2 - p1) / p1) * 100);
    }

    const moves = {
      pound: ds.filter((d) => d.move === 'pound').length,
      v_dribble: ds.filter((d) => d.move === 'v_dribble').length,
      crossover: ds.filter((d) => d.move === 'crossover').length,
      between_legs: ds.filter((d) => d.move === 'between_legs').length,
    };

    // Combo sequence counts
    let twoCrossCombos = 0, inoutCrossCombos = 0;
    for (let i = 2; i < ds.length; i++) {
      if (ds[i].move === 'crossover' && ds[i - 1].move === 'pound' && ds[i - 2].move === 'pound') twoCrossCombos++;
    }
    for (let i = 1; i < ds.length; i++) {
      if (ds[i].move === 'crossover' && ds[i - 1].move === 'v_dribble') inoutCrossCombos++;
    }

    const isObj = targetStats && typeof targetStats === 'object';
    const targetScore = isObj ? targetStats.score : targetStats;

    return {
      durationSec: +(dur / 1000).toFixed(1),
      dribbles: ds.length,
      perSec: dur > 0 ? +(ds.length / (dur / 1000)).toFixed(2) : 0,
      left: hand(L),
      right: hand(R),
      unknownHand: ds.filter((d) => !d.hand).length,
      crossovers: ds.filter((d) => d.crossover).length,
      moves,
      combos: { twoCross: twoCrossCombos, inoutCross: inoutCrossCombos },
      avgHeight: hr.length ? +avg(hr).toFixed(2) : null,
      avgHeightCm: hCm.length ? Math.round(avg(hCm)) : null,
      avgSpeedMps: spd.length ? +avg(spd).toFixed(2) : null,
      rhythmCV: pm && ps != null ? +(ps / pm).toFixed(2) : null,
      avgKnee: knees.length ? Math.round(avg(knees)) : null,
      fatigueDropPct,
      headDownPct: this.headVals.length
        ? Math.round((100 * this.headVals.filter((v) => v > 0.35).length) / this.headVals.length)
        : null,
      ballCoverage: this.frames ? Math.round((100 * this.ballFrames) / this.frames) : 0,
      poseCoverage: this.frames ? Math.round((100 * this.poseFrames) / this.frames) : 0,
      frames: this.frames,
      targetScore,
      targetStats: isObj ? targetStats : null,
    };
  }
}
