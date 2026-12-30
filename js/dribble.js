// Dribble analytics engine. Pure JS, no DOM, so it can run in the browser
// or in Node (for re-analysing exported session data).
//
// Coordinates are normalised to the video frame: x,y in [0,1], y grows DOWN.
// Pose landmarks use MediaPipe's 33-point BlazePose indexing (anatomical
// left/right, i.e. the player's own left/right hand).

export const LM = {
  NOSE: 0, L_EAR: 7, R_EAR: 8, L_SH: 11, R_SH: 12, L_WR: 15, R_WR: 16,
  L_IDX: 19, R_IDX: 20, L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26,
  L_ANK: 27, R_ANK: 28,
};
// Landmarks we keep in exported data (keeps files small).
export const KEEP_LANDMARKS = [0, 7, 8, 11, 12, 15, 16, 19, 20, 23, 24, 25, 26, 27, 28];

const VIS = 0.5; // min landmark visibility to trust it

const vis = (p) => p && (p.visibility === undefined || p.visibility >= VIS);
const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const std = (a) => {
  if (a.length < 2) return null;
  const m = avg(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
};

export function angleDeg(a, b, c, aspect = 1) {
  // angle ABC in degrees, correcting x for the frame aspect ratio
  const v1x = (a.x - b.x) * aspect, v1y = a.y - b.y;
  const v2x = (c.x - b.x) * aspect, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!d) return null;
  const cos = Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y) / d));
  return (Math.acos(cos) * 180) / Math.PI;
}

export class DribbleAnalyzer {
  /**
   * @param {object} opts
   * @param {number} opts.aspect  video width / height
   * @param {string} opts.drill   'free' | 'right' | 'left' | 'crossover'
   */
  constructor({ aspect = 16 / 9, drill = 'free' } = {}) {
    this.aspect = aspect;
    this.drill = drill;
    this.reset();
  }

  reset() {
    this.state = 'unknown';
    this.ext = null;          // running extreme (max y when going down, min y when going up)
    this.minY = null; this.maxY = null; // used while state is unknown
    this.lastSeenT = -1;
    this.pendingApex = null;
    this.dribbles = [];
    this.frames = 0; this.ballFrames = 0; this.poseFrames = 0;
    this.headVals = [];
    this.body = null;
    this.firstT = null; this.lastT = null;
  }

  // ---- body model -------------------------------------------------------
  _updateBody(lm) {
    const hipL = lm[LM.L_HIP], hipR = lm[LM.R_HIP];
    if (!vis(hipL) || !vis(hipR)) return;
    const b = {
      hipY: (hipL.y + hipR.y) / 2,
      midX: (hipL.x + hipR.x) / 2,
      ankleY: null, shoulderW: null, knee: null,
    };
    const ankL = lm[LM.L_ANK], ankR = lm[LM.R_ANK];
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
    // light smoothing so single noisy frames don't jump the reference
    if (this.body) {
      const s = 0.3;
      for (const key of ['hipY', 'midX', 'ankleY', 'shoulderW', 'knee']) {
        if (b[key] == null) b[key] = this.body[key];
        else if (this.body[key] != null) b[key] = this.body[key] * (1 - s) + b[key] * s;
      }
    }
    this.body = b;
  }

  _headMetric(lm) {
    // Experimental "eyes up" proxy: how far the nose sits below the ear line,
    // relative to shoulder width. Larger = head tilted down.
    const n = lm[LM.NOSE], eL = lm[LM.L_EAR], eR = lm[LM.R_EAR];
    if (!vis(n) || !this.body || !this.body.shoulderW) return;
    const ears = [eL, eR].filter(vis);
    if (!ears.length) return;
    const earY = avg(ears.map((p) => p.y));
    this.headVals.push((n.y - earY) / this.body.shoulderW);
  }

  scale() {
    // vertical body scale used for thresholds: hip-to-ankle distance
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

  // ---- main per-frame entry ----------------------------------------------
  /**
   * @param {{t:number, ball:{x:number,y:number,r:number,score?:number}|null, pose:Array|null}} f
   * @returns {Array<{type:string, dribble?:object}>} events
   */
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
      // lost the ball for too long -> forget the partial dribble
      if (this.lastSeenT >= 0 && f.t - this.lastSeenT > 350) {
        this.state = 'unknown'; this.ext = null; this.pendingApex = null;
        this.minY = this.maxY = null;
      }
      return events;
    }
    this.ballFrames++;
    this.lastSeenT = f.t;
    const p = { x: f.ball.x, y: f.ball.y, t: f.t, pose: f.pose || (this.ext && this.ext.pose) || null };
    const hyst = Math.max(0.012, 0.06 * this.scale());

    if (this.state === 'unknown') {
      if (!this.minY || p.y < this.minY.y) this.minY = p;
      if (!this.maxY || p.y > this.maxY.y) this.maxY = p;
      if (p.y - this.minY.y > hyst) {          // started moving down
        this._onApex(this.minY);
        this.state = 'down'; this.ext = p;
      } else if (this.maxY.y - p.y > hyst) {   // started moving up (descent not seen)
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
    } else { // up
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
    if (amp < Math.max(0.025, 0.15 * sc)) return null; // too small to be a dribble (jitter)
    const prev = this.dribbles[this.dribbles.length - 1];
    if (prev && pt.t - prev.t < 110) return null;       // physically too fast -> noise

    const b = this.body;
    let heightRatio = null;
    if (b && b.ankleY != null && b.ankleY > b.hipY) heightRatio = (b.ankleY - apex.y) / (b.ankleY - b.hipY);
    else if (b) heightRatio = (pt.y - apex.y) / Math.max(1e-6, pt.y - b.hipY);

    const side = b ? (pt.x < b.midX ? 'imgL' : 'imgR') : null;
    const d = {
      i: this.dribbles.length + 1,
      t: Math.round(pt.t),
      apexT: Math.round(apex.t),
      apexY: +apex.y.toFixed(4),
      bounceY: +pt.y.toFixed(4),
      bounceX: +pt.x.toFixed(4),
      hand: apex.hand,
      handDist: apex.handDist != null ? +apex.handDist.toFixed(3) : null,
      heightRatio: heightRatio != null ? +heightRatio.toFixed(3) : null,
      period: prev && pt.t - prev.t < 1500 ? Math.round(pt.t - prev.t) : null,
      side,
      crossover: !!(prev && prev.hand && apex.hand && prev.hand !== apex.hand),
      crossedMidline: !!(prev && prev.side && side && prev.side !== side),
      knee: b && b.knee != null ? Math.round(b.knee) : null,
    };
    this.dribbles.push(d);
    return d;
  }

  // ---- summary ------------------------------------------------------------
  summarize(durationMs) {
    const ds = this.dribbles;
    const dur = durationMs ?? (this.lastT != null ? this.lastT - this.firstT : 0);
    const by = (h) => ds.filter((d) => d.hand === h);
    const L = by('L'), R = by('R');
    const periods = ds.map((d) => d.period).filter((v) => v != null);
    const pm = avg(periods), ps = std(periods);
    const hand = (arr) => {
      const per = arr.map((d) => d.period).filter((v) => v != null);
      const hr = arr.map((d) => d.heightRatio).filter((v) => v != null);
      return {
        count: arr.length,
        avgPeriodMs: per.length ? Math.round(avg(per)) : null,
        perSec: per.length ? +(1000 / avg(per)).toFixed(2) : null,
        avgHeight: hr.length ? +avg(hr).toFixed(2) : null,
      };
    };
    const hr = ds.map((d) => d.heightRatio).filter((v) => v != null);
    const knees = ds.map((d) => d.knee).filter((v) => v != null);
    const headDownPct = this.headVals.length
      ? Math.round((100 * this.headVals.filter((v) => v > 0.35).length) / this.headVals.length)
      : null;
    return {
      durationSec: +(dur / 1000).toFixed(1),
      dribbles: ds.length,
      perSec: dur > 0 ? +(ds.length / (dur / 1000)).toFixed(2) : 0,
      left: hand(L),
      right: hand(R),
      unknownHand: ds.filter((d) => !d.hand).length,
      crossovers: ds.filter((d) => d.crossover).length,
      avgHeight: hr.length ? +avg(hr).toFixed(2) : null,
      rhythmCV: pm && ps != null ? +(ps / pm).toFixed(2) : null,
      avgKnee: knees.length ? Math.round(avg(knees)) : null,
      headDownPct,
      headMetricMedian: this.headVals.length
        ? +[...this.headVals].sort((a, b) => a - b)[Math.floor(this.headVals.length / 2)].toFixed(2)
        : null,
      ballCoverage: this.frames ? Math.round((100 * this.ballFrames) / this.frames) : 0,
      poseCoverage: this.frames ? Math.round((100 * this.poseFrames) / this.frames) : 0,
      frames: this.frames,
    };
  }
}
