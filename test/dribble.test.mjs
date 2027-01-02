import assert from 'node:assert/strict';
import { DribbleAnalyzer, LM } from '../js/dribble.js';
import { buildFeedback } from '../js/feedback.js';
import { TargetGame } from '../js/targetGame.js';
import { ReactionEngine, DefenderEngine, RhythmBeat } from '../js/engagement.js';
import { ageNorms, computeTier } from '../js/benchmarks.js';
import { buildPlayerReport } from '../js/report.js';

function makePose({ kneeAngleStraight = false, hipY = 0.55, ankleY = 0.85, handX = 0.42 } = {}) {
  const lm = Array(33).fill(null);
  lm[LM.NOSE] = { x: 0.5, y: 0.25, visibility: 0.9 };
  lm[LM.L_EAR] = { x: 0.48, y: 0.24, visibility: 0.9 };
  lm[LM.R_EAR] = { x: 0.52, y: 0.24, visibility: 0.9 };
  lm[LM.L_SH] = { x: 0.44, y: 0.35, visibility: 0.9 };
  lm[LM.R_SH] = { x: 0.56, y: 0.35, visibility: 0.9 };
  lm[LM.L_WR] = { x: handX, y: 0.56, visibility: 0.9 };
  lm[LM.L_IDX] = { x: handX, y: 0.58, visibility: 0.9 };
  lm[LM.R_WR] = { x: 0.60, y: 0.52, visibility: 0.9 };
  lm[LM.R_IDX] = { x: 0.60, y: 0.54, visibility: 0.9 };
  lm[LM.L_HIP] = { x: 0.46, y: hipY, visibility: 0.9 };
  lm[LM.R_HIP] = { x: 0.54, y: hipY, visibility: 0.9 };
  // bent knees vs straight legs
  const kx = kneeAngleStraight ? 0 : 0.05;
  lm[LM.L_KNEE] = { x: 0.46 - kx, y: (hipY + ankleY) / 2, visibility: 0.9 };
  lm[LM.R_KNEE] = { x: 0.54 + kx, y: (hipY + ankleY) / 2, visibility: 0.9 };
  lm[LM.L_ANK] = { x: 0.46, y: ankleY, visibility: 0.9 };
  lm[LM.R_ANK] = { x: 0.54, y: ankleY, visibility: 0.9 };
  return lm;
}

// 1. Simulate 10 left-hand dribbles at ~2 dribbles/sec
{
  const a = new DribbleAnalyzer({ aspect: 16 / 9, drill: 'left' });
  const pose = makePose({ handX: 0.40 });
  for (let i = 0; i < 150; i++) {
    const t = i * 33; // 30fps, 5s total
    // 2 Hz bounce between y=0.58 (apex, near waist) and y=0.84 (floor)
    const y = 0.71 - 0.13 * Math.cos((2 * Math.PI * t) / 500);
    a.push({ t, ball: { x: 0.40, y, r: 0.04 }, pose });
  }
  const s = a.summarize(5000);
  assert.ok(s.dribbles >= 9 && s.dribbles <= 10, `expected 9-10 dribbles, got ${s.dribbles}`);
  assert.equal(s.left.count, s.dribbles);
  assert.equal(s.right.count, 0);
  assert.ok(s.avgHeight < 1.1, `expected height < 1.1, got ${s.avgHeight}`);
  assert.equal(s.ballCoverage, 100);
  const fb = buildFeedback(s, 'left');
  assert.ok(fb.some((f) => f.level === 'good' && f.title.toLowerCase().includes('dribble')));
}

// 2. Crossover drill should detect hand switches
{
  const a = new DribbleAnalyzer({ aspect: 16 / 9, drill: 'crossover' });
  const pose = makePose({ handX: 0.40 });
  for (let i = 0; i < 180; i++) {
    const t = i * 33;
    const cycle = Math.floor(t / 500);
    const x = cycle % 2 === 0 ? 0.40 : 0.60;
    const y = 0.71 - 0.13 * Math.cos((2 * Math.PI * t) / 500);
    a.push({ t, ball: { x, y, r: 0.04 }, pose });
  }
  const s = a.summarize(6000);
  assert.ok(s.crossovers >= 7, `expected >= 7 crossovers, got ${s.crossovers}`);
}

// 3. Low ball coverage warning
{
  const a = new DribbleAnalyzer({ aspect: 16 / 9, drill: 'free' });
  for (let i = 0; i < 20; i++) a.push({ t: i * 33, ball: null, pose: null });
  const s = a.summarize(1000);
  const fb = buildFeedback(s, 'free');
  assert.ok(fb.some((f) => f.level === 'warn'));
}

// 4. Guided Crossover Start -> Bounce -> Catch + speed tracking
{
  const tg = new TargetGame();
  tg.reset('crossover', 'R');
  const t0 = tg.currentTarget();
  assert.equal(t0.role, 'start');
  assert.equal(t0.lbl, 'START R');
  const h1 = tg.checkHit({ x: t0.x, y: t0.y, r: 0.05 }, 100);
  assert.ok(h1 && !h1.repCompleted);

  const t1 = tg.currentTarget();
  assert.equal(t1.role, 'bounce');
  assert.equal(t1.lbl, 'BOUNCE');
  const h2 = tg.checkHit({ x: t1.x, y: t1.y, r: 0.05 }, 300);
  assert.ok(h2 && !h2.repCompleted);

  const t2 = tg.currentTarget();
  assert.equal(t2.role, 'end');
  assert.equal(t2.lbl, 'CATCH L');
  const h3 = tg.checkHit({ x: t2.x, y: t2.y, r: 0.05 }, 500);
  assert.ok(h3 && h3.repCompleted);
  assert.equal(h3.lastRepMs, 400);
  assert.ok(h3.lastSpeedMps > 0);
  assert.equal(tg.getStats().reps, 1);
}

// 5. In-and-Out L mirrors to left side
{
  const tg = new TargetGame();
  tg.reset('in_out', 'L');
  const cur = tg.currentTarget();
  assert.ok(cur.x > 0.6, `Expected left-side x > 0.6 for Left In-and-Out, got ${cur.x}`);
}

// 6. Phase A: Reaction, Defender, RhythmBeat
{
  const re = new ReactionEngine(3000);
  const r1 = re.update(100);
  assert.ok(r1.changed && r1.cue.label);
  const df = new DefenderEngine();
  const st = df.state(0);
  const hit = df.check({ x: st.x, y: st.y - 0.05, r: 0.04 }, 0);
  assert.ok(hit.stolen && hit.steals === 1);
  const rb = new RhythmBeat(120);
  assert.ok(rb.tick(500)?.accent);
  assert.ok(rb.registerBounce(550));
  assert.equal(rb.streak, 1);
}

// 7. Phase B: Benchmarks & Pro Player Report Card
{
  assert.equal(ageNorms(9).band, 'Ages 9–12');
  assert.equal(computeTier(84).name, 'Varsity');
  const fakeSessions = [
    { id: Date.now(), summary: { dribbles: 60, perSec: 3.1, avgHeight: 0.72, avgHeightCm: 56, avgKnee: 150, rhythmCV: 0.2, left: { count: 28 }, right: { count: 32 }, fatigueDropPct: 5 } },
    { id: Date.now() - 86400000, summary: { dribbles: 52, perSec: 2.8, avgHeight: 0.78, avgHeightCm: 60, avgKnee: 154, rhythmCV: 0.22, left: { count: 24 }, right: { count: 28 }, fatigueDropPct: 8 } },
  ];
  const rep = buildPlayerReport(fakeSessions, 9);
  assert.ok(rep && rep.overall >= 70);
  assert.equal(rep.benchmarks.length, 5);
  assert.equal(rep.ovrHistory.length, 2);
  assert.ok(rep.streakDays >= 1);
}

console.log('All dribble & feedback unit tests passed!');
