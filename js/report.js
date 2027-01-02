// Unified Pro Player Report Card generator (aggregates all drills for a player).
// Produces 5 skill pillars (0..100), Tier Rank, Streak Days, 14-session OVR trend,
// Science & Open-Data Benchmark rows, and an Adaptive 3-drill Daily Plan.

import { ageNorms, computeTier, percentile, computeStreakDays, BENCHMARK_SOURCES } from './benchmarks.js';

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));

function scoreSessionOvr(s, age) {
  const N = ageNorms(age);
  const sum = s.summary;
  const ctrl = sum.avgHeight != null ? clamp(115 - (sum.avgHeight - 0.5) * 85) : 70;
  const spd = clamp(((sum.perSec || 0) / N.targetPerSec) * 88);
  const l = sum.left?.count || 0, r = sum.right?.count || 0;
  const bal = l + r >= 6 ? clamp((Math.min(l, r) / Math.max(l, r)) * 100) : 75;
  const st = sum.avgKnee != null ? clamp(100 - Math.max(0, sum.avgKnee - 148) * 2.8) : 75;
  const rhy = sum.rhythmCV != null ? clamp(105 - sum.rhythmCV * 130) : 75;
  return Math.round((ctrl + spd + bal + st + rhy) / 5);
}

export function buildPlayerReport(sessions, age = 10) {
  if (!sessions || !sessions.length) return null;
  const recent = sessions.slice(0, 20);
  const valid = recent.filter((s) => s.summary && s.summary.dribbles >= 5);
  if (!valid.length) return null;

  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const N = ageNorms(age);

  // 1. Control (low bounce height relative to waist)
  const heights = valid.map((s) => s.summary.avgHeight).filter((v) => v != null);
  const avgH = avg(heights);
  const control = avgH != null ? clamp(115 - (avgH - 0.5) * 85) : 70;

  // 2. Hand Speed (dribbles per sec, scaled by age norm)
  const rates = valid.map((s) => s.summary.perSec).filter((v) => v > 0);
  const avgRate = avg(rates) || 0;
  const speed = clamp((avgRate / N.targetPerSec) * 88);

  // 3. Weak-Hand Balance (L vs R across all sessions)
  const totalL = valid.reduce((a, s) => a + (s.summary.left?.count || 0), 0);
  const totalR = valid.reduce((a, s) => a + (s.summary.right?.count || 0), 0);
  const balance = totalL + totalR >= 10
    ? clamp((Math.min(totalL, totalR) / Math.max(totalL, totalR)) * 100)
    : 75;

  // 4. Athletic Stance (knee angle)
  const knees = valid.map((s) => s.summary.avgKnee).filter((v) => v != null);
  const avgK = avg(knees);
  const stance = avgK != null ? clamp(100 - Math.max(0, avgK - 148) * 2.8) : 75;

  // 5. Rhythm & Endurance
  const cvs = valid.map((s) => s.summary.rhythmCV).filter((v) => v != null);
  const avgCV = avg(cvs);
  const rhythm = avgCV != null ? clamp(105 - avgCV * 130) : 75;

  const pillars = [
    { key: 'control', label: 'Ball Control', score: control },
    { key: 'speed', label: 'Hand Speed', score: speed },
    { key: 'balance', label: '2-Hand Balance', score: balance },
    { key: 'stance', label: 'Athletic Stance', score: stance },
    { key: 'rhythm', label: 'Rhythm', score: rhythm },
  ];

  const sorted = [...pillars].sort((a, b) => b.score - a.score);
  const strong = [];
  const weak = [];
  const recs = [];

  for (const p of sorted) {
    if (p.score >= 78) {
      if (p.key === 'control') strong.push('Keeps the ball low and protected below the waist.');
      if (p.key === 'speed') strong.push(`Great dribble pace (${avgRate.toFixed(1)} dribbles/sec).`);
      if (p.key === 'balance') strong.push(`Balanced both hands (${totalL} left / ${totalR} right).`);
      if (p.key === 'stance') strong.push('Stays low in a strong, bent-knee basketball stance.');
      if (p.key === 'rhythm') strong.push('Smooth, steady dribble beat.');
    }
  }
  if (!strong.length) strong.push(`Showing up and putting in reps (${valid.length} sessions completed)!`);

  const weakHand = totalL < totalR ? 'left' : 'right';
  for (const p of [...pillars].sort((a, b) => a.score - b.score)) {
    if (p.score < 75) {
      if (p.key === 'balance') {
        weak.push(`${weakHand[0].toUpperCase() + weakHand.slice(1)} hand gets fewer reps (${Math.min(totalL, totalR)} vs ${Math.max(totalL, totalR)}).`);
        recs.push({ drillId: 'pounds', reason: `Build up your ${weakHand} hand power` });
      } else if (p.key === 'stance') {
        weak.push('Standing a bit too tall during drills.');
        recs.push({ drillId: 'in_out', reason: 'Forces you to drop your hips low' });
      } else if (p.key === 'control') {
        weak.push('Dribble bounces a little high near/above the waist.');
        recs.push({ drillId: 'v_dribble', reason: 'Tightens low ball control' });
      } else if (p.key === 'speed') {
        weak.push('Hand speed has room to get quicker.');
        recs.push({ drillId: 'speed', reason: '20s max-speed sprint builds fast hands' });
      } else if (p.key === 'rhythm') {
        weak.push('Bounce timing speeds up and slows down.');
        recs.push({ drillId: 'two_cross', reason: 'Builds a steady 1-2-CROSS beat' });
      }
    }
  }
  if (!weak.length) weak.push('All core skills look solid — time to level up to harder combos!');
  if (!recs.length) recs.push({ drillId: 'inout_cross', reason: 'Challenge yourself with game-speed combos' });
  if (recs.length < 3 && !recs.some((r) => r.drillId === 'targets')) {
    recs.push({ drillId: 'targets', reason: '1-min rhythmic full-combo challenge' });
  }
  if (recs.length < 3 && !recs.some((r) => r.drillId === 'combine')) {
    recs.push({ drillId: 'combine', reason: 'Official 30s Combine rank check' });
  }

  const overall = Math.round(pillars.reduce((a, p) => a + p.score, 0) / pillars.length);
  const totalDribbles = sessions.reduce((a, s) => a + (s.summary?.dribbles || 0), 0);

  // Science & Open-Data Benchmark comparisons
  const hCms = valid.map((s) => s.summary.avgHeightCm).filter((v) => v != null);
  const avgHCm = hCms.length ? Math.round(avg(hCms)) : null;
  const moveSpds = valid.map((s) => s.summary.targetStats?.avgMoveMps ?? s.summary.avgSpeedMps).filter((v) => v != null);
  const avgMps = moveSpds.length ? +avg(moveSpds).toFixed(1) : null;
  const fats = valid.map((s) => s.summary.fatigueDropPct).filter((v) => v != null);
  const avgFat = fats.length ? Math.round(avg(fats)) : null;

  const benchmarks = [
    {
      label: 'Bounce Height',
      actual: avgHCm != null ? `${avgHCm} cm` : '—',
      target: `≤ ${N.maxHeightCm} cm`,
      pct: percentile(avgHCm, N.maxHeightCm, false),
      ok: avgHCm != null && avgHCm <= N.maxHeightCm,
    },
    {
      label: 'Dribble Pace',
      actual: avgRate ? `${avgRate.toFixed(1)}/s` : '—',
      target: `${N.targetPerSec}/s`,
      pct: percentile(avgRate, N.targetPerSec, true),
      ok: avgRate >= N.targetPerSec * 0.85,
    },
    {
      label: 'Move Speed',
      actual: avgMps != null ? `${avgMps} m/s` : '—',
      target: `${N.targetMoveMps} m/s`,
      pct: percentile(avgMps, N.targetMoveMps, true),
      ok: avgMps != null && avgMps >= N.targetMoveMps * 0.85,
    },
    {
      label: 'Weak-Hand Ratio',
      actual: `${balance}%`,
      target: `${N.minBalancePct}%+`,
      pct: percentile(balance, N.minBalancePct, true),
      ok: balance >= N.minBalancePct,
    },
    {
      label: 'Fatigue Drop-off',
      actual: avgFat != null ? `${avgFat > 0 ? '-' : '+'}${Math.abs(avgFat)}%` : '—',
      target: `< ${N.maxFatiguePct}%`,
      pct: avgFat != null ? clamp(95 - Math.max(0, avgFat) * 3, 15, 99) : null,
      ok: avgFat != null && avgFat <= N.maxFatiguePct,
    },
  ];

  const ovrHistory = valid.slice(0, 14).reverse().map((s) => scoreSessionOvr(s, age));

  return {
    overall,
    tier: computeTier(overall),
    ageBand: N.band,
    streakDays: computeStreakDays(sessions),
    totalSessions: sessions.length,
    totalDribbles,
    pillars,
    benchmarks,
    sources: BENCHMARK_SOURCES,
    ovrHistory,
    strong: strong.slice(0, 3),
    weak: weak.slice(0, 3),
    recommendations: recs.slice(0, 3),
  };
}
